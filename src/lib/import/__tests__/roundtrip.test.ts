import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";

vi.hoisted(() => {
  process.env.DATABASE_PATH = ":memory:";
});

import { createDb } from "@/lib/db";
import { contacts, leads, sponsorships, teamMembers } from "@/lib/db/schema";
import { buildExport, EXPORT_ENTITIES } from "@/lib/queries/platform";
import { recordTouchpoint } from "@/lib/services/core";
import { parseCsv, toCsv } from "../csv";
import { guessMapping } from "../guess";
import { runImport } from "../run";

function freshDb() {
  const db = createDb(":memory:");
  migrate(db, { migrationsFolder: path.resolve(__dirname, "../../../../drizzle") });
  db.insert(teamMembers).values({ name: "Ayşe" }).run();
  return db;
}

describe("export", () => {
  it("builds every entity, even when empty", () => {
    const db = freshDb();
    for (const entity of EXPORT_ENTITIES) {
      const { headers, rows } = buildExport(entity, db);
      expect(headers.length).toBeGreaterThan(3);
      expect(rows).toEqual([]);
    }
  });

  it("leads CSV can be imported into an empty database without loss", () => {
    const source = freshDb();
    const lead = source
      .insert(leads)
      .values({ kind: "sponsor", name: "Acme", stage: "meeting", priority: "high", ownerId: 1, country: "TR", tags: ["defi", "l2"], notes: "satır 1\nsatır 2" })
      .returning()
      .get();
    source.insert(contacts).values({ leadId: lead.id, name: "Elif", phone: "+90 555 000 0001", telegram: "@elif", isPrimary: true }).run();
    source.insert(sponsorships).values({ leadId: lead.id, tier: "gold", proposedAmount: 40000, currency: "EUR" }).run();
    recordTouchpoint({ leadId: lead.id, channel: "in_person", direction: "outbound", occurredAt: "2026-03-05T09:30:00.000Z" }, source);

    const first = buildExport("leads", source);
    const csv = parseCsv(toCsv(first.headers, first.rows));
    const target = freshDb();
    const report = runImport({ rows: csv.rows, mapping: guessMapping(csv.headers, "sponsor"), defaultKind: "sponsor", mode: "skip" }, target, { dryRun: false });

    expect(report.counts.create).toBe(1);
    expect(report.rows[0].messages).toEqual([]);
    const second = buildExport("leads", target);
    // The imported touchpoint carries its own summary; every other column survives.
    const summary = first.headers.indexOf("Son hareket özeti");
    const strip = (row: unknown[]) => row.filter((_, i) => i !== summary).map((v) => v ?? null);
    expect(strip(second.rows[0])).toEqual(strip(first.rows[0]));
  });
});
