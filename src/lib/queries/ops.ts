import { and, asc, count, eq, inArray, lt, ne, or, sql } from "drizzle-orm";
import type { SQLiteColumn } from "drizzle-orm/sqlite-core";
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

export const allMembers = () => db.select().from(teamMembers).orderBy(asc(teamMembers.name)).all();
export const leadChoices = () =>
  db
    .select({ id: leads.id, name: leads.name, archived: leads.archived })
    .from(leads)
    .orderBy(asc(leads.name))
    .all();
export const allTasks = () =>
  db
    .select()
    .from(tasks)
    .orderBy(sql`${tasks.dueDate} is null`, asc(tasks.dueDate), asc(tasks.id))
    .all();
export const allMeetings = () =>
  db
    .select({ meeting: meetings, leadName: leads.name, stage: leads.stage, archived: leads.archived })
    .from(meetings)
    .innerJoin(leads, eq(leads.id, meetings.leadId))
    .orderBy(asc(meetings.scheduledAt))
    .all();
export const allSettings = (): Record<string, string> =>
  Object.fromEntries(
    db
      .select()
      .from(settings)
      .all()
      .map((row) => [row.key, row.value]),
  );

export function sponsorBook(config = allSettings()) {
  const base = config[K.baseCurrency] || "USD";
  let rates: Record<string, number> = {};
  try {
    rates = JSON.parse(config[K.fxRates] || "{}") ?? {};
  } catch {
    /* Missing rates surface alongside totals. */
  }
  const outstanding = db
    .select({ leadId: deliverables.leadId, direction: deliverables.direction, count: sql<number>`count(*)` })
    .from(deliverables)
    .where(ne(deliverables.status, "done"))
    .groupBy(deliverables.leadId, deliverables.direction)
    .all();
  const counts = new Map(outstanding.map((row) => [row.leadId + "/" + row.direction, row.count]));
  const rows = db
    .select({ deal: sponsorships, name: leads.name, stage: leads.stage })
    .from(sponsorships)
    .innerJoin(leads, eq(leads.id, sponsorships.leadId))
    .where(and(eq(leads.kind, "sponsor"), eq(leads.archived, false)))
    .orderBy(asc(leads.name))
    .all()
    .map(({ deal, name, stage }) => ({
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
  const approved = rows.reduce((sum, row) => sum + (row.stage === "won" ? (row.agreed ?? 0) : 0), 0);
  const pipeline = rows.reduce(
    (sum, row) => sum + (["won", "lost"].includes(row.stage) ? 0 : (row.proposed ?? 0)),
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

// SQLite's built-in NOCASE only folds ASCII. Build a bound GLOB pattern so
// Turkish names also match unaccented keyboards, while punctuation stays literal.
function searchPattern(query: string) {
  const alternatives: Record<string, string> = {
    c: "cCçÇ",
    g: "gGğĞ",
    i: "iIıİ",
    o: "oOöÖ",
    s: "sSşŞ",
    u: "uUüÜ",
    "*": "*",
    "?": "?",
    "[": "[",
  };
  const normalized = query
    .toLocaleLowerCase("tr")
    .replaceAll("ı", "i")
    .normalize("NFD")
    .replace(/\p{M}/gu, "");
  const pattern = Array.from(normalized, (char) => {
    if (alternatives[char]) return "[" + alternatives[char] + "]";
    return /[a-z]/.test(char) ? "[" + char + char.toUpperCase() + "]" : char;
  }).join("");
  return "*" + pattern + "*";
}

export function searchWorkspace(query: string, database: DB = db) {
  const text = query.trim();
  if (!text || text.length > 160) return [];
  const pattern = searchPattern(text);
  const match = (column: SQLiteColumn) => sql`${column} glob ${pattern}`;
  const foundLeads = database
    .select({ id: leads.id, title: leads.name, detail: leads.company })
    .from(leads)
    .where(or(match(leads.name), match(leads.company)))
    .orderBy(asc(leads.name), asc(leads.id))
    .limit(6)
    .all();
  const foundContacts = database
    .select({ id: contacts.id, title: contacts.name, detail: leads.name, leadId: contacts.leadId })
    .from(contacts)
    .innerJoin(leads, eq(contacts.leadId, leads.id))
    .where(or(match(contacts.name), match(contacts.email), match(contacts.telegram), match(contacts.phone)))
    .orderBy(asc(contacts.name), asc(contacts.id))
    .limit(6)
    .all();
  const foundTasks = database
    .select({ id: tasks.id, title: tasks.title, detail: leads.name })
    .from(tasks)
    .leftJoin(leads, eq(tasks.leadId, leads.id))
    .where(or(match(tasks.title), match(tasks.description)))
    .orderBy(asc(tasks.title), asc(tasks.id))
    .limit(6)
    .all();
  return [
    ...foundLeads.map((r) => ({ ...r, kind: "Kayıt", href: "/leads/" + r.id })),
    ...foundContacts.map(({ leadId, ...r }) => ({ ...r, kind: "Kişi", href: "/leads/" + leadId })),
    ...foundTasks.map((r) => ({ ...r, kind: "Görev", href: "/tasks#task-" + r.id })),
  ];
}

export function navCounts(now = new Date(), database: DB = db) {
  const midnight = new Date(dayKey(now) + "T00:00:00+03:00").toISOString();
  const followUps = database
    .select({ n: count() })
    .from(leads)
    .where(and(eq(leads.archived, false), lt(leads.nextFollowUpAt, midnight)))
    .get()!.n;
  const openStatuses = WORK_STATUSES.filter((status) => status !== "done");
  const overdueTasks = database
    .select({ n: count() })
    .from(tasks)
    .where(and(inArray(tasks.status, openStatuses), lt(tasks.dueDate, midnight)))
    .get()!.n;
  return { followUps, overdueTasks };
}
