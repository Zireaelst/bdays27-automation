"use server";
import { createHash } from "node:crypto";
import { requireAuth } from "@/lib/auth/require";
import { findDuplicates, type Duplicate } from "@/components/leads/duplicates";
import { getDuplicateCandidates } from "@/lib/queries/leads";
import { z } from "zod";
import { redirect } from "next/navigation";
import { eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { leads, contacts, teamMembers } from "@/lib/db/schema";
import { LEAD_KINDS } from "@/lib/domain/constants";
import {
  changeStage,
  logActivity,
  nowIso,
  refreshLeadDerived,
} from "@/lib/services/core";
import {
  addTag,
  bulkMessage,
  bulkSchema,
  removeTag,
  sharedKind,
  type BulkInput,
} from "@/components/leads/bulk";
import {
  leadSchema,
  contactSchema,
  invalidate,
  values,
} from "@/components/leads/mutations";

export type CreateWarning = {
  matches: Duplicate[];
  confirmation: string;
  draft: Record<string, string>;
};
export async function createLead(
  _previous: CreateWarning | null,
  form: FormData,
): Promise<CreateWarning | null> {
  await requireAuth();
  const input = values(form),
    kind = z.enum(LEAD_KINDS).parse(input.kind);
  const profile = leadSchema.parse(input);
  const { contactName, ...channels } = contactSchema.parse(input);
  // Duplicate check reads through the shared connection, so it runs before the transaction opens.
  const identity = { name: profile.name, contacts: [channels] };
  const matches = findDuplicates(identity, await getDuplicateCandidates());
  if (matches.length) {
    const confirmation = createHash("sha256")
      .update(JSON.stringify([identity, matches]))
      .digest("hex");
    if (form.get("confirmation") !== confirmation) {
      const draft = Object.fromEntries(
        Object.entries(input).filter(
          ([k, v]) =>
            !k.startsWith("$") && k !== "confirmation" && typeof v === "string",
        ),
      ) as Record<string, string>;
      return { matches, confirmation, draft };
    }
  }
  const result = await db.transaction(async (tx) => {
    const [lead] = await tx
      .insert(leads)
      .values({ ...profile, kind })
      .returning();
    await logActivity(
      {
        leadId: lead.id,
        entityType: "lead",
        entityId: lead.id,
        action: "created",
      },
      tx,
    );
    if (contactName || Object.values(channels).some(Boolean)) {
      const [person] = await tx
        .insert(contacts)
        .values({
          leadId: lead.id,
          name: contactName || profile.name,
          ...channels,
          isPrimary: true,
        })
        .returning();
      await logActivity(
        {
          leadId: lead.id,
          entityType: "contact",
          entityId: person.id,
          action: "created",
        },
        tx,
      );
    }
    return lead.id;
  });
  invalidate(result, kind);
  redirect("/leads/" + result);
}

export async function bulkUpdate(raw: BulkInput): Promise<string> {
  await requireAuth();
  const input = bulkSchema.parse(raw);
  const { rows, updated } = await db.transaction(async (tx) => {
    const rows = await tx
      .select()
      .from(leads)
      .where(inArray(leads.id, input.ids));
    if (rows.length !== input.ids.length) throw new Error("Kayıt bulunamadı.");
    // Notes and tasks are the panel's; everything these actions change is Drive's.
    if (rows.some((r) => r.sheetKey) && input.action !== "sponsorType")
      throw new Error(
        "Seçimde Drive'dan gelen kayıt var. Bu değişikliği Drive'da yapın.",
      );
    if (input.action === "stage" && !sharedKind(rows))
      throw new Error(
        "Aşama yalnızca aynı türdeki kayıtlarda değiştirilebilir.",
      );
    if (
      input.action === "owner" &&
      input.ownerId !== null &&
      !(
        await tx
          .select()
          .from(teamMembers)
          .where(eq(teamMembers.id, input.ownerId))
          .limit(1)
      )[0]?.active
    )
      throw new Error("Sorumlu bulunamadı.");

    let updated = 0;
    for (const lead of rows) {
      const write = (patch: Partial<typeof leads.$inferInsert>) =>
        tx
          .update(leads)
          .set({ ...patch, updatedAt: nowIso() })
          .where(eq(leads.id, lead.id));
      const log = (action: string, details?: Record<string, unknown>) =>
        logActivity(
          {
            leadId: lead.id,
            entityType: "lead",
            entityId: lead.id,
            action,
            details,
          },
          tx,
        );
      if (input.action === "owner") {
        if (lead.ownerId === input.ownerId) continue;
        await write({ ownerId: input.ownerId });
        await log("updated", { ownerId: input.ownerId });
      } else if (input.action === "sponsorType") {
        if (lead.sponsorType === input.sponsorType) continue;
        await write({ sponsorType: input.sponsorType });
        await log("updated", { sponsorType: input.sponsorType });
      } else if (input.action === "stage") {
        if (lead.stage === input.stage) continue;
        // changeStage validates the stage for the kind and logs the activity.
        await changeStage(lead.id, input.stage, tx);
      } else if (input.action === "archive") {
        if (lead.archived === input.archived) continue;
        await write({ archived: input.archived });
        await refreshLeadDerived(lead.id, tx);
        await log(input.archived ? "archived" : "restored");
      } else {
        const change = input.action === "addTag" ? addTag : removeTag;
        const tags = change(lead.tags, input.tag);
        if (tags === lead.tags) continue;
        await write({ tags });
        await log("updated", { [input.action]: input.tag });
      }
      updated++;
    }
    return { rows, updated };
  });
  for (const lead of rows) invalidate(lead.id, lead.kind);
  return bulkMessage(updated, rows.length);
}
