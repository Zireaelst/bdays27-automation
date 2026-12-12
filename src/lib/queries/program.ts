import { asc, eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  leads,
  sessions,
  sessionSpeakers,
  speakerLogistics,
} from "@/lib/db/schema";
import {
  confirmedStages,
  type AgendaSession,
  type Speaker,
} from "@/components/program/schedule";

export function agenda(): AgendaSession[] {
  const people = new Map<number, Speaker[]>();
  for (const { sessionId, ...person } of db
    .select({
      sessionId: sessionSpeakers.sessionId,
      role: sessionSpeakers.role,
      id: leads.id,
      name: leads.name,
      stage: leads.stage,
    })
    .from(sessionSpeakers)
    .innerJoin(leads, eq(leads.id, sessionSpeakers.leadId))
    .orderBy(asc(leads.name))
    .all()) {
    const group = people.get(sessionId) ?? [];
    group.push(person);
    people.set(sessionId, group);
  }
  return db
    .select({ session: sessions, sponsor: leads.name })
    .from(sessions)
    .leftJoin(leads, eq(leads.id, sessions.sponsorLeadId))
    .orderBy(asc(sessions.startsAt), asc(sessions.title))
    .all()
    .map(({ session, sponsor }) => ({
      ...session,
      sponsor,
      speakers: people.get(session.id) ?? [],
    }));
}

export function programChoices() {
  return db
    .select({
      id: leads.id,
      name: leads.name,
      kind: leads.kind,
      archived: leads.archived,
    })
    .from(leads)
    .where(inArray(leads.kind, ["speaker", "sponsor"]))
    .orderBy(asc(leads.name))
    .all();
}
export type ProgramChoice = ReturnType<typeof programChoices>[number];

export function logisticsOverview() {
  const program = agenda();
  return db
    .select({
      id: leads.id,
      name: leads.name,
      stage: leads.stage,
      logistics: speakerLogistics,
    })
    .from(leads)
    .leftJoin(speakerLogistics, eq(leads.id, speakerLogistics.leadId))
    .where(eq(leads.kind, "speaker"))
    .orderBy(asc(leads.name))
    .all()
    .filter((p) => p.logistics || confirmedStages.includes(p.stage))
    .map((person) => ({
      ...person,
      sessions: program.filter((s) =>
        s.speakers.some((p) => p.id === person.id),
      ),
    }));
}

export function speakerDetail(id: number) {
  const logistics = db
    .select()
    .from(speakerLogistics)
    .where(eq(speakerLogistics.leadId, id))
    .get();
  const program = db
    .select({ session: sessions, role: sessionSpeakers.role })
    .from(sessionSpeakers)
    .innerJoin(sessions, eq(sessions.id, sessionSpeakers.sessionId))
    .where(eq(sessionSpeakers.leadId, id))
    .orderBy(asc(sessions.startsAt), asc(sessions.title))
    .all();
  return { logistics, program };
}
