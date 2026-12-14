"use server";
import { requireAuth } from "@/lib/auth/require";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { teamMembers } from "@/lib/db/schema";
import { logActivity } from "@/lib/services/core";
import {
  id,
  InputError,
  mutate,
  optionalText,
  requiredText,
} from "@/components/ops/mutation";

const memberSchema = z.object({
  id: id.optional(),
  name: requiredText,
  role: optionalText,
  email: z
    .union([z.email("Geçerli bir e-posta girin."), z.literal("")])
    .transform((value) => value || null),
  phone: optionalText,
  telegram: optionalText,
  active: z.literal("on").optional().transform(Boolean),
});
export async function saveMember(form: FormData) {
  await requireAuth();
  return mutate(form, memberSchema, "/team", async ({ id, ...values }, tx) => {
    const [row] = id
      ? await tx
          .update(teamMembers)
          .set(values)
          .where(eq(teamMembers.id, id))
          .returning()
      : await tx.insert(teamMembers).values(values).returning();
    if (!row) throw new InputError("Üye bulunamadı.");
    await logActivity(
      {
        entityType: "team_member",
        entityId: row.id,
        action: id ? "updated" : "created",
        details: { name: values.name },
      },
      tx,
    );
  });
}
export async function removeMember(form: FormData) {
  await requireAuth();
  return mutate(
    form,
    z.object({ id, confirm: z.literal("on", "Silme işlemini onaylayın.") }),
    "/team",
    async ({ id }, tx) => {
      const [row] = await tx
        .delete(teamMembers)
        .where(eq(teamMembers.id, id))
        .returning();
      if (row)
        await logActivity(
          {
            entityType: "team_member",
            entityId: id,
            action: "deleted",
            details: { name: row.name },
          },
          tx,
        );
    },
  );
}
