// End-to-end smoke test of the core flows against a throwaway database: npm run smoke
// Never touches the configured database and sends no notifications.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "bdays27-smoke-"));
// Set before anything imports the DB client, overriding whatever the caller has configured.
process.env.DATABASE_URL = process.env.DATABASE_URL_DIRECT = "";
process.env.PGLITE_DIR = dir;

const step = (name: string) => console.log(`✓ ${name}`);

async function main() {
  for (const script of ["scripts/migrate.ts", "scripts/seed.ts"]) {
    execFileSync(process.execPath, ["--import", "tsx", script], {
      env: process.env,
      stdio: "pipe",
    });
  }
  step("migrate + seed");

  const { eq } = await import("drizzle-orm");
  const { db } = await import("../src/lib/db");
  const s = await import("../src/lib/db/schema");
  const core = await import("../src/lib/services/core");
  const { getFollowUpQueue } = await import("../src/lib/queries/followups");
  const { sponsorBook } = await import("../src/lib/queries/ops");
  const { dashboard } = await import("../src/lib/queries/dashboard");
  const { collectDigestData } = await import("../src/lib/notify/data");
  const { buildDailyDigest } = await import("../src/lib/notify/digest");

  const now = new Date();
  const daysAgo = (n: number) =>
    new Date(now.getTime() - n * 86_400_000).toISOString();
  const bookBefore = await sponsorBook();
  const budgetBefore = (await collectDigestData(now)).kpi.agreedBudget;
  assert.ok(
    (await db.select().from(s.leads)).length > 0,
    "seed produced no leads",
  );

  const [lead] = await db
    .insert(s.leads)
    .values({ kind: "sponsor", name: "Smoke Sponsor" })
    .returning();
  await db.insert(s.contacts).values({
    leadId: lead.id,
    name: "Smoke Contact",
    email: "smoke@example.com",
    isPrimary: true,
  });
  const current = async () =>
    (
      await db.select().from(s.leads).where(eq(s.leads.id, lead.id)).limit(1)
    )[0]!;
  const queued = async () =>
    (await getFollowUpQueue(now)).find((i) => i.leadId === lead.id);
  assert.equal((await current()).stage, "target");
  assert.equal(await queued(), undefined);
  step("create lead");

  const sent = await core.recordTouchpoint({
    leadId: lead.id,
    channel: "email",
    direction: "outbound",
    occurredAt: daysAgo(10),
  });
  assert.equal((await current()).stage, "awaiting_reply");
  assert.equal((await current()).lastContactAt, sent.occurredAt);
  assert.equal((await queued())?.urgency, "overdue");
  step("outbound touchpoint → awaiting reply, overdue in follow-up queue");

  assert.ok(
    (await collectDigestData(now)).overdueFollowUps.some(
      (f) => f.leadId === lead.id,
    ),
    "digest data misses the overdue lead",
  );
  const digest = buildDailyDigest(await collectDigestData(now));
  assert.ok(
    digest.text.includes("Geciken follow-up") &&
      digest.telegramHtml &&
      digest.emailHtml &&
      digest.emailSubject,
  );
  step("digest build");

  await core.recordTouchpoint({
    leadId: lead.id,
    channel: "email",
    direction: "inbound",
    occurredAt: daysAgo(0),
  });
  assert.equal(
    (
      await db
        .select()
        .from(s.touchpoints)
        .where(eq(s.touchpoints.id, sent.id))
        .limit(1)
    )[0]!.replyStatus,
    "replied",
  );
  assert.equal((await current()).nextFollowUpAt, (await current()).lastReplyAt);
  assert.equal((await queued())?.thread.ball, "ours");
  step("reply → marked replied, our turn");

  await assert.rejects(core.changeStage(lead.id, "confirmed"), /invalid/);
  await core.changeStage(lead.id, "won");
  assert.equal((await current()).stage, "won");
  assert.equal((await current()).nextFollowUpAt, null);
  assert.equal(await queued(), undefined);
  step("stage change → won, leaves the queue");

  await db.insert(s.sponsorships).values({
    leadId: lead.id,
    tier: "gold",
    proposedAmount: 12000,
    agreedAmount: 10000,
    currency: "EUR",
  });
  const rate = JSON.parse((await core.getSetting("fx_rates"))!).EUR as number;
  const close = (actual: number, expected: number) =>
    assert.ok(Math.abs(actual - expected) < 0.01, `${actual} ≠ ${expected}`);
  close((await sponsorBook()).approved - bookBefore.approved, 10000 * rate);
  close((await sponsorBook()).pipeline, bookBefore.pipeline);
  close(
    (await collectDigestData(now)).kpi.agreedBudget - budgetBefore,
    10000 * rate,
  );
  close((await dashboard(now)).book.approved, (await sponsorBook()).approved);
  step("sponsorship totals (sponsor book, dashboard, digest)");
}

main()
  .then(() => console.log("smoke: OK"))
  .catch((e) => {
    console.error("smoke: FAILED\n", e.stderr?.toString() || e);
    process.exitCode = 1;
  })
  .finally(() => fs.rmSync(dir, { recursive: true, force: true }))
  .then(() => process.exit(process.exitCode ?? 0));
