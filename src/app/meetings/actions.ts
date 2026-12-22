"use server";
import { requireAuth } from "@/lib/auth/require";
import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { z } from "zod";
import { leads, meetings } from "@/lib/db/schema";
import { changeStage, SHEET_OWNED, logActivity } from "@/lib/services/core";
import {
  id,
  InputError,
  mutate,
  optionalText,
  requiredText,
} from "@/components/ops/mutation";

const meetingFields = z.object({
  leadId: id,
  title: requiredText,
  scheduledAt: z.iso
    .datetime({ local: true })
    .refine((value) => !value.endsWith("Z"), "İstanbul yerel saatini girin.")
    .transform((value) => new Date(value + "+03:00").toISOString()),
  durationMin: z.coerce.number().int().min(1).max(1440),
  link: z
    .union([z.httpUrl("Geçerli bir toplantı bağlantısı girin."), z.literal("")])
    .transform((value) => value || null),
  location: optionalText,
  attendees: optionalText,
});
export async function createMeeting(form: FormData) {
  await requireAuth();
  return mutate(form, meetingFields, "/meetings", async (values, tx) => {
    const [lead] = await tx
      .select()
      .from(leads)
      .where(eq(leads.id, values.leadId))
      .limit(1);
    if (!lead || lead.archived) throw new InputError("Aktif bir aday seçin.");
    const [row] = await tx.insert(meetings).values(values).returning();
    await logActivity(
      {
        entityType: "meeting",
        entityId: row.id,
        leadId: row.leadId,
        action: "created",
        details: { title: row.title },
      },
      tx,
    );
  });
}
export async function finishMeeting(form: FormData) {
  await requireAuth();
  const error = await mutate(
    form,
    z.object({
      id,
      status: z.enum(["done", "cancelled", "no_show"]),
      outcome: optionalText.optional(),
      notes: optionalText.optional(),
    }),
    "/meetings",
    async ({ id, status, outcome, notes }, tx) => {
      const [row] = await tx
        .select()
        .from(meetings)
        .where(eq(meetings.id, id))
        .limit(1);
      if (!row || row.status !== "planned")
        throw new InputError("Toplantı artık planlanmış durumda değil.");
      if (status === "done" && !outcome)
        throw new InputError("Toplantı sonucunu girin.");
      await tx
        .update(meetings)
        .set({ status, outcome, notes })
        .where(eq(meetings.id, id));
      await logActivity(
        {
          entityType: "meeting",
          entityId: id,
          leadId: row.leadId,
          action: "status_changed",
          details: { title: row.title, to: status },
        },
        tx,
      );
    },
  );
  if (error) return error;
  redirect("/meetings?tab=past#meeting-" + Number(form.get("id")));
}
export async function advanceLead(form: FormData) {
  await requireAuth();
  return mutate(form, z.object({ id }), "/meetings", async ({ id }, tx) => {
    const [row] = await tx
      .select()
      .from(meetings)
      .where(eq(meetings.id, id))
      .limit(1);
    if (!row || row.status !== "done")
      throw new InputError("Önce toplantıyı tamamlayın.");
    const [lead] = await tx
      .select()
      .from(leads)
      .where(eq(leads.id, row.leadId))
      .limit(1);
    if (
      !lead ||
      lead.archived ||
      !["target", "invited", "first_contact", "awaiting_reply"].includes(
        lead.stage,
      )
    )
      throw new InputError("Adayın aşaması artık uygun değil.");
    if (lead.sheetKey) throw new InputError(SHEET_OWNED);
    await changeStage(lead.id, "meeting", tx);
  });
}
