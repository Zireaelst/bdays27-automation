import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { beforeEach, describe, expect, it, vi } from "vitest";

// Keep the module-level singleton away from the real data/app.db.
vi.hoisted(() => {
  process.env.DATABASE_PATH = ":memory:";
});

import { createDb, type DB } from "@/lib/db";
import * as s from "@/lib/db/schema";
import { recordTouchpoint } from "@/lib/services/core";
import { getAgenda, getFollowUpQueue, getUnanswered, groupByAssignee } from "../followups";

const now = new Date("2027-01-20T12:00:00");
const at = (day: number, hour = 9) => new Date(2027, 0, day, hour).toISOString();

let db: DB;
const addLead = (name: string) => db.insert(s.leads).values({ kind: "sponsor", name }).returning().get().id;

beforeEach(() => {
  db = createDb(":memory:");
  migrate(db, { migrationsFolder: "drizzle" });
});

describe("follow-up queries", () => {
  it("queues overdue leads and drops them once closed", () => {
    const a = addLead("A");
    recordTouchpoint({ leadId: a, channel: "email", direction: "outbound", occurredAt: at(1) }, db);
    const [item] = getFollowUpQueue(now, db);
    expect(item).toMatchObject({ leadId: a, urgency: "overdue", suggestedChannel: "email" });
  });

  it("lists pending outbound older than N days, once per lead", () => {
    const a = addLead("A");
    recordTouchpoint({ leadId: a, channel: "email", direction: "outbound", occurredAt: at(1) }, db);
    recordTouchpoint({ leadId: a, channel: "email", direction: "outbound", occurredAt: at(5) }, db);
    const b = addLead("B");
    recordTouchpoint({ leadId: b, channel: "email", direction: "outbound", occurredAt: at(18) }, db);
    expect(getUnanswered(7, now, db).map((i) => [i.leadId, i.days])).toEqual([[a, 15]]);
  });

  it("collects today's agenda", () => {
    const a = addLead("A");
    db.insert(s.meetings).values([
      { leadId: a, title: "today", scheduledAt: at(20, 15) },
      { leadId: a, title: "tomorrow", scheduledAt: at(21) },
      { leadId: a, title: "next week", scheduledAt: at(27) },
      { leadId: a, title: "cancelled", scheduledAt: at(20), status: "cancelled" },
    ]).run();
    db.insert(s.tasks).values([
      { title: "late", dueDate: at(18) },
      { title: "done", dueDate: at(18), status: "done" },
      { title: "future", dueDate: at(25) },
    ]).run();
    db.insert(s.deliverables).values({ leadId: a, direction: "from_them", title: "logo", dueDate: at(19) }).run();
    const agenda = getAgenda(now, db);
    expect(agenda.meetings.map((m) => [m.title, m.day])).toEqual([["today", "today"], ["tomorrow", "tomorrow"]]);
    expect(agenda.tasks.map((t) => [t.title, t.overdue])).toEqual([["late", true]]);
    expect(agenda.deliverables.map((d) => d.title)).toEqual(["logo"]);
  });

  it("puts unassigned last", () => {
    expect(groupByAssignee([{ assigneeName: null }, { assigneeName: "Mert" }, { assigneeName: "Ayşe" }]).map(([n]) => n)).toEqual(["Ayşe", "Mert", "Atanmamış"]);
  });
});
