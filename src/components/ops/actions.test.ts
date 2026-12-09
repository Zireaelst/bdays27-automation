import { beforeAll, expect, it, vi } from "vitest";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { activityLog, leads, meetings, tasks, teamMembers } from "@/lib/db/schema";
import { saveMember, removeMember } from "@/app/team/actions";
import { saveTask, setTaskStatus } from "@/app/tasks/actions";
import { advanceLead, createMeeting, finishMeeting } from "@/app/meetings/actions";
import { saveSettings } from "@/app/settings/actions";
import { getSetting, recordTouchpoint } from "@/lib/services/core";

vi.hoisted(() => {
  process.env.DATABASE_PATH = ":memory:";
});
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error("redirect " + url);
  },
}));
beforeAll(() => migrate(db, { migrationsFolder: "drizzle" }));
function form(values: Record<string, string | number>) {
  const f = new FormData();
  for (const [k, v] of Object.entries(values)) f.set(k, String(v));
  return f;
}
it("keeps assignments, completion dates and audit history consistent across edits and deletion", async () => {
  const member = { name: "Ada", role: "", email: "", phone: "", telegram: "", active: "on" };
  expect(await saveMember(form(member))).toBeNull();
  const owner = db.select().from(teamMembers).get()!;
  expect(await saveMember(form({ ...member, id: owner.id, role: "Etkinlik" }))).toBeNull();
  const task = {
    title: "Toplantı hazırla",
    description: "",
    assigneeId: owner.id,
    leadId: "",
    priority: "high",
    dueDate: "2027-01-30",
  };
  expect(await saveTask(form(task))).toBeNull();
  const row = db.select().from(tasks).get()!;
  expect(await saveTask(form({ ...task, id: row.id, description: "Gündem" }))).toBeNull();
  expect(await setTaskStatus(form({ id: row.id, status: "done" }))).toBeNull();
  const completed = db.select().from(tasks).get()!.completedAt;
  expect(completed).toBeTruthy();
  await setTaskStatus(form({ id: row.id, status: "done" }));
  expect(db.select().from(tasks).get()!.completedAt).toBe(completed);
  await setTaskStatus(form({ id: row.id, status: "todo" }));
  expect(db.select().from(tasks).get()!.completedAt).toBeNull();
  await removeMember(form({ id: owner.id, confirm: "on" }));
  expect(db.select().from(tasks).get()!.assigneeId).toBeNull();
  expect(db.select().from(activityLog).where(eq(activityLog.entityType, "task")).all()).toHaveLength(4);
});
it("records a local meeting in UTC and requires an explicit stage promotion after completion", async () => {
  const lead = db
    .insert(leads)
    .values({ kind: "speaker", name: "Konuşmacı", stage: "invited" })
    .returning()
    .get();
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
  const meeting = db.select().from(meetings).get()!;
  expect(meeting.scheduledAt).toBe("2027-01-30T09:30:00.000Z");
  expect(await advanceLead(form({ id: meeting.id }))).toBeTruthy();
  await expect(
    finishMeeting(form({ id: meeting.id, status: "done", outcome: "Anlaşıldı", notes: "Sunum bekleniyor" })),
  ).rejects.toThrow("redirect");
  expect(db.select().from(leads).where(eq(leads.id, lead.id)).get()?.stage).toBe("invited");
  expect(await advanceLead(form({ id: meeting.id }))).toBeNull();
  expect(db.select().from(leads).where(eq(leads.id, lead.id)).get()?.stage).toBe("meeting");
});
it("rejects invalid rates atomically and refreshes outstanding follow-ups on interval change", async () => {
  const lead = db.insert(leads).values({ kind: "sponsor", name: "Sponsor" }).returning().get();
  recordTouchpoint({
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
  expect(getSetting("sponsor_budget_target")).toBeNull();
  expect(
    await saveSettings(
      form({ ...values, fx_rates: JSON.stringify({ TRY: 0.03, USD: 1, USDC: 1, USDT: 1, EUR: 1.1 }) }),
    ),
  ).toBeNull();
  expect(db.select().from(leads).where(eq(leads.id, lead.id)).get()?.nextFollowUpAt).toBe(
    "2027-01-04T09:00:00.000Z",
  );
});
