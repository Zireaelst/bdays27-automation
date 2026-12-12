// Core write paths shared by every feature. UI/server actions must go through these
// so derived lead fields and the activity log stay consistent.
import { and, desc, eq, lte } from "drizzle-orm";
import { db as defaultDb, type DB } from "@/lib/db";
import { activityLog, leads, settings, touchpoints, type Lead } from "@/lib/db/schema";
import { SETTING_KEYS, stagesFor, type Channel, type Direction, type LeadKind, type Stage } from "@/lib/domain/constants";
import { computeNextFollowUpAt } from "@/lib/domain/followup";
import { applyTierTemplates } from "./deliverables";

export const nowIso = () => new Date().toISOString();

export function getSetting(key: string, db: DB = defaultDb): string | null {
  return db.select().from(settings).where(eq(settings.key, key)).get()?.value ?? null;
}

export function setSetting(key: string, value: string, db: DB = defaultDb) {
  db.insert(settings).values({ key, value }).onConflictDoUpdate({ target: settings.key, set: { value } }).run();
}

export function defaultFollowUpDays(db: DB = defaultDb): number {
  return Number(getSetting(SETTING_KEYS.defaultFollowUpDays, db) ?? 5) || 5;
}

export function logActivity(
  entry: { leadId?: number | null; entityType: string; entityId?: number | null; action: string; details?: Record<string, unknown> },
  db: DB = defaultDb,
) {
  db.insert(activityLog)
    .values({ leadId: entry.leadId ?? null, entityType: entry.entityType, entityId: entry.entityId ?? null, action: entry.action, details: entry.details ?? null })
    .run();
}

/** Recompute lastContactAt / lastReplyAt / nextFollowUpAt from touchpoints. */
export function refreshLeadDerived(leadId: number, db: DB = defaultDb): Lead | undefined {
  const lastOut = db.select().from(touchpoints).where(and(eq(touchpoints.leadId, leadId), eq(touchpoints.direction, "outbound"))).orderBy(desc(touchpoints.occurredAt)).get();
  const lastIn = db.select().from(touchpoints).where(and(eq(touchpoints.leadId, leadId), eq(touchpoints.direction, "inbound"))).orderBy(desc(touchpoints.occurredAt)).get();
  const lead = db.select().from(leads).where(eq(leads.id, leadId)).get();
  if (!lead) return undefined;
  const patch = { lastContactAt: lastOut?.occurredAt ?? null, lastReplyAt: lastIn?.occurredAt ?? null };
  const nextFollowUpAt = computeNextFollowUpAt({ ...lead, ...patch }, defaultFollowUpDays(db));
  db.update(leads).set({ ...patch, nextFollowUpAt, updatedAt: nowIso() }).where(eq(leads.id, leadId)).run();
  return { ...lead, ...patch, nextFollowUpAt };
}

export interface RecordTouchpointInput {
  leadId: number;
  channel: Channel;
  direction: Direction;
  occurredAt?: string;
  contactId?: number | null;
  byMemberId?: number | null;
  subject?: string | null;
  summary?: string | null;
  isFollowUp?: boolean;
  /** Auto-advance stage (target → first_contact/invited → awaiting_reply). Default true. */
  autoAdvance?: boolean;
}

/**
 * Log a contact attempt or a reply.
 * - inbound marks all pending outbound touchpoints of the lead as "replied"
 * - outbound from "target" moves the lead to awaiting_reply
 */
export function recordTouchpoint(input: RecordTouchpointInput, db: DB = defaultDb) {
  const occurredAt = input.occurredAt ?? nowIso();
  const tp = db
    .insert(touchpoints)
    .values({
      leadId: input.leadId,
      contactId: input.contactId ?? null,
      channel: input.channel,
      direction: input.direction,
      occurredAt,
      byMemberId: input.byMemberId ?? null,
      subject: input.subject ?? null,
      summary: input.summary ?? null,
      isFollowUp: input.isFollowUp ?? false,
      replyStatus: input.direction === "inbound" ? "n/a" : "pending",
    })
    .returning()
    .get();

  if (input.direction === "inbound") {
    // Only outbound messages sent before this reply count as answered.
    db.update(touchpoints)
      .set({ replyStatus: "replied" })
      .where(and(eq(touchpoints.leadId, input.leadId), eq(touchpoints.replyStatus, "pending"), eq(touchpoints.direction, "outbound"), lte(touchpoints.occurredAt, occurredAt)))
      .run();
  }
  // Any new contact supersedes a snooze (a reply must surface immediately).
  db.update(leads).set({ followUpSnoozedUntil: null }).where(eq(leads.id, input.leadId)).run();

  const lead = db.select().from(leads).where(eq(leads.id, input.leadId)).get();
  if (lead && input.autoAdvance !== false && input.direction === "outbound" && ["target", "first_contact", "invited"].includes(lead.stage)) {
    changeStage(lead.id, "awaiting_reply", db);
  }
  logActivity({ leadId: input.leadId, entityType: "touchpoint", entityId: tp.id, action: input.direction === "inbound" ? "reply_received" : "contacted", details: { channel: input.channel, isFollowUp: !!input.isFollowUp } }, db);
  refreshLeadDerived(input.leadId, db);
  return tp;
}

export function changeStage(leadId: number, stage: Stage, db: DB = defaultDb) {
  const lead = db.select().from(leads).where(eq(leads.id, leadId)).get();
  if (!lead) throw new Error(`Lead ${leadId} not found`);
  if (!stagesFor(lead.kind as LeadKind).includes(stage)) throw new Error(`Stage ${stage} invalid for ${lead.kind}`);
  if (lead.stage === stage) return lead;
  db.update(leads).set({ stage, updatedAt: nowIso() }).where(eq(leads.id, leadId)).run();
  logActivity({ leadId, entityType: "lead", entityId: leadId, action: "stage_changed", details: { from: lead.stage, to: stage } }, db);
  if (stage === "won" && lead.kind === "sponsor") {
    const created = applyTierTemplates(leadId, db);
    if (created) logActivity({ leadId, entityType: "deliverable", action: "deliverables_generated", details: { count: created } }, db);
  }
  return refreshLeadDerived(leadId, db);
}

export function snoozeFollowUp(leadId: number, untilIso: string, db: DB = defaultDb) {
  db.update(leads).set({ followUpSnoozedUntil: untilIso }).where(eq(leads.id, leadId)).run();
  logActivity({ leadId, entityType: "lead", entityId: leadId, action: "follow_up_snoozed", details: { until: untilIso } }, db);
  return refreshLeadDerived(leadId, db);
}
