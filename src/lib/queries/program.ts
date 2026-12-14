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

export async function agenda(): Promise<AgendaSession[]> {
  const people = new Map<number, Speaker[]>();
  for (const { sessionId, ...person } of await db
    .select({
      sessionId: sessionSpeakers.sessionId,
      role: sessionSpeakers.role,
      id: leads.id,
      name: leads.name,
      stage: leads.stage,
    })
    .from(sessionSpeakers)
    .innerJoin(leads, eq(leads.id, sessionSpeakers.leadId))
    .orderBy(asc(leads.name))) {
    const group = people.get(sessionId) ?? [];
    group.push(person);
    people.set(sessionId, group);
  }
  return (
    await db
      .select({ session: sessions, sponsor: leads.name })
      .from(sessions)
      .leftJoin(leads, eq(leads.id, sessions.sponsorLeadId))
      .orderBy(asc(sessions.startsAt), asc(sessions.title))
  ).map(({ session, sponsor }) => ({
    ...session,
    sponsor,
    speakers: people.get(session.id) ?? [],
  }));
}

export async function programChoices() {
  return await db
    .select({
      id: leads.id,
      name: leads.name,
      kind: leads.kind,
      archived: leads.archived,
    })
    .from(leads)
    .where(inArray(leads.kind, ["speaker", "sponsor"]))
    .orderBy(asc(leads.name));
}
export type ProgramChoice = Awaited<ReturnType<typeof programChoices>>[number];

export async function logisticsOverview() {
  const program = await agenda();
  return (
    await db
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
  )
    .filter((p) => p.logistics || confirmedStages.includes(p.stage))
    .map((person) => ({
      ...person,
      sessions: program.filter((s) =>
        s.speakers.some((p) => p.id === person.id),
      ),
    }));
}

export async function speakerDetail(id: number) {
  const [logistics] = await db
    .select()
    .from(speakerLogistics)
    .where(eq(speakerLogistics.leadId, id))
    .limit(1);
  const program = await db
    .select({ session: sessions, role: sessionSpeakers.role })
    .from(sessionSpeakers)
    .innerJoin(sessions, eq(sessions.id, sessionSpeakers.sessionId))
    .where(eq(sessionSpeakers.leadId, id))
    .orderBy(asc(sessions.startsAt), asc(sessions.title));
  return { logistics, program };
}
