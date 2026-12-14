import { createTestDb } from "@/lib/db/migrate";
import { beforeEach, describe, expect, it } from "vitest";

import { type DB } from "@/lib/db";
import * as s from "@/lib/db/schema";
import { recordTouchpoint } from "@/lib/services/core";
import {
  getAgenda,
  getFollowUpQueue,
  getUnanswered,
  groupByAssignee,
} from "../followups";

const now = new Date("2027-01-20T12:00:00");
const at = (day: number, hour = 9) =>
  new Date(2027, 0, day, hour).toISOString();

let db: DB;
const addLead = async (name: string) =>
  (await db.insert(s.leads).values({ kind: "sponsor", name }).returning())[0]
    .id;

beforeEach(async () => {
  db = await createTestDb();
});

describe("follow-up queries", () => {
  it("queues overdue leads and drops them once closed", async () => {
    const a = await addLead("A");
    await recordTouchpoint(
      { leadId: a, channel: "email", direction: "outbound", occurredAt: at(1) },
      db,
    );
    const [item] = await getFollowUpQueue(now, db);
    expect(item).toMatchObject({
      leadId: a,
      urgency: "overdue",
      suggestedChannel: "email",
    });
  });

  it("lists pending outbound older than N days, once per lead", async () => {
    const a = await addLead("A");
    await recordTouchpoint(
      { leadId: a, channel: "email", direction: "outbound", occurredAt: at(1) },
      db,
    );
    await recordTouchpoint(
      { leadId: a, channel: "email", direction: "outbound", occurredAt: at(5) },
      db,
    );
    const b = await addLead("B");
    await recordTouchpoint(
      {
        leadId: b,
        channel: "email",
        direction: "outbound",
        occurredAt: at(18),
      },
      db,
    );
    expect(
      (await getUnanswered(7, now, db)).map((i) => [i.leadId, i.days]),
    ).toEqual([[a, 15]]);
  });

  it("collects today's agenda", async () => {
    const a = await addLead("A");
    await db.insert(s.meetings).values([
      { leadId: a, title: "today", scheduledAt: at(20, 15) },
      { leadId: a, title: "tomorrow", scheduledAt: at(21) },
      { leadId: a, title: "next week", scheduledAt: at(27) },
      {
        leadId: a,
        title: "cancelled",
        scheduledAt: at(20),
        status: "cancelled",
      },
    ]);
    await db.insert(s.tasks).values([
      { title: "late", dueDate: at(18) },
      { title: "done", dueDate: at(18), status: "done" },
      { title: "future", dueDate: at(25) },
    ]);
    await db.insert(s.deliverables).values({
      leadId: a,
      direction: "from_them",
      title: "logo",
      dueDate: at(19),
    });
    const agenda = await getAgenda(now, db);
    expect(agenda.meetings.map((m) => [m.title, m.day])).toEqual([
      ["today", "today"],
      ["tomorrow", "tomorrow"],
    ]);
    expect(agenda.tasks.map((t) => [t.title, t.overdue])).toEqual([
      ["late", true],
    ]);
    expect(agenda.deliverables.map((d) => d.title)).toEqual(["logo"]);
  });

  it("puts unassigned last", () => {
    expect(
      groupByAssignee([
        { assigneeName: null },
        { assigneeName: "Mert" },
        { assigneeName: "Ayşe" },
      ]).map(([n]) => n),
    ).toEqual(["Ayşe", "Mert", "Atanmamış"]);
  });
});
