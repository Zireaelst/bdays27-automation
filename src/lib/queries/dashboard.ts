import { and, desc, eq, gte, lte } from "drizzle-orm";
import { db } from "@/lib/db";
import { activityLog, leads, touchpoints } from "@/lib/db/schema";
import {
  CHANNELS,
  LEAD_KINDS,
  SETTING_KEYS as K,
  stagesFor,
  WON_STAGES,
  SPONSOR_TYPE_LABELS,
  type Channel,
  type SponsorType,
  type Stage,
} from "@/lib/domain/constants";
import {
  allMeetings,
  allMembers,
  allSettings,
  allTasks,
  sponsorBook,
} from "./ops";
import {
  dayKey,
  isOverdue,
  replyRate,
  shiftDay,
  weekStart,
  workload,
} from "@/components/ops/metrics";

export async function dashboard(now = new Date()) {
  const config = await allSettings(),
    book = await sponsorBook(config);
  const today = dayKey(now),
    monday = weekStart(today),
    firstWeek = shiftDay(monday, -49);
  const roster = await db
    .select({
      id: leads.id,
      name: leads.name,
      kind: leads.kind,
      stage: leads.stage,
      sponsorType: leads.sponsorType,
      sheetTab: leads.sheetTab,
      ownerId: leads.ownerId,
      lastContactAt: leads.lastContactAt,
      lastReplyAt: leads.lastReplyAt,
      nextFollowUpAt: leads.nextFollowUpAt,
    })
    .from(leads)
    .where(eq(leads.archived, false));
  const overdue = roster
    .filter((r) => isOverdue(r.nextFollowUpAt, today))
    .sort((a, b) => a.nextFollowUpAt!.localeCompare(b.nextFollowUpAt!));
  const tasks = await allTasks(),
    open = tasks.filter((t) => t.status !== "done");
  const meetings = await allMeetings(),
    until = new Date(now.getTime() + 7 * 86400000).toISOString();
  const weeks = Array.from({ length: 8 }, (_, i) => ({
    start: shiftDay(firstWeek, i * 7),
    counts: Object.fromEntries(CHANNELS.map((c) => [c, 0])) as Record<
      Channel,
      number
    >,
    total: 0,
  }));
  const mix = { ...weeks[0].counts };
  const points = await db
    .select({
      channel: touchpoints.channel,
      occurredAt: touchpoints.occurredAt,
    })
    .from(touchpoints)
    .innerJoin(leads, eq(leads.id, touchpoints.leadId))
    .where(
      and(
        eq(leads.archived, false),
        gte(
          touchpoints.occurredAt,
          new Date(firstWeek + "T00:00:00+03:00").toISOString(),
        ),
        lte(touchpoints.occurredAt, now.toISOString()),
      ),
    );
  const byWeek = new Map(weeks.map((w) => [w.start, w]));
  for (const point of points) {
    const w = byWeek.get(weekStart(dayKey(point.occurredAt)));
    const channel = CHANNELS.includes(point.channel as Channel)
      ? (point.channel as Channel)
      : "other";
    if (w) {
      w.counts[channel]++;
      w.total++;
      mix[channel]++;
    }
  }
  // Drive category when the record comes from the sheet, else the type picked in the panel.
  const categories = Map.groupBy(
    roster.filter((r) => r.kind === "sponsor"),
    (r) => r.sheetTab ?? r.sponsorType,
  );
  const sponsorTypes = [...categories]
    .map(([type, group]) => ({
      label: type
        ? (SPONSOR_TYPE_LABELS[type as SponsorType] ?? type)
        : "Türü belirtilmemiş",
      href: !type
        ? null
        : group[0].sheetTab
          ? "/pipeline/sponsor?tab=" + encodeURIComponent(type)
          : "/leads?sponsorType=" + type,
      total: group.length,
      contacted: group.filter((r) => r.lastContactAt).length,
      won: group.filter((r) => WON_STAGES.includes(r.stage as Stage)).length,
    }))
    .sort((a, b) => b.total - a.total);
  return {
    today,
    book,
    sponsorTypes,
    weeks,
    mix,
    overdueCount: overdue.length,
    overdue: overdue.slice(0, 5),
    dueToday: open
      .filter((t) => t.dueDate && dayKey(t.dueDate) === today)
      .slice(0, 5),
    overdueTasks: open.filter((t) => isOverdue(t.dueDate, today)).length,
    workload: workload(await allMembers(), roster, tasks, today),
    eventDays: config[K.eventDate]
      ? Math.round(
          (Date.parse(config[K.eventDate]) - Date.parse(today)) / 86400000,
        )
      : null,
    sponsors: roster.filter((r) => r.kind === "sponsor" && r.lastContactAt)
      .length,
    sponsorTarget: Number(config[K.sponsorTarget] ?? 0),
    speakers: roster.filter(
      (r) => r.kind === "speaker" && WON_STAGES.includes(r.stage as Stage),
    ).length,
    speakerTarget: Number(config[K.speakerTarget] ?? 0),
    reply: replyRate(roster),
    upcoming: meetings.filter(
      ({ meeting: m }) =>
        m.status === "planned" &&
        m.scheduledAt >= now.toISOString() &&
        m.scheduledAt < until,
    ),
    meetingCount: meetings.filter(
      ({ meeting: m }) =>
        ["planned", "done"].includes(m.status) &&
        dayKey(m.scheduledAt) >= monday &&
        dayKey(m.scheduledAt) < shiftDay(monday, 7),
    ).length,
    funnels: LEAD_KINDS.map((kind) => ({
      kind,
      stages: stagesFor(kind).map((stage) => ({
        stage,
        count: roster.filter((r) => r.kind === kind && r.stage === stage)
          .length,
      })),
    })),
    activity: await db
      .select({ entry: activityLog, name: leads.name })
      .from(activityLog)
      .leftJoin(leads, eq(leads.id, activityLog.leadId))
      .orderBy(desc(activityLog.createdAt), desc(activityLog.id))
      .limit(15),
  };
}
