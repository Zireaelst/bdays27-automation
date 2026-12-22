"use server";
import { requireAuth } from "@/lib/auth/require";
import { and, asc, desc, eq } from "drizzle-orm";
import { z } from "zod";
import type { DB } from "@/lib/db";
import {
  leads,
  contacts,
  touchpoints,
  sponsorships,
  meetings,
  tasks,
  deliverables,
} from "@/lib/db/schema";
import {
  CHANNELS,
  DIRECTIONS,
  stagesFor,
  type LeadKind,
  SPONSOR_TIERS,
  CURRENCIES,
  PAYMENT_STATUSES,
  CONTRACT_STATUSES,
  DELIVERABLE_DIRECTIONS,
  WORK_STATUSES,
} from "@/lib/domain/constants";
import {
  changeStage,
  recordTouchpoint,
  snoozeFollowUp,
  refreshLeadDerived,
  logActivity,
  nowIso,
  SHEET_OWNED,
} from "@/lib/services/core";
import {
  leadSchema,
  contactSchema,
  values,
  mutate,
  idSchema,
  nullableId,
  optionalText,
  localTime,
  requiredText,
} from "@/components/leads/mutations";

export async function updateLead(id: number, f: FormData) {
  await requireAuth();
  await mutate(id, async (lead, tx) => {
    // Drive owns the rest of a synced record.
    const patch = lead.sheetKey
      ? leadSchema.pick({ priority: true, notes: true }).parse(values(f))
      : leadSchema.parse(values(f));
    await tx
      .update(leads)
      .set({ ...patch, updatedAt: nowIso() })
      .where(eq(leads.id, id));
    await logActivity(
      {
        leadId: id,
        entityId: id,
        entityType: "lead",
        action: "updated",
      },
      tx,
    );
  });
}
export async function archiveLead(id: number, archived: boolean) {
  await requireAuth();
  await mutate(id, async (lead, tx) => {
    if (lead.sheetKey) throw new Error(SHEET_OWNED);
    await tx
      .update(leads)
      .set({ archived: z.boolean().parse(archived) })
      .where(eq(leads.id, id));
    await refreshLeadDerived(id, tx);
    await logActivity(
      {
        leadId: id,
        entityId: id,
        entityType: "lead",
        action: archived ? "archived" : "restored",
      },
      tx,
    );
  });
}
export async function setStage(id: number, f: FormData) {
  await requireAuth();
  await mutate(id, async (lead, tx) => {
    const stage = z
      .enum(stagesFor(lead.kind as LeadKind))
      .parse(f.get("stage"));
    await changeStage(id, stage, tx);
  });
}
async function scopedContact(id: number, person: number, tx: DB) {
  const [row] = await tx
    .select()
    .from(contacts)
    .where(and(eq(contacts.id, person), eq(contacts.leadId, id)))
    .limit(1);
  if (!row) throw new Error("Kişi bu kayda ait değil.");
  return row;
}
export async function saveContact(
  id: number,
  person: number | null,
  f: FormData,
) {
  await requireAuth();
  const { contactName, ...channels } = contactSchema.parse(values(f)),
    name = requiredText.parse(contactName);
  await mutate(id, async (_lead, tx) => {
    const current =
      person === null
        ? null
        : await scopedContact(id, idSchema.parse(person), tx);
    const another = (
      await tx
        .select()
        .from(contacts)
        .where(eq(contacts.leadId, id))
        .orderBy(desc(contacts.isPrimary), asc(contacts.id))
    ).find((c) => c.id !== person);
    const isPrimary = f.has("isPrimary") || !another;
    if (isPrimary)
      await tx
        .update(contacts)
        .set({ isPrimary: false })
        .where(eq(contacts.leadId, id));
    else if (current?.isPrimary && another)
      await tx
        .update(contacts)
        .set({ isPrimary: true })
        .where(eq(contacts.id, another.id));
    const patch = { name, ...channels, isPrimary };
    const [saved] = current
      ? await tx
          .update(contacts)
          .set(patch)
          .where(eq(contacts.id, current.id))
          .returning()
      : await tx
          .insert(contacts)
          .values({ ...patch, leadId: id })
          .returning();
    await logActivity(
      {
        leadId: id,
        entityId: saved.id,
        entityType: "contact",
        action: current ? "updated" : "created",
        details: { name },
      },
      tx,
    );
  });
}
export async function deleteContact(id: number, person: number) {
  await requireAuth();
  await mutate(id, async (_lead, tx) => {
    const row = await scopedContact(id, idSchema.parse(person), tx);
    await tx.delete(contacts).where(eq(contacts.id, person));
    if (row.isPrimary) {
      const [next] = await tx
        .select()
        .from(contacts)
        .where(eq(contacts.leadId, id))
        .orderBy(asc(contacts.id))
        .limit(1);
      if (next)
        await tx
          .update(contacts)
          .set({ isPrimary: true })
          .where(eq(contacts.id, next.id));
    }
    await logActivity(
      {
        leadId: id,
        entityId: person,
        entityType: "contact",
        action: "deleted",
        details: { name: row.name },
      },
      tx,
    );
  });
}
export async function addTouch(id: number, f: FormData) {
  await requireAuth();
  const input = z
    .object({
      channel: z.enum(CHANNELS),
      direction: z.enum(DIRECTIONS),
      contactId: nullableId,
      occurredAt: z.union([z.literal(""), localTime]),
      subject: optionalText,
      summary: optionalText,
    })
    .parse(values(f));
  await mutate(id, async (_lead, tx) => {
    if (input.contactId) await scopedContact(id, input.contactId, tx);
    await recordTouchpoint(
      {
        ...input,
        occurredAt: input.occurredAt || undefined,
        leadId: id,
        isFollowUp: f.has("isFollowUp"),
      },
      tx,
    );
  });
}
export async function quickReply(id: number) {
  await requireAuth();
  await mutate(id, async (_lead, tx) => {
    const [last] = await tx
      .select()
      .from(touchpoints)
      .where(
        and(eq(touchpoints.leadId, id), eq(touchpoints.direction, "outbound")),
      )
      .orderBy(desc(touchpoints.occurredAt), desc(touchpoints.id))
      .limit(1);
    if (last)
      await recordTouchpoint(
        {
          leadId: id,
          channel: z.enum(CHANNELS).parse(last.channel),
          contactId: last.contactId,
          direction: "inbound",
        },
        tx,
      );
  });
}
export async function noReply(id: number, point: number) {
  await requireAuth();
  await mutate(id, async (_lead, tx) => {
    const changed = await tx
      .update(touchpoints)
      .set({ replyStatus: "no_reply" })
      .where(
        and(
          eq(touchpoints.id, idSchema.parse(point)),
          eq(touchpoints.leadId, id),
          eq(touchpoints.direction, "outbound"),
          eq(touchpoints.replyStatus, "pending"),
        ),
      )
      .returning({ id: touchpoints.id });
    if (changed.length)
      await logActivity(
        {
          leadId: id,
          entityType: "touchpoint",
          entityId: point,
          action: "no_reply",
        },
        tx,
      );
  });
}
export async function snooze(id: number, f: FormData) {
  await requireAuth();
  const days = z.enum(["3", "7", "14"]).parse(f.get("days"));
  await mutate(id, async (_lead, tx) => {
    await snoozeFollowUp(
      id,
      new Date(Date.now() + Number(days) * 86400000).toISOString(),
      tx,
    );
  });
}
export async function setIntervalDays(id: number, f: FormData) {
  await requireAuth();
  const days =
    z.union([z.literal(""), idSchema.max(3650)]).parse(f.get("days")) || null;
  await mutate(id, async (_lead, tx) => {
    await tx
      .update(leads)
      .set({ followUpIntervalDays: days })
      .where(eq(leads.id, id));
    await refreshLeadDerived(id, tx);
    await logActivity(
      {
        leadId: id,
        entityType: "lead",
        entityId: id,
        action: "interval_changed",
        details: { days },
      },
      tx,
    );
  });
}

