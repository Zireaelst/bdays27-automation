import { z } from "zod";
import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { db, type DB } from "@/lib/db";
import { leads, type Lead } from "@/lib/db/schema";
import { PRIORITIES, SPONSOR_TYPES } from "@/lib/domain/constants";

export const idSchema = z.coerce.number().int().positive();
export const nullableId = z.preprocess(
  (v) => (v === "" || v == null ? null : v),
  idSchema.nullable(),
);
export const optionalText = z
  .string()
  .trim()
  .max(10000)
  .optional()
  .transform((v) => v || null);
export const requiredText = z.string().trim().min(1).max(500);
export const localTime = z.iso
  .datetime({ local: true })
  .refine((value) => !value.endsWith("Z"))
  .transform((v) => new Date(v + "+03:00").toISOString());
export const contactSchema = z.object({
  contactName: optionalText,
  role: optionalText,
  email: z
    .union([z.email(), z.literal("")])
    .optional()
    .transform((v) => v || null),
  phone: optionalText,
  whatsapp: optionalText,
  telegram: optionalText,
  linkedin: optionalText,
  x: optionalText,
});
export const leadSchema = z.object({
  name: requiredText,
  company: optionalText,
  title: optionalText,
  ownerId: nullableId,
  priority: z.enum(PRIORITIES),
  sponsorType: z
    .union([z.enum(SPONSOR_TYPES), z.literal("")])
    .optional()
    .transform((v) => v || null),
  notes: optionalText,
  tags: z
    .string()
    .max(2000)
    .transform((s) => [
      ...new Set(
        s
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean),
      ),
    ]),
});
export const values = (f: FormData) => Object.fromEntries(f);
export function invalidate(id: number, kind: string) {
  for (const path of [
    "/leads",
    "/leads/" + id,
    "/pipeline",
    "/pipeline/" + kind,
    "/",
    "/followups",
    "/today",
    "/sponsorships",
    "/meetings",
    "/tasks",
    "/team",
  ])
    revalidatePath(path);
}
export async function mutate(
  id: number,
  write: (lead: Lead, tx: DB) => void | Promise<void>,
) {
  const leadId = idSchema.parse(id);
  const kind = await db.transaction(async (tx) => {
    const [lead] = await tx
      .select()
      .from(leads)
      .where(eq(leads.id, leadId))
      .limit(1);
    if (!lead) throw new Error("Kayıt bulunamadı.");
    await write(lead, tx);
    return lead.kind;
  });
  invalidate(id, kind);
}
