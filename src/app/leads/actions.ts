"use server";
import { requireAuth } from "@/lib/auth/require";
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

export async function createLead(form: FormData) {
  await requireAuth();
  const input = values(form),
    kind = z.enum(LEAD_KINDS).parse(input.kind);
  const profile = leadSchema.parse(input);
  const { contactName, ...channels } = contactSchema.parse(input);
  const id = db.transaction(() => {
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
  invalidate(id, kind);
  redirect("/leads/" + id);
}
