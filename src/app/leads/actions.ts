"use server";
import { createHash } from "node:crypto";
import { requireAuth } from "@/lib/auth/require";
import { findDuplicates, type Duplicate } from "@/components/leads/duplicates";
import { getDuplicateCandidates } from "@/lib/queries/leads";
import { z } from "zod";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { leads, contacts } from "@/lib/db/schema";
import { LEAD_KINDS } from "@/lib/domain/constants";
import { logActivity } from "@/lib/services/core";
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
