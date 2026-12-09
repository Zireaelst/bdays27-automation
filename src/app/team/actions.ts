"use server";
import { requireAuth } from "@/lib/auth/require";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/lib/db";
import { teamMembers } from "@/lib/db/schema";
import { logActivity } from "@/lib/services/core";
import { id, InputError, mutate, optionalText, requiredText } from "@/components/ops/mutation";

const memberSchema = z.object({
  id: id.optional(),
  name: requiredText,
  role: optionalText,
  email: z.union([z.email("Geçerli bir e-posta girin."), z.literal("")]).transform((value) => value || null),
  phone: optionalText,
  telegram: optionalText,
  active: z.literal("on").optional().transform(Boolean),
});
export async function saveMember(form: FormData) {
  await requireAuth();
  return mutate(form, memberSchema, "/team", ({ id, ...values }) => {
    const row = id
      ? db.update(teamMembers).set(values).where(eq(teamMembers.id, id)).returning().get()
      : db.insert(teamMembers).values(values).returning().get();
    if (!row) throw new InputError("Üye bulunamadı.");
    logActivity({
      entityType: "team_member",
      entityId: row.id,
      action: id ? "updated" : "created",
      details: { name: values.name },
    });
  });
}
export async function removeMember(form: FormData) {
  await requireAuth();
  return mutate(
    form,
    z.object({ id, confirm: z.literal("on", "Silme işlemini onaylayın.") }),
    "/team",
    ({ id }) => {
      const row = db.delete(teamMembers).where(eq(teamMembers.id, id)).returning().get();
      if (row)
        logActivity({
          entityType: "team_member",
          entityId: id,
          action: "deleted",
          details: { name: row.name },
        });
    },
  );
}
