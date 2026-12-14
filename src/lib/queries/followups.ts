// Read models for /today, /followups and the notification digest.
import { and, asc, eq, inArray, isNotNull, ne } from "drizzle-orm";
import { db as defaultDb, type DB } from "@/lib/db";
import {
  contacts,
  deliverables,
  leads,
  meetings,
  tasks,
  teamMembers,
  templates,
  touchpoints,
  type Contact,
  type Lead,
  type Touchpoint,
} from "@/lib/db/schema";
import {
  CLOSED_STAGES,
  WON_STAGES,
  type Channel,
  type Stage,
} from "@/lib/domain/constants";
import {
  daysSince,
  followUpUrgency,
  type FollowUpUrgency,
} from "@/lib/domain/followup";
import {
  contactChannels,
  dueBucket,
  parseDue,
  primaryContact,
  suggestChannel,
  summarizeThread,
  type ThreadSummary,
} from "@/components/followups/logic";

const DAY = 24 * 60 * 60 * 1000;
export const DEFAULT_NO_REPLY_DAYS = 7;

export interface FollowUpItem {
  leadId: number;
  kind: string;
  name: string;
  company: string | null;
  topic: string | null;
  country: string | null;
  stage: string;
  priority: string;
  ownerId: number | null;
  ownerName: string | null;
  dueAt: string;
  urgency: Exclude<FollowUpUrgency, "none">;
  thread: ThreadSummary;
  contact: Contact | null;
  channels: Channel[];
  suggestedChannel: Channel;
}

const memberNames = async (db: DB) =>
  new Map((await db.select().from(teamMembers)).map((m) => [m.id, m.name]));

function groupByLead<T extends { leadId: number }>(rows: T[]) {
  const map = new Map<number, T[]>();
  for (const r of rows) map.set(r.leadId, [...(map.get(r.leadId) ?? []), r]);
  return map;
}

const PRIORITY_RANK: Record<string, number> = { high: 0, medium: 1, low: 2 };

/** Every lead with a scheduled follow-up, most overdue first. */
export async function getFollowUpQueue(
  now = new Date(),
  db: DB = defaultDb,
): Promise<FollowUpItem[]> {
  const rows: Lead[] = await db
    .select()
    .from(leads)
    .where(and(eq(leads.archived, false), isNotNull(leads.nextFollowUpAt)));
  if (!rows.length) return [];
  const ids = rows.map((l) => l.id);
  const tps = groupByLead<Touchpoint>(
    await db.select().from(touchpoints).where(inArray(touchpoints.leadId, ids)),
  );
  const people = groupByLead<Contact>(
    await db
      .select()
      .from(contacts)
      .where(inArray(contacts.leadId, ids))
      .orderBy(asc(contacts.id)),
  );
  const members = await memberNames(db);

  return rows
    .map((l) => {
      const thread = summarizeThread(tps.get(l.id) ?? [], now);
      const contact = primaryContact(people.get(l.id) ?? []);
      const channels = contactChannels(contact);
      return {
        leadId: l.id,
        kind: l.kind,
        name: l.name,
        company: l.company,
        topic: l.topic,
        country: l.country,
        stage: l.stage,
        priority: l.priority,
        ownerId: l.ownerId,
        ownerName: l.ownerId ? (members.get(l.ownerId) ?? null) : null,
        dueAt: l.nextFollowUpAt!,
        urgency: followUpUrgency(
          l.nextFollowUpAt,
          now,
        ) as FollowUpItem["urgency"],
        thread,
        contact,
        channels,
        suggestedChannel: suggestChannel(thread, channels),
      };
    })
    .sort(
      (a, b) =>
        a.dueAt.slice(0, 10).localeCompare(b.dueAt.slice(0, 10)) ||
        (PRIORITY_RANK[a.priority] ?? 1) - (PRIORITY_RANK[b.priority] ?? 1) ||
        a.dueAt.localeCompare(b.dueAt),
    );
}

export function groupFollowUps(items: FollowUpItem[]) {
  return {
    overdue: items.filter((i) => i.urgency === "overdue"),
    today: items.filter((i) => i.urgency === "today"),
    soon: items.filter((i) => i.urgency === "soon"),
    later: items.filter((i) => i.urgency === "later"),
  };
}

export interface NoReplyItem {
  touchpointId: number;
  leadId: number;
  leadName: string;
  channel: string;
  subject: string | null;
  summary: string | null;
  occurredAt: string;
  days: number;
  ownerName: string | null;
}

/** "Cevapsız kalanlar": outbound messages still pending after more than `olderThanDays` days. One row per lead (latest). */
export async function getUnanswered(
  olderThanDays = DEFAULT_NO_REPLY_DAYS,
  now = new Date(),
  db: DB = defaultDb,
): Promise<NoReplyItem[]> {
  const rows = await db
    .select({ tp: touchpoints, lead: leads })
    .from(touchpoints)
    .innerJoin(leads, eq(touchpoints.leadId, leads.id))
    .where(
      and(
        eq(touchpoints.direction, "outbound"),
        eq(touchpoints.replyStatus, "pending"),
        eq(leads.archived, false),
      ),
    );
  const members = await memberNames(db);
  const latest = new Map<number, (typeof rows)[number]>();
  for (const r of rows) {
    const stage = r.lead.stage as Stage;
    if (CLOSED_STAGES.includes(stage) || WON_STAGES.includes(stage)) continue;
    const prev = latest.get(r.lead.id);
    if (!prev || r.tp.occurredAt > prev.tp.occurredAt) latest.set(r.lead.id, r);
  }
  return [...latest.values()]
    .map(({ tp, lead }) => ({
      touchpointId: tp.id,
      leadId: lead.id,
      leadName: lead.name,
      channel: tp.channel,
      subject: tp.subject,
      summary: tp.summary,
      occurredAt: tp.occurredAt,
      days: daysSince(tp.occurredAt, now)!,
      ownerName: lead.ownerId ? (members.get(lead.ownerId) ?? null) : null,
    }))
    .filter((i) => i.days > olderThanDays)
    .sort((a, b) => b.days - a.days);
}

