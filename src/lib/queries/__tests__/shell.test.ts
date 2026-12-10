import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { beforeEach, describe, expect, it, vi } from "vitest";

// Keep the module-level singleton away from the real data/app.db.
vi.hoisted(() => {
  process.env.DATABASE_PATH = ":memory:";
});

import { createDb, type DB } from "@/lib/db";
import * as s from "@/lib/db/schema";
import { navCounts, searchWorkspace } from "../ops";

let db: DB;

beforeEach(() => {
  db = createDb(":memory:");
  migrate(db, { migrationsFolder: "drizzle" });
});

describe("global search", () => {
  it("matches Turkish letters from an unaccented query and links to the right page", () => {
    const lead = db.insert(s.leads).values({ kind: "speaker", name: "Işıl Çağrı" }).returning().get();
    db.insert(s.contacts).values({ leadId: lead.id, name: "Asistan", telegram: "@isil_ekip" }).run();
    const task = db.insert(s.tasks).values({ title: "Işıl için bilet" }).returning().get();

    expect(searchWorkspace("isil", db).map((r) => r.href)).toEqual([
      `/leads/${lead.id}`,
      `/leads/${lead.id}`,
      `/tasks#task-${task.id}`,
    ]);
  });

  it("treats wildcard characters literally and ignores blank queries", () => {
    db.insert(s.leads).values({ kind: "sponsor", name: "Acme" }).run();
    for (const query of ["*", "?", "[", "   "]) expect(searchWorkspace(query, db)).toEqual([]);
  });
});

describe("nav badges", () => {
  it("counts only items due before today in Istanbul, skipping archived leads and done tasks", () => {
    const now = new Date("2027-01-20T12:00:00+03:00");
    const yesterday = "2027-01-19T23:00:00+03:00";
    const today = "2027-01-20T01:00:00+03:00";
    const iso = (value: string) => new Date(value).toISOString();
    db.insert(s.leads)
      .values([
        { kind: "sponsor", name: "Late", nextFollowUpAt: iso(yesterday) },
        { kind: "sponsor", name: "Today", nextFollowUpAt: iso(today) },
        { kind: "sponsor", name: "Archived", nextFollowUpAt: iso(yesterday), archived: true },
      ])
      .run();
    db.insert(s.tasks)
      .values([
        { title: "Late", dueDate: iso(yesterday) },
        { title: "Today", dueDate: iso(today) },
        { title: "Done", dueDate: iso(yesterday), status: "done" },
      ])
      .run();

    expect(navCounts(now, db)).toEqual({ followUps: 1, overdueTasks: 1 });
  });
});
