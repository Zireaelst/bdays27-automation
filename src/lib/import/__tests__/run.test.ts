import { eq } from "drizzle-orm";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.hoisted(() => {
  process.env.DATABASE_PATH = ":memory:";
});

import { createDb, type DB } from "@/lib/db";
import { activityLog, contacts, leads, sponsorships, teamMembers, touchpoints } from "@/lib/db/schema";
import type { ImportField } from "../fields";
import { runImport, type ImportInput } from "../run";

let db: DB;
beforeEach(() => {
  db = createDb(":memory:");
  migrate(db, { migrationsFolder: path.resolve(__dirname, "../../../../drizzle") });
  db.insert(teamMembers).values({ name: "Ayşe" }).run();
});

const mapping: ImportField[] = ["name", "stage", "country", "contactName", "email", "proposedAmount", "lastContactedAt"];
const input = (rows: string[][], over: Partial<ImportInput> = {}): ImportInput => ({ rows, mapping, defaultKind: "sponsor", mode: "skip", ...over });
const row = ["Acme", "Müzakere", "TR", "Elif", "elif@acme.example", "40000", "2026-03-05"];
const commit = (i: ImportInput) => runImport(i, db, { dryRun: false });
const counts = () => [leads, contacts, sponsorships, touchpoints, activityLog].map((t) => db.select().from(t).all().length);

describe("runImport", () => {
  it("dry run reports the outcome and writes nothing", () => {
    const report = runImport(input([row, ["", "", "x", "", "", "", ""]]), db, { dryRun: true });
    expect(report.counts).toEqual({ create: 1, update: 0, skip: 0, error: 1 });
    expect(report.rows[1]).toMatchObject({ line: 3, action: "error" });
    expect(counts()).toEqual([0, 0, 0, 0, 0]);
  });

  it("creates lead, primary contact, sponsorship and touchpoint without auto-advancing", () => {
    commit(input([row]));
    expect(db.select().from(leads).get()).toMatchObject({ name: "Acme", stage: "negotiation", lastContactAt: "2026-03-05T12:00:00.000Z" });
    expect(db.select().from(contacts).get()).toMatchObject({ name: "Elif", isPrimary: true });
    expect(db.select().from(sponsorships).get()).toMatchObject({ proposedAmount: 40000, currency: "USD" });
    expect(db.select().from(touchpoints).all()).toHaveLength(1);
    expect(db.select().from(activityLog).where(eq(activityLog.entityType, "import")).all()).toHaveLength(1);
  });

  it("keeps a new lead at target when only a last-contact date is given", () => {
    commit(input([["Acme", "", "", "", "", "", "2026-03-05"]]));
    expect(db.select().from(leads).get()!.stage).toBe("target");
  });

  it("matches by kind and name, ignoring case, and skips", () => {
    commit(input([row]));
    expect(commit(input([["ACME", "", "DE", "", "", "", ""]])).counts.skip).toBe(1);
    expect(db.select().from(leads).get()!.country).toBe("TR");
  });

  it("treats the same name with another kind as a new lead", () => {
    commit(input([row]));
    expect(commit(input([row], { defaultKind: "partner" })).counts.create).toBe(1);
  });

  it("fill only completes empty fields", () => {
    commit(input([["Acme", "", "", "Elif", "", "", ""]]));
    commit(input([["Acme", "Meet", "DE", "Elif", "elif@acme.example", "5000", ""]], { mode: "fill" }));
    commit(input([["Acme", "Kazanıldı", "FR", "Elif", "other@acme.example", "9", ""]], { mode: "fill" }));
    expect(db.select().from(leads).get()).toMatchObject({ stage: "meeting", country: "DE" });
    expect(db.select().from(contacts).all()).toMatchObject([{ email: "elif@acme.example" }]);
    expect(db.select().from(sponsorships).get()!.proposedAmount).toBe(5000);
  });

  it("overwrite replaces values, keeps blanks, and adds an unknown person as a second contact", () => {
    commit(input([row]));
    commit(input([["Acme", "Kazanıldı", "", "Can", "can@acme.example", "50000", ""]], { mode: "overwrite" }));
    expect(db.select().from(leads).get()).toMatchObject({ stage: "won", country: "TR", nextFollowUpAt: null });
    expect(db.select().from(contacts).all().map((c) => [c.name, c.isPrimary])).toEqual([["Elif", true], ["Can", false]]);
    expect(db.select().from(sponsorships).get()!.proposedAmount).toBe(50000);
  });

  it("is idempotent when the same file is imported again", () => {
    commit(input([row], { mode: "overwrite" }));
    const [l, c, s, t] = counts();
    expect(commit(input([row], { mode: "overwrite" })).counts).toMatchObject({ create: 0, update: 0, skip: 1 });
    expect(counts().slice(0, 4)).toEqual([l, c, s, t]);
  });

  it("reports a repeated row in the same file, in the dry run too", () => {
    const report = runImport(input([row, row]), db, { dryRun: true });
    expect(report.counts).toMatchObject({ create: 1, skip: 1 });
    expect(report.rows[1].messages).toContain("Dosyada tekrar eden kayıt");
  });

  it("leaves an existing stage alone when the cell is unknown", () => {
    commit(input([row]));
    commit(input([["Acme", "belki", "", "", "", "", ""]], { mode: "overwrite" }));
    expect(db.select().from(leads).get()!.stage).toBe("negotiation");
  });
});
