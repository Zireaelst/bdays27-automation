import { CLOSED_STAGES, NOT_CONTACTED_STAGES, WON_STAGES, type Stage } from "./constants";

const DAY = 24 * 60 * 60 * 1000;

export interface FollowUpInput {
  stage: Stage | string;
  archived: boolean;
  lastContactAt: string | null; // last outbound
  lastReplyAt: string | null; // last inbound
  followUpIntervalDays: number | null;
  followUpSnoozedUntil: string | null;
}

/**
 * When should we next follow up with this lead?
 * - closed / archived / never contacted → null
 * - they replied after our last outbound → ball is in our court: due immediately (reply time)
 * - otherwise → lastContactAt + interval, but not before a snooze
 */
export function computeNextFollowUpAt(lead: FollowUpInput, defaultDays: number): string | null {
  if (lead.archived) return null;
  if (CLOSED_STAGES.includes(lead.stage as Stage)) return null;
  // Positive outcome reached: remaining work is tracked via deliverables/tasks, not follow-ups.
  if (WON_STAGES.includes(lead.stage as Stage)) return null;
  if (NOT_CONTACTED_STAGES.includes(lead.stage as Stage) && !lead.lastContactAt) return null;
  if (!lead.lastContactAt && !lead.lastReplyAt) return null;

  const interval = lead.followUpIntervalDays ?? defaultDays;
  let due: number;
  if (lead.lastReplyAt && (!lead.lastContactAt || lead.lastReplyAt > lead.lastContactAt)) {
    due = Date.parse(lead.lastReplyAt);
  } else {
    due = Date.parse(lead.lastContactAt!) + interval * DAY;
  }
  if (lead.followUpSnoozedUntil) due = Math.max(due, Date.parse(lead.followUpSnoozedUntil));
  return new Date(due).toISOString();
}

export type FollowUpUrgency = "overdue" | "today" | "soon" | "later" | "none";

export function followUpUrgency(nextFollowUpAt: string | null, now = new Date()): FollowUpUrgency {
  if (!nextFollowUpAt) return "none";
  const due = new Date(nextFollowUpAt);
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const endOfToday = startOfToday + DAY;
  if (due.getTime() < startOfToday) return "overdue";
  if (due.getTime() < endOfToday) return "today";
  if (due.getTime() < endOfToday + 2 * DAY) return "soon";
  return "later";
}

export function daysSince(iso: string | null, now = new Date()): number | null {
  if (!iso) return null;
  return Math.floor((now.getTime() - Date.parse(iso)) / DAY);
}
