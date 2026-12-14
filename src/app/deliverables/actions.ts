"use server";
import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAuth } from "@/lib/auth/require";
import { db } from "@/lib/db";
import { deliverables, leads, teamMembers } from "@/lib/db/schema";
import { DELIVERABLE_DIRECTIONS, WORK_STATUSES } from "@/lib/domain/constants";
import { logActivity } from "@/lib/services/core";
import { applyTierTemplates } from "@/lib/services/deliverables";

const id = z.coerce.number().int().positive();
const dueDate = z.union([z.literal("").transform(() => null), z.iso.date()]);
const ownerId = z.union([z.literal("").transform(() => null), z.null(), id]);

function refresh(leadId: number) {
  revalidatePath("/deliverables");
  revalidatePath("/");
  revalidatePath("/sponsorships");
  revalidatePath(`/leads/${leadId}`);
}

export type Result = { error: string | null };
const fail = (e: unknown): Result => ({
  error:
    e instanceof z.ZodError
      ? e.issues.map((i) => i.message).join(" ")
      : e instanceof Error
        ? e.message
        : "Hata",
});

const patchSchema = z.object({
  status: z.enum(WORK_STATUSES).optional(),
  dueDate: dueDate.optional(),
  ownerId: ownerId.optional(),
});

export async function updateDeliverable(
  rawId: number,
  rawPatch: {
    status?: string;
    dueDate?: string | null;
    ownerId?: number | string | null;
  },
): Promise<Result> {
  await requireAuth();
  try {
    const itemId = id.parse(rawId);
    const patch = patchSchema.parse({
      ...rawPatch,
      dueDate: rawPatch.dueDate ?? (rawPatch.dueDate === null ? "" : undefined),
    });
    const [before] = await db
      .select()
      .from(deliverables)
      .where(eq(deliverables.id, itemId))
      .limit(1);
    if (!before) return { error: "Kalem bulunamadı." };
    if (
      patch.ownerId != null &&
      !(
        await db
          .select()
          .from(teamMembers)
          .where(eq(teamMembers.id, patch.ownerId))
          .limit(1)
      )[0]
    )
      return { error: "Sorumlu bulunamadı." };
    const set = Object.fromEntries(
      Object.entries(patch).filter(([, v]) => v !== undefined),
    );
    if (!Object.keys(set).length) return { error: null };
    await db.transaction(async (tx) => {
      await tx.update(deliverables).set(set).where(eq(deliverables.id, itemId));
      const action =
        "status" in set
          ? "status_changed"
          : "dueDate" in set
            ? "due_changed"
            : "owner_changed";
      await logActivity(
        {
          leadId: before.leadId,
          entityType: "deliverable",
          entityId: itemId,
          action,
          details: { title: before.title, ...set },
        },
        tx,
      );
    });
    refresh(before.leadId);
    return { error: null };
  } catch (e) {
    return fail(e);
  }
}

const addSchema = z.object({
  leadId: id,
  direction: z.enum(DELIVERABLE_DIRECTIONS),
  title: z.string().trim().min(1, "Başlık zorunludur.").max(300),
  dueDate: dueDate.default(null),
  ownerId: ownerId.default(null),
});

export async function addDeliverableItem(
  form: FormData,
): Promise<string | null> {
  await requireAuth();
  const parsed = addSchema.safeParse(Object.fromEntries(form), {
    error: z.locales.tr().localeError,
  });
  if (!parsed.success)
    return parsed.error.issues.map((i) => i.message).join(" ");
  const d = parsed.data;
  if (
    !(await db.select().from(leads).where(eq(leads.id, d.leadId)).limit(1))[0]
  )
    return "Kayıt bulunamadı.";
  await db.transaction(async (tx) => {
    const [row] = await tx.insert(deliverables).values(d).returning();
    await logActivity(
      {
        leadId: d.leadId,
        entityType: "deliverable",
        entityId: row.id,
        action: "created",
        details: { title: row.title, direction: row.direction },
      },
      tx,
    );
  });
  refresh(d.leadId);
  return null;
}

export async function deleteDeliverable(rawId: number): Promise<Result> {
  await requireAuth();
  try {
    const itemId = id.parse(rawId);
    const [row] = await db
      .select()
      .from(deliverables)
      .where(and(eq(deliverables.id, itemId)))
      .limit(1);
    if (!row) return { error: null };
    await db.transaction(async (tx) => {
      await tx.delete(deliverables).where(eq(deliverables.id, itemId));
      await logActivity(
        {
          leadId: row.leadId,
          entityType: "deliverable",
          entityId: itemId,
          action: "deleted",
          details: { title: row.title },
        },
        tx,
      );
    });
    refresh(row.leadId);
    return { error: null };
  } catch (e) {
    return fail(e);
  }
}

/** Manual "apply package checklist" for a sponsor lead. Returns how many items were created. */
export async function applyPackageChecklist(
  leadId: number,
): Promise<{ error: string | null; created: number }> {
  await requireAuth();
  const parsed = z.coerce.number().int().positive().safeParse(leadId);
  if (!parsed.success) return { error: "Geçersiz kayıt.", created: 0 };
  const [lead] = await db
    .select()
    .from(leads)
    .where(eq(leads.id, parsed.data))
    .limit(1);
  if (!lead || lead.kind !== "sponsor")
    return {
      error: "Paket checklist'i yalnızca sponsorlar için uygulanır.",
      created: 0,
    };
  const created = await db.transaction(async (tx) => {
    const n = await applyTierTemplates(lead.id, tx);
    if (n)
      await logActivity(
        {
          leadId: lead.id,
          entityType: "deliverable",
          action: "deliverables_generated",
          details: { count: n, manual: true },
        },
        tx,
      );
    return n;
  });
  revalidatePath("/deliverables");
  revalidatePath(`/leads/${lead.id}`);
  return { error: null, created };
}
