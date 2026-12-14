import { z } from "zod";
import { revalidatePath } from "next/cache";
import { db, type DB } from "@/lib/db";

export const id = z.coerce.number().int().positive();
export const optionalId = z.union([z.literal("").transform(() => null), id]);
export const requiredText = z
  .string()
  .trim()
  .min(1, "Bu alan zorunludur.")
  .max(300);
export const optionalText = z
  .string()
  .trim()
  .max(10000)
  .transform((value) => value || null);
export async function mutate<T>(
  form: FormData,
  schema: z.ZodType<T>,
  path: string,
  update: (values: T, tx: DB) => void | Promise<void>,
) {
  const parsed = schema.safeParse(Object.fromEntries(form), {
    error: z.locales.tr().localeError,
  });
  if (!parsed.success)
    return parsed.error.issues.map((issue) => issue.message).join(" ");
  try {
    await db.transaction(async (tx) => {
      await update(parsed.data, tx);
    });
  } catch (error) {
    if (error instanceof InputError) return error.message;
    throw error;
  }
  for (const route of new Set([
    path,
    "/",
    "/today",
    "/followups",
    "/tasks",
    "/meetings",
    "/sponsorships",
  ]))
    revalidatePath(route);
  revalidatePath("/leads/[id]", "page");
  return null;
}
export class InputError extends Error {}
