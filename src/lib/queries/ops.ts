import { and, asc, count, eq, inArray, lt, ne, or, sql } from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";
import { db, type DB } from "@/lib/db";
import {
  contacts,
  deliverables,
  leads,
  meetings,
  settings,
  sponsorships,
  tasks,
  teamMembers,
} from "@/lib/db/schema";
import { SETTING_KEYS as K, WORK_STATUSES } from "@/lib/domain/constants";
import { converted, dayKey } from "@/components/ops/metrics";

export const allMembers = async () =>
  await db.select().from(teamMembers).orderBy(asc(teamMembers.name));
export const leadChoices = async () =>
  await db
    .select({ id: leads.id, name: leads.name, archived: leads.archived })
    .from(leads)
    .orderBy(asc(leads.name));
export const allTasks = async () =>
  await db
    .select()
    .from(tasks)
    .orderBy(sql`${tasks.dueDate} is null`, asc(tasks.dueDate), asc(tasks.id));
export const allMeetings = async () =>
  await db
    .select({
      meeting: meetings,
      leadName: leads.name,
      stage: leads.stage,
      archived: leads.archived,
    })
    .from(meetings)
    .innerJoin(leads, eq(leads.id, meetings.leadId))
    .orderBy(asc(meetings.scheduledAt));
export const allSettings = async (): Promise<Record<string, string>> =>
  Object.fromEntries(
    (await db.select().from(settings)).map((row) => [row.key, row.value]),
  );

export async function sponsorBook(settings?: Record<string, string>) {
  const config = settings ?? (await allSettings());
  const base = config[K.baseCurrency] || "USD";
  let rates: Record<string, number> = {};
  try {
    rates = JSON.parse(config[K.fxRates] || "{}") ?? {};
  } catch {
    /* Missing rates surface alongside totals. */
  }
  const outstanding = await db
    .select({
      leadId: deliverables.leadId,
      direction: deliverables.direction,
      count: count(),
    })
    .from(deliverables)
    .where(ne(deliverables.status, "done"))
    .groupBy(deliverables.leadId, deliverables.direction);
  const counts = new Map(
    outstanding.map((row) => [row.leadId + "/" + row.direction, row.count]),
  );
  const rows = (
    await db
      .select({ deal: sponsorships, name: leads.name, stage: leads.stage })
      .from(sponsorships)
      .innerJoin(leads, eq(leads.id, sponsorships.leadId))
      .where(and(eq(leads.kind, "sponsor"), eq(leads.archived, false)))
      .orderBy(asc(leads.name))
  ).map(({ deal, name, stage }) => ({
    ...deal,
    name,
    stage,
    ours: counts.get(deal.leadId + "/from_us") ?? 0,
    theirs: counts.get(deal.leadId + "/from_them") ?? 0,
    proposed: converted(deal.proposedAmount, deal.currency, base, rates),
    agreed: converted(deal.agreedAmount, deal.currency, base, rates),
    paid: converted(deal.paidAmount, deal.currency, base, rates),
    missingRate: converted(1, deal.currency, base, rates) === null,
  }));
  const approved = rows.reduce(
    (sum, row) => sum + (row.stage === "won" ? (row.agreed ?? 0) : 0),
    0,
  );
  const pipeline = rows.reduce(
    (sum, row) =>
      sum + (["won", "lost"].includes(row.stage) ? 0 : (row.proposed ?? 0)),
    0,
  );
  return {
    rows,
    base,
    approved,
    pipeline,
    target: Number(config[K.sponsorBudgetTarget] ?? 0),
    missing: rows.some((row) => row.missingRate),
  };
}

// Fold Turkish letters on both sides and escape PostgreSQL pattern metacharacters.
function searchPattern(query: string) {
  const normalized = query
    .toLocaleLowerCase("tr")
    .replaceAll("ı", "i")
    .normalize("NFD")
    .replace(/\p{M}/gu, "");
  return "%" + normalized.replace(/[\\%_]/g, "\\$&") + "%";
}

export async function searchWorkspace(query: string, database: DB = db) {
  const text = query.trim();
  if (!text || text.length > 160) return [];
  const pattern = searchPattern(text);
  const match = (column: PgColumn) =>
    sql`translate(${column}, 'çÇğĞıİIöÖşŞüÜ', 'ccggiiioossuu') ilike ${pattern}`;
  const foundLeads = await database
    .select({ id: leads.id, title: leads.name, detail: leads.company })
    .from(leads)
    .where(or(match(leads.name), match(leads.company)))
    .orderBy(asc(leads.name), asc(leads.id))
    .limit(6);
  const foundContacts = await database
    .select({
      id: contacts.id,
      title: contacts.name,
      detail: leads.name,
      leadId: contacts.leadId,
    })
    .from(contacts)
    .innerJoin(leads, eq(contacts.leadId, leads.id))
    .where(
      or(
        match(contacts.name),
        match(contacts.email),
        match(contacts.telegram),
        match(contacts.phone),
      ),
    )
    .orderBy(asc(contacts.name), asc(contacts.id))
    .limit(6);
  const foundTasks = await database
    .select({ id: tasks.id, title: tasks.title, detail: leads.name })
    .from(tasks)
    .leftJoin(leads, eq(tasks.leadId, leads.id))
    .where(or(match(tasks.title), match(tasks.description)))
    .orderBy(asc(tasks.title), asc(tasks.id))
    .limit(6);
  return [
    ...foundLeads.map((r) => ({ ...r, kind: "Kayıt", href: "/leads/" + r.id })),
    ...foundContacts.map(({ leadId, ...r }) => ({
      ...r,
      kind: "Kişi",
      href: "/leads/" + leadId,
    })),
    ...foundTasks.map((r) => ({
      ...r,
      kind: "Görev",
      href: "/tasks#task-" + r.id,
    })),
  ];
}

export async function navCounts(now = new Date(), database: DB = db) {
  const midnight = new Date(dayKey(now) + "T00:00:00+03:00").toISOString();
  const followUps = (
    await database
      .select({ n: count() })
      .from(leads)
      .where(and(eq(leads.archived, false), lt(leads.nextFollowUpAt, midnight)))
      .limit(1)
  )[0]!.n;
  const openStatuses = WORK_STATUSES.filter((status) => status !== "done");
  const overdueTasks = (
    await database
      .select({ n: count() })
      .from(tasks)
      .where(
        and(inArray(tasks.status, openStatuses), lt(tasks.dueDate, midnight)),
      )
      .limit(1)
  )[0]!.n;
  return { followUps, overdueTasks };
}
