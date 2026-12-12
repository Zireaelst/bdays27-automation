// Pure helpers for the deliverables hub (no db / react).
import type { DeliverableDirection, LeadKind, WorkStatus } from "@/lib/domain/constants";

export interface Row {
  id: number;
  leadId: number;
  leadName: string;
  leadKind: LeadKind;
  direction: DeliverableDirection;
  title: string;
  status: WorkStatus;
  dueDate: string | null;
  ownerId: number | null;
  notes: string | null;
}

export interface Filters {
  status?: string;
  owner?: string; // member id, "none" for unassigned
  kind?: string;
  overdue?: boolean;
  week?: boolean;
  q?: string;
}

const day = (iso: string | null) => (iso ? iso.slice(0, 10) : null);
export const todayStr = (now = new Date()) => `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
const addDays = (s: string, n: number) => new Date(Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10) + n)).toISOString().slice(0, 10);

export function isOverdue(r: Pick<Row, "status" | "dueDate">, today: string) {
  const d = day(r.dueDate);
  return r.status !== "done" && d !== null && d < today;
}
/** Open items due today..today+7 (overdue excluded). */
export function isDueSoon(r: Pick<Row, "status" | "dueDate">, today: string) {
  const d = day(r.dueDate);
  return r.status !== "done" && d !== null && d >= today && d <= addDays(today, 7);
}

export function filterRows(rows: Row[], f: Filters, today: string): Row[] {
  const q = f.q?.trim().toLocaleLowerCase("tr");
  return rows.filter(
    (r) =>
      (!f.status || r.status === f.status) &&
      (!f.owner || (f.owner === "none" ? r.ownerId === null : String(r.ownerId) === f.owner)) &&
      (!f.kind || r.leadKind === f.kind) &&
      (!f.overdue || isOverdue(r, today)) &&
      (!f.week || isDueSoon(r, today)) &&
      (!q || r.title.toLocaleLowerCase("tr").includes(q) || r.leadName.toLocaleLowerCase("tr").includes(q)),
  );
}

export interface Group {
  leadId: number;
  leadName: string;
  leadKind: LeadKind;
  rows: Row[];
  done: number;
  overdue: number;
}

/** Group by lead; groups with overdue items first, then by name. Rows sorted by due date (nulls last). */
export function groupByLead(rows: Row[], today: string): Group[] {
  const map = new Map<number, Group>();
  for (const r of rows) {
    const g = map.get(r.leadId) ?? { leadId: r.leadId, leadName: r.leadName, leadKind: r.leadKind, rows: [], done: 0, overdue: 0 };
    g.rows.push(r);
    if (r.status === "done") g.done++;
    if (isOverdue(r, today)) g.overdue++;
    map.set(r.leadId, g);
  }
  const byDue = (a: Row, b: Row) => (day(a.dueDate) ?? "9999").localeCompare(day(b.dueDate) ?? "9999") || a.id - b.id;
  return [...map.values()].map((g) => ({ ...g, rows: g.rows.sort(byDue) })).sort((a, b) => b.overdue - a.overdue || a.leadName.localeCompare(b.leadName, "tr"));
}

export interface Summary {
  overdue: Record<DeliverableDirection, number>;
  dueWeek: number;
  completion: Record<DeliverableDirection, number>; // 0-100, 0 when none
  total: Record<DeliverableDirection, number>;
}

export function summarize(rows: Row[], today: string): Summary {
  const s: Summary = { overdue: { from_them: 0, from_us: 0 }, dueWeek: 0, completion: { from_them: 0, from_us: 0 }, total: { from_them: 0, from_us: 0 } };
  const done = { from_them: 0, from_us: 0 };
  for (const r of rows) {
    s.total[r.direction]++;
    if (r.status === "done") done[r.direction]++;
    if (isOverdue(r, today)) s.overdue[r.direction]++;
    if (isDueSoon(r, today)) s.dueWeek++;
  }
  for (const d of ["from_them", "from_us"] as const) s.completion[d] = s.total[d] ? Math.round((done[d] / s.total[d]) * 100) : 0;
  return s;
}
