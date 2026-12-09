// End-to-end smoke test of the core flows against a throwaway database: npm run smoke
// Never touches data/app.db and sends no notifications.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "bdays27-smoke-"));
// Set before anything imports the DB client, overriding whatever the caller has configured.
process.env.DATABASE_PATH = path.join(dir, "smoke.db");

const step = (name: string) => console.log(`✓ ${name}`);

async function main() {
  for (const script of ["scripts/migrate.ts", "scripts/seed.ts"]) {
    execFileSync(process.execPath, ["--import", "tsx", script], { env: process.env, stdio: "pipe" });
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
  const daysAgo = (n: number) => new Date(now.getTime() - n * 86_400_000).toISOString();
  const bookBefore = sponsorBook();
  const budgetBefore = collectDigestData(now).kpi.agreedBudget;
  assert.ok(db.select().from(s.leads).all().length > 0, "seed produced no leads");

  const lead = db.insert(s.leads).values({ kind: "sponsor", name: "Smoke Sponsor" }).returning().get();
  db.insert(s.contacts).values({ leadId: lead.id, name: "Smoke Contact", email: "smoke@example.com", isPrimary: true }).run();
  const current = () => db.select().from(s.leads).where(eq(s.leads.id, lead.id)).get()!;
  const queued = () => getFollowUpQueue(now).find((i) => i.leadId === lead.id);
  assert.equal(current().stage, "target");
  assert.equal(queued(), undefined);
  step("create lead");

  const sent = core.recordTouchpoint({ leadId: lead.id, channel: "email", direction: "outbound", occurredAt: daysAgo(10) });
  assert.equal(current().stage, "awaiting_reply");
  assert.equal(current().lastContactAt, sent.occurredAt);
  assert.equal(queued()?.urgency, "overdue");
  step("outbound touchpoint → awaiting reply, overdue in follow-up queue");

  assert.ok(collectDigestData(now).overdueFollowUps.some((f) => f.leadId === lead.id), "digest data misses the overdue lead");
  const digest = buildDailyDigest(collectDigestData(now));
  assert.ok(digest.text.includes("Geciken follow-up") && digest.telegramHtml && digest.emailHtml && digest.emailSubject);
  step("digest build");

  core.recordTouchpoint({ leadId: lead.id, channel: "email", direction: "inbound", occurredAt: daysAgo(0) });
  assert.equal(db.select().from(s.touchpoints).where(eq(s.touchpoints.id, sent.id)).get()!.replyStatus, "replied");
  assert.equal(current().nextFollowUpAt, current().lastReplyAt);
  assert.equal(queued()?.thread.ball, "ours");
  step("reply → marked replied, our turn");

  assert.throws(() => core.changeStage(lead.id, "confirmed"), /invalid/);
  core.changeStage(lead.id, "won");
  assert.equal(current().stage, "won");
  assert.equal(current().nextFollowUpAt, null);
  assert.equal(queued(), undefined);
  step("stage change → won, leaves the queue");

  db.insert(s.sponsorships).values({ leadId: lead.id, tier: "gold", proposedAmount: 12000, agreedAmount: 10000, currency: "EUR" }).run();
  const rate = JSON.parse(core.getSetting("fx_rates")!).EUR as number;
  const close = (actual: number, expected: number) => assert.ok(Math.abs(actual - expected) < 0.01, `${actual} ≠ ${expected}`);
  close(sponsorBook().approved - bookBefore.approved, 10000 * rate);
  close(sponsorBook().pipeline, bookBefore.pipeline);
  close(collectDigestData(now).kpi.agreedBudget - budgetBefore, 10000 * rate);
  close(dashboard(now).book.approved, sponsorBook().approved);
  step("sponsorship totals (sponsor book, dashboard, digest)");
}

main()
  .then(() => console.log("smoke: OK"))
  .catch((e) => {
    console.error("smoke: FAILED\n", e.stderr?.toString() || e);
    process.exitCode = 1;
  })
  .finally(() => fs.rmSync(dir, { recursive: true, force: true }));
