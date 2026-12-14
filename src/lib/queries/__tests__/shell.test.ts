import { createTestDb } from "@/lib/db/migrate";
import { beforeEach, describe, expect, it } from "vitest";

import { type DB } from "@/lib/db";
import * as s from "@/lib/db/schema";
import { navCounts, searchWorkspace } from "../ops";

let db: DB;

beforeEach(async () => {
  db = await createTestDb();
});

describe("global search", () => {
  it("matches Turkish letters from an unaccented query and links to the right page", async () => {
    const [lead] = await db
      .insert(s.leads)
      .values({ kind: "speaker", name: "Işıl Çağrı" })
      .returning();
    await db
      .insert(s.contacts)
      .values({ leadId: lead.id, name: "Asistan", telegram: "@isil_ekip" });
    const [task] = await db
      .insert(s.tasks)
      .values({ title: "Işıl için bilet" })
      .returning();

    expect((await searchWorkspace("isil", db)).map((r) => r.href)).toEqual([
      `/leads/${lead.id}`,
      `/leads/${lead.id}`,
      `/tasks#task-${task.id}`,
    ]);
  });

  it("treats wildcard characters literally and ignores blank queries", async () => {
    await db.insert(s.leads).values({ kind: "sponsor", name: "Acme" });
    for (const query of ["%", "_", "\\", "*", "?", "[", "   "])
      expect(await searchWorkspace(query, db)).toEqual([]);
  });
});

describe("nav badges", () => {
  it("counts only items due before today in Istanbul, skipping archived leads and done tasks", async () => {
    const now = new Date("2027-01-20T12:00:00+03:00");
    const yesterday = "2027-01-19T23:00:00+03:00";
    const today = "2027-01-20T01:00:00+03:00";
    const iso = (value: string) => new Date(value).toISOString();
    await db.insert(s.leads).values([
      { kind: "sponsor", name: "Late", nextFollowUpAt: iso(yesterday) },
      { kind: "sponsor", name: "Today", nextFollowUpAt: iso(today) },
      {
        kind: "sponsor",
        name: "Archived",
        nextFollowUpAt: iso(yesterday),
        archived: true,
      },
    ]);
    await db.insert(s.tasks).values([
      { title: "Late", dueDate: iso(yesterday) },
      { title: "Today", dueDate: iso(today) },
      { title: "Done", dueDate: iso(yesterday), status: "done" },
    ]);

    expect(await navCounts(now, db)).toEqual({ followUps: 1, overdueTasks: 1 });
  });
});
