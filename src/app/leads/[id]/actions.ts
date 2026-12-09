"use server";
import { requireAuth } from "@/lib/auth/require";
import { and, asc, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/lib/db";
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
  const patch = leadSchema.parse(values(f));
  mutate(id, () => {
    db.update(leads)
      .set({ ...patch, updatedAt: nowIso() })
      .where(eq(leads.id, id))
      .run();
    logActivity({
      leadId: id,
      entityId: id,
      entityType: "lead",
      action: "updated",
    });
  });
}
export async function archiveLead(id: number, archived: boolean) {
  await requireAuth();
  mutate(id, () => {
    db.update(leads)
      .set({ archived: z.boolean().parse(archived) })
      .where(eq(leads.id, id))
      .run();
    refreshLeadDerived(id);
    logActivity({
      leadId: id,
      entityId: id,
      entityType: "lead",
      action: archived ? "archived" : "restored",
    });
  });
}
export async function setStage(id: number, f: FormData) {
  await requireAuth();
  mutate(id, (lead) => {
    const stage = z
      .enum(stagesFor(lead.kind as LeadKind))
      .parse(f.get("stage"));
    changeStage(id, stage);
  });
}
function scopedContact(id: number, person: number) {
  const row = db
    .select()
    .from(contacts)
    .where(and(eq(contacts.id, person), eq(contacts.leadId, id)))
    .get();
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
  mutate(id, () => {
    const current =
      person === null ? null : scopedContact(id, idSchema.parse(person));
    const another = db
      .select()
      .from(contacts)
      .where(eq(contacts.leadId, id))
      .orderBy(desc(contacts.isPrimary), asc(contacts.id))
      .all()
      .find((c) => c.id !== person);
    const isPrimary = f.has("isPrimary") || !another;
    if (isPrimary)
      db.update(contacts)
        .set({ isPrimary: false })
        .where(eq(contacts.leadId, id))
        .run();
    else if (current?.isPrimary && another)
      db.update(contacts)
        .set({ isPrimary: true })
        .where(eq(contacts.id, another.id))
        .run();
    const patch = { name, ...channels, isPrimary };
    const saved = current
      ? db
          .update(contacts)
          .set(patch)
          .where(eq(contacts.id, current.id))
          .returning()
          .get()
      : db
          .insert(contacts)
          .values({ ...patch, leadId: id })
          .returning()
          .get();
    logActivity({
      leadId: id,
      entityId: saved.id,
      entityType: "contact",
      action: current ? "updated" : "created",
      details: { name },
    });
  });
}
export async function deleteContact(id: number, person: number) {
  await requireAuth();
  mutate(id, () => {
    const row = scopedContact(id, idSchema.parse(person));
    db.delete(contacts).where(eq(contacts.id, person)).run();
    if (row.isPrimary) {
      const next = db
        .select()
        .from(contacts)
        .where(eq(contacts.leadId, id))
        .orderBy(asc(contacts.id))
        .get();
      if (next)
        db.update(contacts)
          .set({ isPrimary: true })
          .where(eq(contacts.id, next.id))
          .run();
    }
    logActivity({
      leadId: id,
      entityId: person,
      entityType: "contact",
      action: "deleted",
      details: { name: row.name },
    });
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
  mutate(id, () => {
    if (input.contactId) scopedContact(id, input.contactId);
    recordTouchpoint({
      ...input,
      occurredAt: input.occurredAt || undefined,
      leadId: id,
      isFollowUp: f.has("isFollowUp"),
    });
  });
}
export async function quickReply(id: number) {
  await requireAuth();
  mutate(id, () => {
    const last = db
      .select()
      .from(touchpoints)
      .where(
        and(eq(touchpoints.leadId, id), eq(touchpoints.direction, "outbound")),
      )
      .orderBy(desc(touchpoints.occurredAt), desc(touchpoints.id))
      .get();
    if (last)
      recordTouchpoint({
        leadId: id,
        channel: z.enum(CHANNELS).parse(last.channel),
        contactId: last.contactId,
        direction: "inbound",
      });
  });
}
export async function noReply(id: number, point: number) {
  await requireAuth();
  mutate(id, () => {
    const changed = db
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
      .run();
    if (changed.changes)
      logActivity({
        leadId: id,
        entityType: "touchpoint",
        entityId: point,
        action: "no_reply",
      });
  });
}
export async function snooze(id: number, f: FormData) {
  await requireAuth();
  const days = z.enum(["3", "7", "14"]).parse(f.get("days"));
  mutate(id, () =>
    snoozeFollowUp(
      id,
      new Date(Date.now() + Number(days) * 86400000).toISOString(),
    ),
  );
}
export async function setIntervalDays(id: number, f: FormData) {
  await requireAuth();
  const days =
    z.union([z.literal(""), idSchema.max(3650)]).parse(f.get("days")) || null;
  mutate(id, () => {
    db.update(leads)
      .set({ followUpIntervalDays: days })
      .where(eq(leads.id, id))
      .run();
    refreshLeadDerived(id);
    logActivity({
      leadId: id,
      entityType: "lead",
      entityId: id,
      action: "interval_changed",
      details: { days },
    });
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
  mutate(id, (lead) => {
    if (lead.kind !== "sponsor")
      throw new Error(
        "Sponsorluk yalnızca sponsor kayıtlarında kullanılabilir.",
      );
    const saved = db
      .insert(sponsorships)
      .values({ ...patch, leadId: id })
      .onConflictDoUpdate({
        target: sponsorships.leadId,
        set: { ...patch, updatedAt: nowIso() },
      })
      .returning()
      .get();
    logActivity({
      leadId: id,
      entityType: "sponsorship",
      entityId: saved.id,
      action: "updated",
    });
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
  mutate(id, () => {
    const row = db
      .insert(deliverables)
      .values({ ...data, leadId: id })
      .returning()
      .get();
    logActivity({
      leadId: id,
      entityType: "deliverable",
      entityId: row.id,
      action: "created",
      details: { title: row.title },
    });
  });
}
export async function setDeliverable(id: number, item: number, f: FormData) {
  await requireAuth();
  const status = z.enum(WORK_STATUSES).parse(f.get("status"));
  mutate(id, () => {
    const row = db
      .update(deliverables)
      .set({ status })
      .where(
        and(
          eq(deliverables.id, idSchema.parse(item)),
          eq(deliverables.leadId, id),
        ),
      )
      .returning()
      .get();
    if (row)
      logActivity({
        leadId: id,
        entityType: "deliverable",
        entityId: row.id,
        action: "status_changed",
        details: { title: row.title, status },
      });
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
  mutate(id, () => {
    const row = db
      .insert(meetings)
      .values({ ...data, leadId: id })
      .returning()
      .get();
    logActivity({
      leadId: id,
      entityType: "meeting",
      entityId: row.id,
      action: "created",
      details: { title: row.title },
    });
  });
}
export async function finishMeeting(id: number, item: number, f: FormData) {
  await requireAuth();
  const outcome = requiredText.parse(f.get("outcome"));
  mutate(id, () => {
    const row = db
      .update(meetings)
      .set({ status: "done", outcome })
      .where(
        and(
          eq(meetings.id, idSchema.parse(item)),
          eq(meetings.leadId, id),
          eq(meetings.status, "planned"),
        ),
      )
      .returning()
      .get();
    if (row)
      logActivity({
        leadId: id,
        entityType: "meeting",
        entityId: row.id,
        action: "done",
        details: { title: row.title },
      });
  });
}
export async function addTask(id: number, f: FormData) {
  await requireAuth();
  const data = z
    .object({ title: requiredText, assigneeId: nullableId, dueDate })
    .parse(values(f));
  mutate(id, () => {
    const row = db
      .insert(tasks)
      .values({ ...data, leadId: id })
      .returning()
      .get();
    logActivity({
      leadId: id,
      entityType: "task",
      entityId: row.id,
      action: "created",
      details: { title: row.title },
    });
  });
}
