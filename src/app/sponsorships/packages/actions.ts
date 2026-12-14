"use server";
import { asc, eq, max } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAuth } from "@/lib/auth/require";
import { db } from "@/lib/db";
import { tierDeliverableTemplates as T } from "@/lib/db/schema";
import { DELIVERABLE_DIRECTIONS, SPONSOR_TIERS } from "@/lib/domain/constants";
import { logActivity } from "@/lib/services/core";

const id = z.coerce.number().int().positive();
const days = z.union([
  z.literal("").transform(() => null),
  z.coerce.number().int().min(0).max(3650),
]);
const itemSchema = z.object({
  direction: z.enum(DELIVERABLE_DIRECTIONS),
  title: z.string().trim().min(1, "Başlık zorunludur.").max(300),
  daysBeforeEvent: days,
});
const done = () => revalidatePath("/sponsorships/packages");
const parse = <S extends z.ZodType>(s: S, form: FormData) =>
  s.safeParse(Object.fromEntries(form), { error: z.locales.tr().localeError });
const msg = (e: z.ZodError) => e.issues.map((i) => i.message).join(" ");

export async function addTemplate(
  tier: string,
  form: FormData,
): Promise<string | null> {
  await requireAuth();
  const t = z.enum(SPONSOR_TIERS).safeParse(tier);
  if (!t.success) return "Geçersiz paket.";
  const p = parse(itemSchema, form);
  if (!p.success) return msg(p.error);
  await db.transaction(async (tx) => {
    const [top] = await tx
      .select({ m: max(T.sortOrder) })
      .from(T)
      .where(eq(T.tier, t.data));
    const next = (top?.m ?? -1) + 1;
    const [row] = await tx
      .insert(T)
      .values({ ...p.data, tier: t.data, sortOrder: next })
      .returning();
    await logActivity(
      {
        entityType: "tier_template",
        entityId: row.id,
        action: "created",
        details: { tier: t.data, title: row.title },
      },
      tx,
    );
  });
  done();
  return null;
}

export async function updateTemplate(
  itemId: number,
  form: FormData,
): Promise<string | null> {
  await requireAuth();
  const p = parse(itemSchema, form);
  if (!p.success) return msg(p.error);
  await db.transaction(async (tx) => {
    const [row] = await tx
      .update(T)
      .set(p.data)
      .where(eq(T.id, id.parse(itemId)))
      .returning();
    if (row)
      await logActivity(
        {
          entityType: "tier_template",
          entityId: row.id,
          action: "updated",
          details: { tier: row.tier, title: row.title },
        },
        tx,
      );
  });
  done();
  return null;
}

export async function deleteTemplate(itemId: number) {
  await requireAuth();
  await db.transaction(async (tx) => {
    const [row] = await tx
      .delete(T)
      .where(eq(T.id, id.parse(itemId)))
      .returning();
    if (row)
      await logActivity(
        {
          entityType: "tier_template",
          entityId: row.id,
          action: "deleted",
          details: { tier: row.tier, title: row.title },
        },
        tx,
      );
  });
  done();
}

/** Swap with the neighbour inside the same tier, then renumber so sortOrder stays dense. */
export async function moveTemplate(itemId: number, dir: "up" | "down") {
  await requireAuth();
  await db.transaction(async (tx) => {
    const [row] = await tx
      .select()
      .from(T)
      .where(eq(T.id, id.parse(itemId)))
      .limit(1);
    if (!row) return;
    const list = await tx
      .select()
      .from(T)
      .where(eq(T.tier, row.tier))
      .orderBy(asc(T.sortOrder), asc(T.id));
    const i = list.findIndex((r) => r.id === row.id);
    const j = dir === "up" ? i - 1 : i + 1;
    if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    for (const [n, r] of list.entries())
      await tx.update(T).set({ sortOrder: n }).where(eq(T.id, r.id));
    await logActivity(
      {
        entityType: "tier_template",
        entityId: row.id,
        action: "reordered",
        details: { tier: row.tier, dir },
      },
      tx,
    );
  });
  done();
}
