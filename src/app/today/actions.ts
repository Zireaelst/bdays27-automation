"use server";
import { requireAuth } from "@/lib/auth/require";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { deliverables, meetings, tasks } from "@/lib/db/schema";
import { logActivity, nowIso } from "@/lib/services/core";

const idSchema = z.object({ id: z.coerce.number().int().positive() });
const parseId = (formData: FormData) =>
  idSchema.parse(Object.fromEntries(formData)).id;

function refresh(leadId: number | null, extra: string) {
  for (const path of [
    "/today",
    "/",
    extra,
    ...(leadId ? [`/leads/${leadId}`] : []),
  ])
    revalidatePath(path);
}

export async function completeTask(formData: FormData) {
  await requireAuth();
  const [task] = await db
    .update(tasks)
    .set({ status: "done", completedAt: nowIso() })
    .where(eq(tasks.id, parseId(formData)))
    .returning();
  if (!task) return;
  await logActivity({
    leadId: task.leadId,
    entityType: "task",
    entityId: task.id,
    action: "updated",
    details: { status: "done" },
  });
  refresh(task.leadId, "/tasks");
}

export async function postponeTask(formData: FormData) {
  await requireAuth();
  const now = new Date();
  const dueDate = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + 1,
    18,
  ).toISOString();
  const [task] = await db
    .update(tasks)
    .set({ dueDate })
    .where(eq(tasks.id, parseId(formData)))
    .returning();
  if (!task) return;
  await logActivity({
    leadId: task.leadId,
    entityType: "task",
    entityId: task.id,
    action: "updated",
    details: { dueDate },
  });
  refresh(task.leadId, "/tasks");
}

export async function completeDeliverable(formData: FormData) {
  await requireAuth();
  const [item] = await db
    .update(deliverables)
    .set({ status: "done" })
    .where(eq(deliverables.id, parseId(formData)))
    .returning();
  if (!item) return;
  await logActivity({
    leadId: item.leadId,
    entityType: "deliverable",
    entityId: item.id,
    action: "updated",
    details: { status: "done" },
  });
  refresh(item.leadId, "/sponsorships");
}

export async function closeMeeting(formData: FormData) {
  await requireAuth();
  const { id, status } = idSchema
    .extend({ status: z.enum(["done", "cancelled", "no_show"]) })
    .parse(Object.fromEntries(formData));
  // Only a planned meeting can be closed, so a stale tab cannot overwrite a recorded result.
  const [meeting] = await db
    .update(meetings)
    .set({ status })
    .where(and(eq(meetings.id, id), eq(meetings.status, "planned")))
    .returning();
  if (!meeting) return;
  await logActivity({
    leadId: meeting.leadId,
    entityType: "meeting",
    entityId: meeting.id,
    action: "updated",
    details: { status },
  });
  refresh(meeting.leadId, "/meetings");
}
