import { asc, desc, eq, sql, getTableColumns } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  leads,
  teamMembers,
  contacts,
  touchpoints,
  sponsorships,
  meetings,
  tasks,
  deliverables,
  activityLog,
} from "@/lib/db/schema";
import { followUpUrgency } from "@/lib/domain/followup";

export const listMembers = async () =>
  await db.select().from(teamMembers).orderBy(asc(teamMembers.name));
export const findLead = async (id: number) =>
  (await db.select().from(leads).where(eq(leads.id, id)).limit(1))[0];

export async function getLeadRows(kind?: string) {
  const people = await db
    .select(getTableColumns(contacts))
    .from(contacts)
    .innerJoin(leads, eq(contacts.leadId, leads.id))
    .where(kind ? eq(leads.kind, kind) : undefined)
    .orderBy(desc(contacts.isPrimary), asc(contacts.id));
  const byLead = Map.groupBy(people, (c) => c.leadId);
  return (
    await db
      .select({
        lead: leads,
        owner: teamMembers.name,
        sponsorship: sponsorships,
        channel: sql<
          string | null
        >`(select channel from touchpoints where lead_id = ${leads.id} and direction = 'outbound' order by occurred_at desc, id desc limit 1)`,
      })
      .from(leads)
      .leftJoin(teamMembers, eq(leads.ownerId, teamMembers.id))
      .leftJoin(sponsorships, eq(leads.id, sponsorships.leadId))
      .where(kind ? eq(leads.kind, kind) : undefined)
  ).map((row) => ({
    ...row,
    people: byLead.get(row.lead.id) ?? [],
    urgency: followUpUrgency(row.lead.nextFollowUpAt),
  }));
}
export type LeadRow = Awaited<ReturnType<typeof getLeadRows>>[number];

export async function getLeadDetail(id: number) {
  const lead = await findLead(id);
  if (!lead) return null;
  return {
    lead,
    members: await listMembers(),
    people: await db
      .select()
      .from(contacts)
      .where(eq(contacts.leadId, id))
      .orderBy(desc(contacts.isPrimary), asc(contacts.id)),
    touches: await db
      .select()
      .from(touchpoints)
      .where(eq(touchpoints.leadId, id))
      .orderBy(desc(touchpoints.occurredAt), desc(touchpoints.id)),
    events: await db
      .select()
      .from(activityLog)
      .where(eq(activityLog.leadId, id))
      .orderBy(desc(activityLog.createdAt)),
    sponsorship: (
      await db
        .select()
        .from(sponsorships)
        .where(eq(sponsorships.leadId, id))
        .limit(1)
    )[0],
    items: await db
      .select()
      .from(deliverables)
      .where(eq(deliverables.leadId, id))
      .orderBy(asc(deliverables.dueDate)),
    meetings: await db
      .select()
      .from(meetings)
      .where(eq(meetings.leadId, id))
      .orderBy(desc(meetings.scheduledAt)),
    tasks: await db
      .select()
      .from(tasks)
      .where(eq(tasks.leadId, id))
      .orderBy(asc(tasks.dueDate)),
  };
}
export type Detail = NonNullable<Awaited<ReturnType<typeof getLeadDetail>>>;

export async function getDuplicateCandidates() {
  const rows = await db
    .select({
      leadId: contacts.leadId,
      email: contacts.email,
      phone: contacts.phone,
      whatsapp: contacts.whatsapp,
      telegram: contacts.telegram,
    })
    .from(contacts);
  const people = Map.groupBy(rows, (c) => c.leadId);
  return (
    await db
      .select({ id: leads.id, name: leads.name, archived: leads.archived })
      .from(leads)
  ).map((l) => ({ ...l, contacts: people.get(l.id) ?? [] }));
}
