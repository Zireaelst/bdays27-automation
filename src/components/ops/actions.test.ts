import { beforeEach, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import type { DB } from "@/lib/db";
import { createTestDb } from "@/lib/db/migrate";
import { db } from "@/lib/db";
import {
  activityLog,
  leads,
  meetings,
  tasks,
  teamMembers,
} from "@/lib/db/schema";
import { saveMember, removeMember } from "@/app/team/actions";
import { saveTask, setTaskStatus } from "@/app/tasks/actions";
import {
  advanceLead,
  createMeeting,
  finishMeeting,
} from "@/app/meetings/actions";
import { saveSettings } from "@/app/settings/actions";
import { getSetting, recordTouchpoint } from "@/lib/services/core";

const testDb = vi.hoisted(() => ({ current: undefined as unknown as DB }));
vi.mock("@/lib/db", async (orig) => ({
  ...(await orig<typeof import("@/lib/db")>()),
  db: new Proxy({} as DB, {
    get(_target, prop) {
      const value = Reflect.get(testDb.current, prop, testDb.current);
      return typeof value === "function" ? value.bind(testDb.current) : value;
    },
  }),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error("redirect " + url);
  },
}));
beforeEach(async () => {
  testDb.current = await createTestDb();
});
function form(values: Record<string, string | number>) {
  const f = new FormData();
  for (const [k, v] of Object.entries(values)) f.set(k, String(v));
  return f;
}
it("keeps assignments, completion dates and audit history consistent across edits and deletion", async () => {
  const member = {
    name: "Ada",
    role: "",
    email: "",
    phone: "",
    telegram: "",
    active: "on",
  };
  expect(await saveMember(form(member))).toBeNull();
  const owner = (await db.select().from(teamMembers))[0];
  expect(
    await saveMember(form({ ...member, id: owner.id, role: "Etkinlik" })),
  ).toBeNull();
  const task = {
    title: "Toplantı hazırla",
    description: "",
    assigneeId: owner.id,
    leadId: "",
    priority: "high",
    dueDate: "2027-01-30",
  };
  expect(await saveTask(form(task))).toBeNull();
  const row = (await db.select().from(tasks))[0];
  expect(
    await saveTask(form({ ...task, id: row.id, description: "Gündem" })),
  ).toBeNull();
  expect(await setTaskStatus(form({ id: row.id, status: "done" }))).toBeNull();
  const completed = (await db.select().from(tasks))[0].completedAt;
  expect(completed).toBeTruthy();
  await setTaskStatus(form({ id: row.id, status: "done" }));
  expect((await db.select().from(tasks))[0].completedAt).toBe(completed);
  await setTaskStatus(form({ id: row.id, status: "todo" }));
  expect((await db.select().from(tasks))[0].completedAt).toBeNull();
  await removeMember(form({ id: owner.id, confirm: "on" }));
  expect((await db.select().from(tasks))[0].assigneeId).toBeNull();
  expect(
    await db
      .select()
      .from(activityLog)
      .where(eq(activityLog.entityType, "task")),
  ).toHaveLength(4);
});
it("records a local meeting in UTC and requires an explicit stage promotion after completion", async () => {
  const [lead] = await db
    .insert(leads)
    .values({ kind: "speaker", name: "Konuşmacı", stage: "invited" })
    .returning();
  const data = {
    leadId: lead.id,
    title: "Plan",
    scheduledAt: "2027-01-30T12:30",
    durationMin: 45,
    link: "",
    attendees: "",
    location: "",
  };
  expect(await createMeeting(form(data))).toBeNull();
  const meeting = (await db.select().from(meetings))[0];
  expect(meeting.scheduledAt).toBe("2027-01-30T09:30:00.000Z");
  expect(await advanceLead(form({ id: meeting.id }))).toBeTruthy();
  await expect(
    finishMeeting(
      form({
        id: meeting.id,
        status: "done",
        outcome: "Anlaşıldı",
        notes: "Sunum bekleniyor",
      }),
    ),
  ).rejects.toThrow("redirect");
  expect(
    (await db.select().from(leads).where(eq(leads.id, lead.id)))[0]?.stage,
  ).toBe("invited");
  expect(await advanceLead(form({ id: meeting.id }))).toBeNull();
  expect(
    (await db.select().from(leads).where(eq(leads.id, lead.id)))[0]?.stage,
  ).toBe("meeting");
});
it("rejects invalid rates atomically and refreshes outstanding follow-ups on interval change", async () => {
  const [lead] = await db
    .insert(leads)
    .values({ kind: "sponsor", name: "Sponsor" })
    .returning();
  await recordTouchpoint({
    leadId: lead.id,
    channel: "email",
    direction: "outbound",
    occurredAt: "2027-01-01T09:00:00.000Z",
  });
  const values = {
    base_currency: "USD",
    sponsor_budget_target: 20000,
    default_follow_up_days: 3,
    speaker_target: 10,
    sponsor_target: 30,
    event_date: "2027-05-15",
    fx_rates: "[]",
  };
  expect(await saveSettings(form(values))).toBeTruthy();
  expect(await getSetting("sponsor_budget_target")).toBeNull();
  expect(
    await saveSettings(
      form({
        ...values,
        fx_rates: JSON.stringify({
          TRY: 0.03,
          USD: 1,
          USDC: 1,
          USDT: 1,
          EUR: 1.1,
        }),
      }),
    ),
  ).toBeNull();
  expect(
    (await db.select().from(leads).where(eq(leads.id, lead.id)))[0]
      ?.nextFollowUpAt,
  ).toBe("2027-01-04T09:00:00.000Z");
});
