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

export const listMembers = () =>
  db.select().from(teamMembers).orderBy(asc(teamMembers.name)).all();
export const findLead = (id: number) =>
  db.select().from(leads).where(eq(leads.id, id)).get();

export function getLeadRows(kind?: string) {
  const people = db
    .select(getTableColumns(contacts))
    .from(contacts)
    .innerJoin(leads, eq(contacts.leadId, leads.id))
    .where(kind ? eq(leads.kind, kind) : undefined)
    .orderBy(desc(contacts.isPrimary), asc(contacts.id))
    .all();
  const byLead = Map.groupBy(people, (c) => c.leadId);
  return db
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
    .all()
    .map((row) => ({
      ...row,
      people: byLead.get(row.lead.id) ?? [],
      urgency: followUpUrgency(row.lead.nextFollowUpAt),
    }));
}
export type LeadRow = ReturnType<typeof getLeadRows>[number];

export function getLeadDetail(id: number) {
  const lead = findLead(id);
  if (!lead) return null;
  return {
    lead,
    members: listMembers(),
    people: db
      .select()
      .from(contacts)
      .where(eq(contacts.leadId, id))
      .orderBy(desc(contacts.isPrimary), asc(contacts.id))
      .all(),
    touches: db
      .select()
      .from(touchpoints)
      .where(eq(touchpoints.leadId, id))
      .orderBy(desc(touchpoints.occurredAt), desc(touchpoints.id))
      .all(),
    events: db
      .select()
      .from(activityLog)
      .where(eq(activityLog.leadId, id))
      .orderBy(desc(activityLog.createdAt))
      .all(),
    sponsorship: db
      .select()
      .from(sponsorships)
      .where(eq(sponsorships.leadId, id))
      .get(),
    items: db
      .select()
      .from(deliverables)
      .where(eq(deliverables.leadId, id))
      .orderBy(asc(deliverables.dueDate))
      .all(),
    meetings: db
      .select()
      .from(meetings)
      .where(eq(meetings.leadId, id))
      .orderBy(desc(meetings.scheduledAt))
      .all(),
    tasks: db
      .select()
      .from(tasks)
      .where(eq(tasks.leadId, id))
      .orderBy(asc(tasks.dueDate))
      .all(),
  };
}
export type Detail = NonNullable<ReturnType<typeof getLeadDetail>>;

export function getDuplicateCandidates() {
  const rows=db.select({leadId:contacts.leadId,email:contacts.email,phone:contacts.phone,whatsapp:contacts.whatsapp,telegram:contacts.telegram}).from(contacts).all();
  const people=Map.groupBy(rows,c=>c.leadId);
  return db.select({id:leads.id,name:leads.name,archived:leads.archived}).from(leads).all().map(l=>({...l,contacts:people.get(l.id)??[]}));
}
