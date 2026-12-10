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

export type CreateWarning = { matches:Duplicate[]; confirmation:string; draft:Record<string,string> };
export async function createLead(_previous:CreateWarning|null,form: FormData):Promise<CreateWarning|null> {
  await requireAuth();
  const input = values(form),
    kind = z.enum(LEAD_KINDS).parse(input.kind);
  const profile = leadSchema.parse(input);
  const { contactName, ...channels } = contactSchema.parse(input);
  const result = db.transaction(() => {
    const identity={name:profile.name,contacts:[channels]};
    const matches=findDuplicates(identity,getDuplicateCandidates());
    if(matches.length){
      const confirmation=createHash("sha256").update(JSON.stringify([identity,matches])).digest("hex");
      if(form.get("confirmation")!==confirmation) {
        const draft=Object.fromEntries(Object.entries(input).filter(([k,v])=>!k.startsWith("$") && k!=="confirmation" && typeof v==="string")) as Record<string,string>;
        return {matches,confirmation,draft};
      }
    }
    const lead = db
      .insert(leads)
      .values({ ...profile, kind })
      .returning()
      .get();
    logActivity({
      leadId: lead.id,
      entityType: "lead",
      entityId: lead.id,
      action: "created",
    });
    if (contactName || Object.values(channels).some(Boolean)) {
      const person = db
        .insert(contacts)
        .values({
          leadId: lead.id,
          name: contactName || profile.name,
          ...channels,
          isPrimary: true,
        })
        .returning()
        .get();
      logActivity({
        leadId: lead.id,
        entityType: "contact",
        entityId: person.id,
        action: "created",
      });
    }
    return lead.id;
  });
  if(typeof result!=="number") return result;
  invalidate(result, kind);
  redirect("/leads/" + result);
}

export async function bulkUpdate(raw: BulkInput): Promise<string> {
  await requireAuth();
  const input = bulkSchema.parse(raw);
  const { rows, updated } = db.transaction(() => {
    const rows = db.select().from(leads).where(inArray(leads.id, input.ids)).all();
    if (rows.length !== input.ids.length) throw new Error("Kayıt bulunamadı.");
    if (input.action === "stage" && !sharedKind(rows))
      throw new Error("Aşama yalnızca aynı türdeki kayıtlarda değiştirilebilir.");
    if (
      input.action === "owner" &&
      input.ownerId !== null &&
      !db.select().from(teamMembers).where(eq(teamMembers.id, input.ownerId)).get()?.active
    )
      throw new Error("Sorumlu bulunamadı.");

    let updated = 0;
    for (const lead of rows) {
      const write = (patch: Partial<typeof leads.$inferInsert>) =>
        db.update(leads).set({ ...patch, updatedAt: nowIso() }).where(eq(leads.id, lead.id)).run();
      const log = (action: string, details?: Record<string, unknown>) =>
        logActivity({ leadId: lead.id, entityType: "lead", entityId: lead.id, action, details });
      if (input.action === "owner") {
        if (lead.ownerId === input.ownerId) continue;
        write({ ownerId: input.ownerId });
        log("updated", { ownerId: input.ownerId });
      } else if (input.action === "stage") {
        if (lead.stage === input.stage) continue;
        // changeStage validates the stage for the kind and logs the activity.
        changeStage(lead.id, input.stage);
      } else if (input.action === "archive") {
        if (lead.archived === input.archived) continue;
        write({ archived: input.archived });
        refreshLeadDerived(lead.id);
        log(input.archived ? "archived" : "restored");
      } else {
        const change = input.action === "addTag" ? addTag : removeTag;
        const tags = change(lead.tags, input.tag);
        if (tags === lead.tags) continue;
        write({ tags });
        log("updated", { [input.action]: input.tag });
      }
      updated++;
    }
    return { rows, updated };
  });
  for (const lead of rows) invalidate(lead.id, lead.kind);
  return bulkMessage(updated, rows.length);
}
