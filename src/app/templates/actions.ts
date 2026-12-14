"use server";
import { requireAuth } from "@/lib/auth/require";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { templates } from "@/lib/db/schema";
import {
  LANGUAGES,
  LEAD_KINDS,
  TEMPLATE_CHANNELS,
} from "@/lib/domain/constants";
import { logActivity } from "@/lib/services/core";

const schema = z.object({
  id: z.coerce.number().int().positive().optional(),
  name: z.string().trim().min(1, "Ad gerekli").max(120),
  channel: z.enum(TEMPLATE_CHANNELS),
  language: z.enum(LANGUAGES),
  leadKind: z.union([z.enum(LEAD_KINDS), z.literal("")]),
  purpose: z.enum(["first_contact", "follow_up", "thanks", "other"]),
  subject: z.string().trim().max(300).optional(),
  body: z.string().trim().min(1, "Metin gerekli").max(10000),
});

export type SaveState = { error: string } | null;

function revalidate() {
  revalidatePath("/templates");
  revalidatePath("/followups");
}

export async function saveTemplate(
  _prev: SaveState,
  formData: FormData,
): Promise<SaveState> {
  await requireAuth();
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success)
    return { error: parsed.error.issues[0]?.message ?? "Geçersiz form" };
  const { id, leadKind, subject, ...rest } = parsed.data;
  const values = {
    ...rest,
    leadKind: leadKind || null,
    subject: rest.channel === "email" ? subject || null : null,
  };
  const [row] = id
    ? await db
        .update(templates)
        .set(values)
        .where(eq(templates.id, id))
        .returning()
    : await db.insert(templates).values(values).returning();
  if (!row) return { error: "Şablon bulunamadı (silinmiş olabilir)" };
  await logActivity({
    entityType: "template",
    entityId: row.id,
    action: id ? "updated" : "created",
    details: { name: row.name },
  });
  revalidate();
  redirect(`/templates?edit=${row.id}`);
}

export async function deleteTemplate(formData: FormData) {
  await requireAuth();
  const { id } = z
    .object({ id: z.coerce.number().int().positive() })
    .parse(Object.fromEntries(formData));
  const [row] = await db
    .delete(templates)
    .where(eq(templates.id, id))
    .returning();
  if (row)
    await logActivity({
      entityType: "template",
      entityId: id,
      action: "deleted",
      details: { name: row.name },
    });
  revalidate();
  redirect("/templates");
}
