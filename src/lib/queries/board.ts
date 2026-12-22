import { and, asc, desc, eq, gte, inArray, isNotNull } from "drizzle-orm";
import { db } from "@/lib/db";
import { contacts, leads, meetings } from "@/lib/db/schema";
import type { BoardRow } from "@/components/board/board";
import type { SheetKind } from "@/lib/queries/sheets";
import { syncState } from "@/lib/sync";

export async function getBoardRows(kind: SheetKind) {
  const own = and(eq(leads.kind, kind), eq(leads.archived, false), isNotNull(leads.sheetKey));
  const rows = await db
    .select({
      id: leads.id,
      name: leads.name,
      tab: leads.sheetTab,
      row: leads.sheetRow,
      status: leads.sheetStatus,
      fields: leads.sheetFields,
      lastContactAt: leads.lastContactAt,
      lastReplyAt: leads.lastReplyAt,
      nextFollowUpAt: leads.nextFollowUpAt,
    })
    .from(leads)
    .where(own);
  const planned = await db
    .select({ leadId: meetings.leadId, at: meetings.scheduledAt })
    .from(meetings)
    .where(and(eq(meetings.status, "planned"), gte(meetings.scheduledAt, new Date().toISOString())))
    .orderBy(desc(meetings.scheduledAt));
  // Latest first, so the soonest one wins.
  const nextMeeting = new Map(planned.map((m) => [m.leadId, m.at]));
  return {
    rows: rows.map(({ fields, ...r }): BoardRow => ({
      ...r,
      tab: r.tab ?? "",
      row: r.row ?? 0,
      status: r.status ?? "",
      text: (fields ?? []).map(([, v]) => v).join(" "),
      meetingAt: nextMeeting.get(r.id) ?? null,
    })),
    tabOrder: (await syncState())?.tabs ?? [],
  };
}

/** Person and last note of the cards on screen. */
export async function getBoardDetails(ids: number[]) {
  if (!ids.length) return new Map<number, { people: (typeof contacts.$inferSelect)[]; note: string }>();
  const people = await db
    .select()
    .from(contacts)
    .where(inArray(contacts.leadId, ids))
    .orderBy(desc(contacts.isPrimary), asc(contacts.id));
  const notes = await db
    .select({ id: leads.id, fields: leads.sheetFields })
    .from(leads)
    .where(inArray(leads.id, ids));
  const byLead = Map.groupBy(people, (c) => c.leadId);
  return new Map(
    notes.map((n) => [
      n.id,
      { people: byLead.get(n.id) ?? [], note: n.fields?.find(([h]) => h === "Not")?.[1] ?? "" },
    ]),
  );
}
