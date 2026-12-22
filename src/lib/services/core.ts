// Core write paths shared by every feature. UI/server actions must go through these
// so derived lead fields and the activity log stay consistent.
import { and, desc, eq, lte } from "drizzle-orm";
import { db as defaultDb, type DB } from "@/lib/db";
import {
  activityLog,
  leads,
  settings,
  touchpoints,
  type Lead,
} from "@/lib/db/schema";
import {
  SETTING_KEYS,
  stagesFor,
  type Channel,
  type Direction,
  type LeadKind,
  type Stage,
} from "@/lib/domain/constants";
import { computeNextFollowUpAt } from "@/lib/domain/followup";
import { applyTierTemplates } from "./deliverables";

export const nowIso = () => new Date().toISOString();

export async function getSetting(
  key: string,
  db: DB = defaultDb,
): Promise<string | null> {
  const [row] = await db
    .select()
    .from(settings)
    .where(eq(settings.key, key))
    .limit(1);
  return row?.value ?? null;
}

export async function setSetting(
  key: string,
  value: string,
  db: DB = defaultDb,
) {
  await db
    .insert(settings)
    .values({ key, value })
    .onConflictDoUpdate({ target: settings.key, set: { value } });
}

export async function defaultFollowUpDays(db: DB = defaultDb): Promise<number> {
  return (
    Number((await getSetting(SETTING_KEYS.defaultFollowUpDays, db)) ?? 5) || 5
  );
}

export async function logActivity(
  entry: {
    leadId?: number | null;
    entityType: string;
    entityId?: number | null;
    action: string;
    details?: Record<string, unknown>;
  },
  db: DB = defaultDb,
) {
  await db
    .insert(activityLog)
    .values({
      leadId: entry.leadId ?? null,
      entityType: entry.entityType,
      entityId: entry.entityId ?? null,
      action: entry.action,
      details: entry.details ?? null,
    });
}

/** Recompute lastContactAt / lastReplyAt / nextFollowUpAt from touchpoints. */
export async function refreshLeadDerived(
  leadId: number,
  db: DB = defaultDb,
): Promise<Lead | undefined> {
  const latest = async (direction: Direction) =>
    (
      await db
        .select()
        .from(touchpoints)
        .where(
          and(
            eq(touchpoints.leadId, leadId),
            eq(touchpoints.direction, direction),
          ),
        )
        .orderBy(desc(touchpoints.occurredAt))
        .limit(1)
    )[0];
  const lastOut = await latest("outbound");
  const lastIn = await latest("inbound");
  const [lead] = await db
    .select()
    .from(leads)
    .where(eq(leads.id, leadId))
    .limit(1);
  if (!lead) return undefined;
  const patch = {
    lastContactAt: lastOut?.occurredAt ?? null,
    lastReplyAt: lastIn?.occurredAt ?? null,
  };
  const nextFollowUpAt = computeNextFollowUpAt(
    { ...lead, ...patch },
    await defaultFollowUpDays(db),
  );
  await db
    .update(leads)
    .set({ ...patch, nextFollowUpAt, updatedAt: nowIso() })
    .where(eq(leads.id, leadId));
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
export async function recordTouchpoint(
  input: RecordTouchpointInput,
  db: DB = defaultDb,
) {
  const occurredAt = input.occurredAt ?? nowIso();
  const [tp] = await db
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
    .returning();

  if (input.direction === "inbound") {
    // Only outbound messages sent before this reply count as answered.
    await db
      .update(touchpoints)
      .set({ replyStatus: "replied" })
      .where(
        and(
          eq(touchpoints.leadId, input.leadId),
          eq(touchpoints.replyStatus, "pending"),
          eq(touchpoints.direction, "outbound"),
          lte(touchpoints.occurredAt, occurredAt),
        ),
      );
  }
  // Any new contact supersedes a snooze (a reply must surface immediately).
  await db
    .update(leads)
    .set({ followUpSnoozedUntil: null })
    .where(eq(leads.id, input.leadId));

  const [lead] = await db
    .select()
    .from(leads)
    .where(eq(leads.id, input.leadId))
    .limit(1);
  if (
    lead &&
    !lead.sheetKey && // the stage of a Drive record only changes in Drive
    input.autoAdvance !== false &&
    input.direction === "outbound" &&
    ["target", "first_contact", "invited"].includes(lead.stage)
  ) {
    await changeStage(lead.id, "awaiting_reply", db);
  }
  await logActivity(
    {
      leadId: input.leadId,
      entityType: "touchpoint",
      entityId: tp.id,
      action: input.direction === "inbound" ? "reply_received" : "contacted",
      details: { channel: input.channel, isFollowUp: !!input.isFollowUp },
    },
    db,
  );
  await refreshLeadDerived(input.leadId, db);
  return tp;
}

export const SHEET_OWNED =
  "Bu kayıt Drive'dan geliyor. Durumu Drive'daki tabloda değiştirin.";

export async function changeStage(
  leadId: number,
  stage: Stage,
  db: DB = defaultDb,
  { fromSheet = false } = {},
) {
  const [lead] = await db
    .select()
    .from(leads)
    .where(eq(leads.id, leadId))
    .limit(1);
  if (!lead) throw new Error(`Lead ${leadId} not found`);
  if (!stagesFor(lead.kind as LeadKind).includes(stage))
    throw new Error(`Stage ${stage} invalid for ${lead.kind}`);
  if (lead.stage === stage) return lead;
  if (lead.sheetKey && !fromSheet) throw new Error(SHEET_OWNED);
  await db
    .update(leads)
    .set({ stage, updatedAt: nowIso() })
    .where(eq(leads.id, leadId));
  await logActivity(
    {
      leadId,
      entityType: "lead",
      entityId: leadId,
      action: "stage_changed",
      details: { from: lead.stage, to: stage },
    },
    db,
  );
  if (stage === "won" && lead.kind === "sponsor") {
    const created = await applyTierTemplates(leadId, db);
    if (created)
      await logActivity(
        {
          leadId,
          entityType: "deliverable",
          action: "deliverables_generated",
          details: { count: created },
        },
        db,
      );
  }
  return refreshLeadDerived(leadId, db);
}

export async function snoozeFollowUp(
  leadId: number,
  untilIso: string,
  db: DB = defaultDb,
) {
  await db
    .update(leads)
    .set({ followUpSnoozedUntil: untilIso })
    .where(eq(leads.id, leadId));
  await logActivity(
    {
      leadId,
      entityType: "lead",
      entityId: leadId,
      action: "follow_up_snoozed",
      details: { until: untilIso },
    },
    db,
  );
  return refreshLeadDerived(leadId, db);
}
