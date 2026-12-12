"use server";
import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAuth } from "@/lib/auth/require";
import { db } from "@/lib/db";
import { leads } from "@/lib/db/schema";
import { logActivity } from "@/lib/services/core";
import { applyTierTemplates } from "@/lib/services/deliverables";

/** Manual "apply package checklist" for a sponsor lead. Returns how many items were created. */
export async function applyPackageChecklist(leadId: number): Promise<{ error: string | null; created: number }> {
  await requireAuth();
  const parsed = z.coerce.number().int().positive().safeParse(leadId);
  if (!parsed.success) return { error: "Geçersiz kayıt.", created: 0 };
  const lead = db.select().from(leads).where(eq(leads.id, parsed.data)).get();
  if (!lead || lead.kind !== "sponsor") return { error: "Paket checklist'i yalnızca sponsorlar için uygulanır.", created: 0 };
  const created = db.transaction(() => {
    const n = applyTierTemplates(lead.id);
    if (n) logActivity({ leadId: lead.id, entityType: "deliverable", action: "deliverables_generated", details: { count: n, manual: true } });
    return n;
  });
  revalidatePath("/deliverables");
  revalidatePath(`/leads/${lead.id}`);
  return { error: null, created };
}
