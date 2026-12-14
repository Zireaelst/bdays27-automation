// Gathers digest input from the database.
import { eq } from "drizzle-orm";
import { parseDue } from "@/components/followups/logic";
import { db as defaultDb, type DB } from "@/lib/db";
import { leads, sponsorships } from "@/lib/db/schema";
import { SETTING_KEYS, WON_STAGES, type Stage } from "@/lib/domain/constants";
import {
  getDueTasks,
  getFollowUpQueue,
  getOverdueDeliverables,
  getUpcomingMeetings,
  groupByAssignee,
  groupFollowUps,
} from "@/lib/queries/followups";
import { getSetting } from "@/lib/services/core";
import type { DigestData } from "./digest";
import { channelName } from "./labels";

/** Whole calendar days between a due value and today (0 = due today). */
export function daysLate(due: string, now: Date): number {
  const d = parseDue(due);
  const start = (x: Date) =>
    new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  return Math.max(0, Math.round((start(now) - start(d)) / 86_400_000));
}

async function kpis(db: DB): Promise<DigestData["kpi"]> {
  const rows = await db.select().from(leads).where(eq(leads.archived, false));
  const currency = (await getSetting(SETTING_KEYS.baseCurrency, db)) ?? "USD";
  let rates: Record<string, number> = {};
  try {
    rates = JSON.parse((await getSetting(SETTING_KEYS.fxRates, db)) ?? "{}");
  } catch {
    // Malformed setting: fall back to 1:1 rather than losing the digest.
  }
  const won = new Set(
    rows.filter((l) => WON_STAGES.includes(l.stage as Stage)).map((l) => l.id),
  );
  const agreedBudget = (await db.select().from(sponsorships))
    .filter((s) => won.has(s.leadId))
    .reduce(
      (sum, s) =>
        sum +
        (s.agreedAmount ?? 0) *
          (s.currency === currency ? 1 : (rates[s.currency] ?? 1)),
      0,
    );
  const num = async (key: string) => Number(await getSetting(key, db)) || 0;
  return {
    sponsorsReached: rows.filter((l) => l.kind === "sponsor" && l.lastContactAt)
      .length,
    sponsorTarget: await num(SETTING_KEYS.sponsorTarget),
    speakersConfirmed: rows.filter((l) => l.kind === "speaker" && won.has(l.id))
      .length,
    speakerTarget: await num(SETTING_KEYS.speakerTarget),
    agreedBudget,
    budgetTarget: await num(SETTING_KEYS.sponsorBudgetTarget),
    currency,
  };
}

export async function collectDigestData(
  now = new Date(),
  db: DB = defaultDb,
): Promise<DigestData> {
  const followUps = groupFollowUps(await getFollowUpQueue(now, db));
  return {
    now,
    appUrl: process.env.APP_URL,
    overdueFollowUps: followUps.overdue.map((f) => ({
      leadId: f.leadId,
      name: f.name,
      daysLate: daysLate(f.dueAt, now),
      channel: channelName(f.suggestedChannel),
      ownerName: f.ownerName,
      theyReplied: f.thread.ball === "ours",
    })),
    followUpsDueToday: followUps.today.length,
    meetingsToday: (await getUpcomingMeetings(now, db))
      .filter((m) => m.day === "today")
      .map((m) => ({
        ...m,
        time: parseDue(m.scheduledAt).toLocaleTimeString("tr-TR", {
          hour: "2-digit",
          minute: "2-digit",
        }),
      })),
    overdueTasks: groupByAssignee(
      (await getDueTasks(now, db)).filter((t) => t.overdue),
    ).map(([assignee, list]) => [
      assignee,
      list.map((t) => ({
        title: t.title,
        leadName: t.leadName,
        daysLate: daysLate(t.dueDate, now),
      })),
    ]),
    dueDeliverables: (
      await getOverdueDeliverables(now, db, { includeToday: true })
    ).map((d) => ({
      leadId: d.leadId,
      leadName: d.leadName,
      title: d.title,
      fromThem: d.direction === "from_them",
      daysLate: daysLate(d.dueDate, now),
    })),
    kpi: await kpis(db),
  };
}