const money = z.preprocess(
  (v) => (v === "" ? null : v),
  z.coerce.number().finite().nonnegative().nullable(),
);
const dueDate = z
  .union([z.iso.date(), z.literal("")])
  .transform((v) => v || null);

export async function saveSponsorship(id: number, f: FormData) {
  await requireAuth();
  const patch = z
    .object({
      tier: z
        .union([z.enum(SPONSOR_TIERS), z.literal("")])
        .transform((v) => v || null),
      currency: z.enum(CURRENCIES),
      proposedAmount: money,
      agreedAmount: money,
      paidAmount: money,
      paymentStatus: z.enum(PAYMENT_STATUSES),
      contractStatus: z.enum(CONTRACT_STATUSES),
      expectations: optionalText,
    })
    .parse(values(f));
  await mutate(id, async (lead, tx) => {
    if (lead.kind !== "sponsor")
      throw new Error(
        "Sponsorluk yalnızca sponsor kayıtlarında kullanılabilir.",
      );
    const [saved] = await tx
      .insert(sponsorships)
      .values({ ...patch, leadId: id })
      .onConflictDoUpdate({
        target: sponsorships.leadId,
        set: { ...patch, updatedAt: nowIso() },
      })
      .returning();
    await logActivity(
      {
        leadId: id,
        entityType: "sponsorship",
        entityId: saved.id,
        action: "updated",
      },
      tx,
    );
  });
}
export async function addDeliverable(id: number, f: FormData) {
  await requireAuth();
  const data = z
    .object({
      direction: z.enum(DELIVERABLE_DIRECTIONS),
      title: requiredText,
      dueDate,
      ownerId: nullableId,
    })
    .parse(values(f));
  await mutate(id, async (_lead, tx) => {
    const [row] = await tx
      .insert(deliverables)
      .values({ ...data, leadId: id })
      .returning();
    await logActivity(
      {
        leadId: id,
        entityType: "deliverable",
        entityId: row.id,
        action: "created",
        details: { title: row.title },
      },
      tx,
    );
  });
}
export async function setDeliverable(id: number, item: number, f: FormData) {
  await requireAuth();
  const status = z.enum(WORK_STATUSES).parse(f.get("status"));
  await mutate(id, async (_lead, tx) => {
    const [row] = await tx
      .update(deliverables)
      .set({ status })
      .where(
        and(
          eq(deliverables.id, idSchema.parse(item)),
          eq(deliverables.leadId, id),
        ),
      )
      .returning();
    if (row)
      await logActivity(
        {
          leadId: id,
          entityType: "deliverable",
          entityId: row.id,
          action: "status_changed",
          details: { title: row.title, status },
        },
        tx,
      );
  });
}
export async function addMeeting(id: number, f: FormData) {
  await requireAuth();
  const data = z
    .object({
      title: requiredText,
      scheduledAt: localTime,
      attendees: optionalText,
      link: z.union([z.httpUrl(), z.literal("")]).transform((v) => v || null),
    })
    .parse(values(f));
  await mutate(id, async (_lead, tx) => {
    const [row] = await tx
      .insert(meetings)
      .values({ ...data, leadId: id })
      .returning();
    await logActivity(
      {
        leadId: id,
        entityType: "meeting",
        entityId: row.id,
        action: "created",
        details: { title: row.title },
      },
      tx,
    );
  });
}
export async function finishMeeting(id: number, item: number, f: FormData) {
  await requireAuth();
  const outcome = requiredText.parse(f.get("outcome"));
  await mutate(id, async (_lead, tx) => {
    const [row] = await tx
      .update(meetings)
      .set({ status: "done", outcome })
      .where(
        and(
          eq(meetings.id, idSchema.parse(item)),
          eq(meetings.leadId, id),
          eq(meetings.status, "planned"),
        ),
      )
      .returning();
    if (row)
      await logActivity(
        {
          leadId: id,
          entityType: "meeting",
          entityId: row.id,
          action: "done",
          details: { title: row.title },
        },
        tx,
      );
  });
}
export async function addTask(id: number, f: FormData) {
  await requireAuth();
  const data = z
    .object({ title: requiredText, assigneeId: nullableId, dueDate })
    .parse(values(f));
  await mutate(id, async (_lead, tx) => {
    const [row] = await tx
      .insert(tasks)
      .values({ ...data, leadId: id })
      .returning();
    await logActivity(
      {
        leadId: id,
        entityType: "task",
        entityId: row.id,
        action: "created",
        details: { title: row.title },
      },
      tx,
    );
  });
}
