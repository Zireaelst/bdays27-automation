import { z } from "zod";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { findLead } from "@/lib/queries/leads";
import { PRIORITIES } from "@/lib/domain/constants";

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
export function mutate(
  id: number,
  write: (lead: NonNullable<ReturnType<typeof findLead>>) => void,
) {
  const kind = db.transaction(() => {
    const lead = findLead(idSchema.parse(id));
    if (!lead) throw new Error("Kayıt bulunamadı.");
    write(lead);
    return lead.kind;
  });
  invalidate(id, kind);
}
