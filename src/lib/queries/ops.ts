import { and, asc, eq, ne, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { deliverables, leads, meetings, settings, sponsorships, tasks, teamMembers } from "@/lib/db/schema";
import { SETTING_KEYS as K } from "@/lib/domain/constants";
import { converted } from "@/components/ops/metrics";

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
