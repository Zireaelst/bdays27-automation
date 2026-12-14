"use server";
import { requireAuth } from "@/lib/auth/require";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { contacts, leads, touchpoints } from "@/lib/db/schema";
import { CHANNELS } from "@/lib/domain/constants";
import {
  logActivity,
  recordTouchpoint,
  snoozeFollowUp,
} from "@/lib/services/core";

const id = z.coerce.number().int().positive();
const optionalText = z
  .string()
  .trim()
  .max(500)
  .optional()
  .transform((v) => v || null);

function refresh(leadId: number) {
  for (const path of ["/followups", "/today", "/", `/leads/${leadId}`])
    revalidatePath(path);
}

async function findLead(leadId: number) {
  const [lead] = await db
    .select()
    .from(leads)
    .where(eq(leads.id, leadId))
    .limit(1);
  if (!lead) throw new Error("Kayıt bulunamadı");
  return lead;
}

const sentSchema = z.object({
  leadId: id,
  channel: z.enum(CHANNELS),
  contactId: id.optional(),
  subject: optionalText,
  summary: optionalText,
});

export async function markSent(formData: FormData) {
  await requireAuth();
  const input = sentSchema.parse(Object.fromEntries(formData));
  const lead = await findLead(input.leadId);
  const [contact] = input.contactId
    ? await db
        .select()
        .from(contacts)
        .where(
          and(eq(contacts.id, input.contactId), eq(contacts.leadId, lead.id)),
        )
        .limit(1)
    : [];
  await recordTouchpoint({
    leadId: lead.id,
    channel: input.channel,
    direction: "outbound",
    isFollowUp: true,
    contactId: contact?.id ?? null,
    byMemberId: lead.ownerId,
    subject: input.subject,
    summary: input.summary ?? "Follow-up gönderildi",
  });
  refresh(lead.id);
}

export async function markReplied(formData: FormData) {
  await requireAuth();
  const input = z
    .object({ leadId: id, channel: z.enum(CHANNELS) })
    .parse(Object.fromEntries(formData));
  await findLead(input.leadId);
  await recordTouchpoint({
    leadId: input.leadId,
    channel: input.channel,
    direction: "inbound",
    summary: "Dönüş geldi",
  });
  refresh(input.leadId);
}

export async function snooze(formData: FormData) {
  await requireAuth();
  const input = z
    .object({ leadId: id, days: z.coerce.number().int().min(1).max(90) })
    .parse(Object.fromEntries(formData));
  await findLead(input.leadId);
  const now = new Date();
  // 09:00 local on the target day, so it shows up in that morning's digest as "today".
  const until = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + input.days,
    9,
  );
  await snoozeFollowUp(input.leadId, until.toISOString());
  refresh(input.leadId);
}

/** "Cevap yok": close out every pending outbound message of the lead. */
export async function markNoReply(formData: FormData) {
  await requireAuth();
  const { leadId } = z
    .object({ leadId: id })
    .parse(Object.fromEntries(formData));
  await findLead(leadId);
  const updated = await db
    .update(touchpoints)
    .set({ replyStatus: "no_reply" })
    .where(
      and(
        eq(touchpoints.leadId, leadId),
        eq(touchpoints.direction, "outbound"),
        eq(touchpoints.replyStatus, "pending"),
      ),
    )
    .returning({ id: touchpoints.id });
  if (updated.length) {
    await logActivity({
      leadId,
      entityType: "touchpoint",
      action: "marked_no_reply",
      details: { touchpointIds: updated.map((t) => t.id) },
    });
  }
  refresh(leadId);
}
