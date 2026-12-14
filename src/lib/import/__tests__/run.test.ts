import { eq } from "drizzle-orm";
import { createTestDb } from "@/lib/db/migrate";
import { beforeEach, describe, expect, it } from "vitest";

import { type DB } from "@/lib/db";
import {
  activityLog,
  contacts,
  leads,
  sponsorships,
  teamMembers,
  touchpoints,
} from "@/lib/db/schema";
import type { ImportField } from "../fields";
import { runImport, type ImportInput } from "../run";

let db: DB;
beforeEach(async () => {
  db = await createTestDb();
  await db.insert(teamMembers).values({ name: "Ayşe" });
});

const mapping: ImportField[] = [
  "name",
  "stage",
  "country",
  "contactName",
  "email",
  "proposedAmount",
  "lastContactedAt",
];
const input = (
  rows: string[][],
  over: Partial<ImportInput> = {},
): ImportInput => ({
  rows,
  mapping,
  defaultKind: "sponsor",
  mode: "skip",
  ...over,
});
const row = [
  "Acme",
  "Müzakere",
  "TR",
  "Elif",
  "elif@acme.example",
  "40000",
  "2026-03-05",
];
const commit = async (i: ImportInput) =>
  await runImport(i, db, { dryRun: false });
const counts = async () =>
  Promise.all(
    [leads, contacts, sponsorships, touchpoints, activityLog].map(
      async (t) => (await db.select().from(t)).length,
    ),
  );

describe("runImport", () => {
  it("dry run reports the outcome and writes nothing", async () => {
    const report = await runImport(
      input([row, ["", "", "x", "", "", "", ""]]),
      db,
      { dryRun: true },
    );
    expect(report.counts).toEqual({ create: 1, update: 0, skip: 0, error: 1 });
    expect(report.rows[1]).toMatchObject({ line: 3, action: "error" });
    expect(await counts()).toEqual([0, 0, 0, 0, 0]);
  });

  it("creates lead, primary contact, sponsorship and touchpoint without auto-advancing", async () => {
    await commit(input([row]));
    expect((await db.select().from(leads).limit(1))[0]).toMatchObject({
      name: "Acme",
      stage: "negotiation",
      lastContactAt: "2026-03-05T12:00:00.000Z",
    });
    expect((await db.select().from(contacts).limit(1))[0]).toMatchObject({
      name: "Elif",
      isPrimary: true,
    });
    expect((await db.select().from(sponsorships).limit(1))[0]).toMatchObject({
      proposedAmount: 40000,
      currency: "USD",
    });
    expect(await db.select().from(touchpoints)).toHaveLength(1);
    expect(
      await db
        .select()
        .from(activityLog)
        .where(eq(activityLog.entityType, "import")),
    ).toHaveLength(1);
  });

  it("keeps a new lead at target when only a last-contact date is given", async () => {
    await commit(input([["Acme", "", "", "", "", "", "2026-03-05"]]));
    expect((await db.select().from(leads).limit(1))[0]!.stage).toBe("target");
  });

  it("matches by kind and name, ignoring case, and skips", async () => {
    await commit(input([row]));
    expect(
      (await commit(input([["ACME", "", "DE", "", "", "", ""]]))).counts.skip,
    ).toBe(1);
    expect((await db.select().from(leads).limit(1))[0]!.country).toBe("TR");
  });

  it("treats the same name with another kind as a new lead", async () => {
    await commit(input([row]));
    expect(
      (await commit(input([row], { defaultKind: "partner" }))).counts.create,
    ).toBe(1);
  });

  it("fill only completes empty fields", async () => {
    await commit(input([["Acme", "", "", "Elif", "", "", ""]]));
    await commit(
      input([["Acme", "Meet", "DE", "Elif", "elif@acme.example", "5000", ""]], {
        mode: "fill",
      }),
    );
    await commit(
      input(
        [["Acme", "Kazanıldı", "FR", "Elif", "other@acme.example", "9", ""]],
        { mode: "fill" },
      ),
    );
    expect((await db.select().from(leads).limit(1))[0]).toMatchObject({
      stage: "meeting",
      country: "DE",
    });
    expect(await db.select().from(contacts).orderBy(contacts.id)).toMatchObject(
      [{ email: "elif@acme.example" }],
    );
    expect(
      (await db.select().from(sponsorships).limit(1))[0]!.proposedAmount,
    ).toBe(5000);
  });

  it("overwrite replaces values, keeps blanks, and adds an unknown person as a second contact", async () => {
    await commit(input([row]));
    await commit(
      input(
        [["Acme", "Kazanıldı", "", "Can", "can@acme.example", "50000", ""]],
        { mode: "overwrite" },
      ),
    );
    expect((await db.select().from(leads).limit(1))[0]).toMatchObject({
      stage: "won",
      country: "TR",
      nextFollowUpAt: null,
    });
    expect(
      (await db.select().from(contacts).orderBy(contacts.id)).map((c) => [
        c.name,
        c.isPrimary,
      ]),
    ).toEqual([
      ["Elif", true],
      ["Can", false],
    ]);
    expect(
      (await db.select().from(sponsorships).limit(1))[0]!.proposedAmount,
    ).toBe(50000);
  });

  it("is idempotent when the same file is imported again", async () => {
    await commit(input([row], { mode: "overwrite" }));
    const [l, c, s, t] = await counts();
    expect(
      (await commit(input([row], { mode: "overwrite" }))).counts,
    ).toMatchObject({ create: 0, update: 0, skip: 1 });
    expect((await counts()).slice(0, 4)).toEqual([l, c, s, t]);
  });

  it("reports a repeated row in the same file, in the dry run too", async () => {
    const report = await runImport(input([row, row]), db, { dryRun: true });
    expect(report.counts).toMatchObject({ create: 1, skip: 1 });
    expect(report.rows[1].messages).toContain("Dosyada tekrar eden kayıt");
  });

  it("leaves an existing stage alone when the cell is unknown", async () => {
    await commit(input([row]));
    await commit(
      input([["Acme", "belki", "", "", "", "", ""]], { mode: "overwrite" }),
    );
    expect((await db.select().from(leads).limit(1))[0]!.stage).toBe(
      "negotiation",
    );
  });
});
