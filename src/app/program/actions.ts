"use server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { requireAuth } from "@/lib/auth/require";
import { db } from "@/lib/db";
import { sessions, sessionSpeakers } from "@/lib/db/schema";
import {
  SESSION_FORMATS,
  SESSION_ROLES,
  SESSION_STATUSES,
} from "@/lib/domain/constants";
import { logActivity } from "@/lib/services/core";
import { programChoices } from "@/lib/queries/program";
import {
  idSchema,
  localTime,
  nullableId,
  optionalText,
  requiredText,
} from "@/components/leads/mutations";

const fields = z.object({
  id: nullableId,
  title: requiredText,
  format: z.enum(SESSION_FORMATS),
  stage: optionalText,
  startsAt: z.union([z.literal("").transform(() => null), localTime]),
  durationMin: z.coerce.number().int().min(1).max(1440),
  description: optionalText,
  status: z.enum(SESSION_STATUSES),
  sponsorLeadId: nullableId,
  speakers: z
    .array(z.object({ leadId: idSchema, role: z.enum(SESSION_ROLES) }))
    .refine((rows) => new Set(rows.map((r) => r.leadId)).size === rows.length),
});

export async function saveSession(form: FormData) {
  await requireAuth();
  const parsed = fields.safeParse({
    ...Object.fromEntries(form),
    speakers: form
      .getAll("speaker")
      .map((leadId) => ({ leadId, role: form.get("role-" + leadId) })),
  });
  if (!parsed.success)
    return "Oturum alanlarını kontrol edin. Süre 1–1440 dakika olmalıdır.";
  const { id, speakers, ...values } = parsed.data;
  const error = db.transaction(
    () => {
      const existing = id
        ? db.select().from(sessions).where(eq(sessions.id, id)).get()
        : null;
      if (id && !existing) return "Oturum bulunamadı.";
      const previous = id
        ? db
            .select()
            .from(sessionSpeakers)
            .where(eq(sessionSpeakers.sessionId, id))
            .all()
        : [];
      const choices = programChoices();
      if (
        values.sponsorLeadId &&
        !choices.some(
          (p) =>
            p.id === values.sponsorLeadId &&
            p.kind === "sponsor" &&
            (!p.archived || p.id === existing?.sponsorLeadId),
        )
      )
        return "Geçerli bir sponsor seçin.";
      if (
        speakers.some(
          (s) =>
            !choices.some(
              (p) =>
                p.id === s.leadId &&
                p.kind === "speaker" &&
                (!p.archived || previous.some((r) => r.leadId === p.id)),
            ),
        )
      )
        return "Geçerli konuşmacılar seçin.";
      const sessionId =
        id ??
        db.insert(sessions).values(values).returning({ id: sessions.id }).get()
          .id;
      if (id) {
        db.update(sessions).set(values).where(eq(sessions.id, id)).run();
        db.delete(sessionSpeakers)
          .where(eq(sessionSpeakers.sessionId, id))
          .run();
      }
      if (speakers.length)
        db.insert(sessionSpeakers)
          .values(speakers.map((s) => ({ ...s, sessionId })))
          .run();
      logActivity({
        entityType: "session",
        entityId: sessionId,
        action: id ? "updated" : "created",
        details: { title: values.title, speakers },
      });
    },
    { behavior: "immediate" },
  );
  if (error) return error;
  revalidatePath("/program");
  revalidatePath("/logistics");
  revalidatePath("/leads/[id]", "page");
  return null;
}
