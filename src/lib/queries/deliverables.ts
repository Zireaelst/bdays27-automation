import { asc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  deliverables,
  leads,
  teamMembers,
  tierDeliverableTemplates,
} from "@/lib/db/schema";
import type {
  DeliverableDirection,
  LeadKind,
  SponsorTier,
  WorkStatus,
} from "@/lib/domain/constants";
import type { Row } from "@/components/deliverables/logic";

export async function deliverableRows(): Promise<Row[]> {
  return (
    await db
      .select({ d: deliverables, leadName: leads.name, leadKind: leads.kind })
      .from(deliverables)
      .innerJoin(leads, eq(leads.id, deliverables.leadId))
      .where(eq(leads.archived, false))
  ).map(({ d, leadName, leadKind }) => ({
    id: d.id,
    leadId: d.leadId,
    leadName,
    leadKind: leadKind as LeadKind,
    direction: d.direction as DeliverableDirection,
    title: d.title,
    status: d.status as WorkStatus,
    dueDate: d.dueDate,
    ownerId: d.ownerId,
    notes: d.notes,
  }));
}

export const activeMembers = async () =>
  await db
    .select({ id: teamMembers.id, name: teamMembers.name })
    .from(teamMembers)
    .orderBy(asc(teamMembers.name));
export const leadOptions = async () =>
  await db
    .select({ id: leads.id, name: leads.name, kind: leads.kind })
    .from(leads)
    .where(eq(leads.archived, false))
    .orderBy(asc(leads.name));

export async function tierPresets() {
  const rows = await db
    .select()
    .from(tierDeliverableTemplates)
    .orderBy(
      asc(tierDeliverableTemplates.sortOrder),
      asc(tierDeliverableTemplates.id),
    );
  const by = new Map<string, typeof rows>();
  for (const r of rows) by.set(r.tier, [...(by.get(r.tier) ?? []), r]);
  return by as Map<SponsorTier, typeof rows>;
}
