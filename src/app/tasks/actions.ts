"use server";
import { requireAuth } from "@/lib/auth/require";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { leads, tasks, teamMembers } from "@/lib/db/schema";
import { PRIORITIES, WORK_STATUSES } from "@/lib/domain/constants";
import { logActivity, nowIso } from "@/lib/services/core";
import {
  id,
  InputError,
  mutate,
  optionalId,
  optionalText,
  requiredText,
} from "@/components/ops/mutation";

const fields = z.object({
  id: id.optional(),
  title: requiredText,
  description: optionalText,
  assigneeId: optionalId,
  leadId: optionalId,
  priority: z.enum(PRIORITIES),
  dueDate: z
    .union([z.literal(""), z.iso.date()])
    .transform((value) => value || null),
});
export async function saveTask(form: FormData) {
  await requireAuth();
  return mutate(form, fields, "/tasks", async ({ id, ...values }, tx) => {
    const [previous] = id
      ? await tx.select().from(tasks).where(eq(tasks.id, id)).limit(1)
      : [];
    if (id && !previous) throw new InputError("Görev bulunamadı.");
    if (
      values.assigneeId &&
      previous?.assigneeId !== values.assigneeId &&
      !(
        await tx
          .select()
          .from(teamMembers)
          .where(eq(teamMembers.id, values.assigneeId))
          .limit(1)
      )[0]?.active
    )
      throw new InputError("Aktif bir ekip üyesi seçin.");
    if (values.leadId && previous?.leadId !== values.leadId) {
      const [lead] = await tx
        .select()
        .from(leads)
        .where(eq(leads.id, values.leadId))
        .limit(1);
      if (!lead || lead.archived) throw new InputError("Aktif bir aday seçin.");
    }
    const [task] = id
      ? await tx.update(tasks).set(values).where(eq(tasks.id, id)).returning()
      : await tx.insert(tasks).values(values).returning();
    await logActivity(
      {
        entityType: "task",
        entityId: task.id,
        leadId: task.leadId,
        action: id ? "updated" : "created",
        details: { title: task.title },
      },
      tx,
    );
  });
}
export async function setTaskStatus(form: FormData) {
  await requireAuth();
  return mutate(
    form,
    z.object({ id, status: z.enum(WORK_STATUSES) }),
    "/tasks",
    async ({ id, status }, tx) => {
      const [task] = await tx
        .select()
        .from(tasks)
        .where(eq(tasks.id, id))
        .limit(1);
      if (!task) throw new InputError("Görev bulunamadı.");
      if (task.status === status) return;
      await tx
        .update(tasks)
        .set({ status, completedAt: status === "done" ? nowIso() : null })
        .where(eq(tasks.id, id));
      await logActivity(
        {
          entityType: "task",
          entityId: id,
          leadId: task.leadId,
          action: "status_changed",
          details: { title: task.title, from: task.status, to: status },
        },
        tx,
      );
    },
  );
}