export interface TaskItem {
  id: number;
  title: string;
  dueDate: string;
  status: string;
  priority: string;
  leadId: number | null;
  leadName: string | null;
  assigneeName: string | null;
  overdue: boolean;
}

/** All unfinished tasks (with or without a due date), soonest first. */
export async function getOpenTasks(db: DB = defaultDb) {
  const members = await memberNames(db);
  return (
    await db
      .select({ task: tasks, leadName: leads.name })
      .from(tasks)
      .leftJoin(leads, eq(tasks.leadId, leads.id))
      .where(ne(tasks.status, "done"))
  )
    .map(({ task, leadName }) => ({
      ...task,
      leadName,
      assigneeName: task.assigneeId
        ? (members.get(task.assigneeId) ?? null)
        : null,
    }))
    .sort((a, b) => (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999"));
}

/** Tasks overdue or due today. */
export async function getDueTasks(
  now = new Date(),
  db: DB = defaultDb,
): Promise<TaskItem[]> {
  return (await getOpenTasks(db)).flatMap((t) => {
    const bucket = dueBucket(t.dueDate, now);
    return t.dueDate && (bucket === "overdue" || bucket === "today")
      ? [{ ...t, dueDate: t.dueDate, overdue: bucket === "overdue" }]
      : [];
  });
}

export const UNASSIGNED = "Atanmamış";

export function groupByAssignee<T extends { assigneeName: string | null }>(
  items: T[],
): [string, T[]][] {
  const map = new Map<string, T[]>();
  for (const i of items) {
    const key = i.assigneeName ?? UNASSIGNED;
    map.set(key, [...(map.get(key) ?? []), i]);
  }
  return [...map.entries()].sort(([a], [b]) =>
    a === UNASSIGNED ? 1 : b === UNASSIGNED ? -1 : a.localeCompare(b, "tr"),
  );
}

export interface DeliverableItem {
  id: number;
  title: string;
  direction: string;
  dueDate: string;
  status: string;
  leadId: number;
  leadName: string;
  ownerName: string | null;
}

/** Unfinished deliverables whose due date has passed (optionally also those due today). */
export async function getOverdueDeliverables(
  now = new Date(),
  db: DB = defaultDb,
  { includeToday = false } = {},
): Promise<DeliverableItem[]> {
  const members = await memberNames(db);
  return (
    await db
      .select({ d: deliverables, leadName: leads.name })
      .from(deliverables)
      .innerJoin(leads, eq(deliverables.leadId, leads.id))
      .where(
        and(
          ne(deliverables.status, "done"),
          isNotNull(deliverables.dueDate),
          eq(leads.archived, false),
        ),
      )
  )
    .filter(({ d }) => {
      const bucket = dueBucket(d.dueDate, now);
      return bucket === "overdue" || (includeToday && bucket === "today");
    })
    .map(({ d, leadName }) => ({
      ...d,
      dueDate: d.dueDate!,
      leadName,
      ownerName: d.ownerId ? (members.get(d.ownerId) ?? null) : null,
    }))
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
}

export interface MeetingItem {
  id: number;
  title: string;
  scheduledAt: string;
  durationMin: number;
  link: string | null;
  location: string | null;
  attendees: string | null;
  leadId: number;
  leadName: string;
  day: "today" | "tomorrow";
}

/** Planned meetings today and tomorrow (local time). */
export async function getUpcomingMeetings(
  now = new Date(),
  db: DB = defaultDb,
): Promise<MeetingItem[]> {
  const start = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
  ).getTime();
  const tomorrow = start + DAY;
  const end = start + 2 * DAY;
  return (
    await db
      .select({ m: meetings, leadName: leads.name })
      .from(meetings)
      .innerJoin(leads, eq(meetings.leadId, leads.id))
      .where(eq(meetings.status, "planned"))
  )
    .flatMap(({ m, leadName }) => {
      const at = parseDue(m.scheduledAt).getTime();
      return at >= start && at < end
        ? [
            {
              ...m,
              leadName,
              day: at < tomorrow ? ("today" as const) : ("tomorrow" as const),
            },
          ]
        : [];
    })
    .sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt));
}

export async function getAgenda(now = new Date(), db: DB = defaultDb) {
  return {
    followUps: groupFollowUps(await getFollowUpQueue(now, db)),
    meetings: await getUpcomingMeetings(now, db),
    tasks: await getDueTasks(now, db),
    deliverables: await getOverdueDeliverables(now, db),
  };
}

export async function getTemplates(db: DB = defaultDb) {
  return await db.select().from(templates).orderBy(asc(templates.name));
}

export async function getMembers(db: DB = defaultDb) {
  return await db
    .select()
    .from(teamMembers)
    .where(eq(teamMembers.active, true))
    .orderBy(asc(teamMembers.id));
}
