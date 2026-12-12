import { describe, expect, it } from "vitest";
import { filterRows, groupByLead, isDueSoon, isOverdue, summarize, type Row } from "./logic";

const T = "2027-03-10";
let n = 0;
const row = (o: Partial<Row>): Row => ({ id: ++n, leadId: 1, leadName: "Acme", leadKind: "sponsor", direction: "from_them", title: "Logo", status: "todo", dueDate: null, ownerId: null, notes: null, ...o });

describe("overdue / due soon", () => {
  it("overdue only when open and before today", () => {
    expect(isOverdue({ status: "todo", dueDate: "2027-03-09" }, T)).toBe(true);
    expect(isOverdue({ status: "done", dueDate: "2027-03-09" }, T)).toBe(false);
    expect(isOverdue({ status: "todo", dueDate: T }, T)).toBe(false);
    expect(isOverdue({ status: "todo", dueDate: null }, T)).toBe(false);
    expect(isOverdue({ status: "blocked", dueDate: "2027-03-01T10:00:00.000Z" }, T)).toBe(true);
  });
  it("due soon covers today through +7 days", () => {
    expect(isDueSoon({ status: "todo", dueDate: T }, T)).toBe(true);
    expect(isDueSoon({ status: "todo", dueDate: "2027-03-17" }, T)).toBe(true);
    expect(isDueSoon({ status: "todo", dueDate: "2027-03-18" }, T)).toBe(false);
    expect(isDueSoon({ status: "todo", dueDate: "2027-03-09" }, T)).toBe(false);
  });
});

describe("filterRows", () => {
  const rows = [row({ title: "Vektörel logo", ownerId: 2 }), row({ title: "Fatura", status: "done", leadKind: "speaker", leadName: "Selin" }), row({ title: "Sözleşme", dueDate: "2027-03-01" })];
  it("filters by status, owner, kind, search", () => {
    expect(filterRows(rows, { status: "done" }, T)).toHaveLength(1);
    expect(filterRows(rows, { owner: "2" }, T)).toHaveLength(1);
    expect(filterRows(rows, { owner: "none" }, T)).toHaveLength(2);
    expect(filterRows(rows, { kind: "speaker" }, T)).toHaveLength(1);
    expect(filterRows(rows, { q: "SELİN" }, T)).toHaveLength(1);
    expect(filterRows(rows, { overdue: true }, T).map((r) => r.title)).toEqual(["Sözleşme"]);
  });
});

describe("groupByLead + summarize", () => {
  const rows = [
    row({ leadId: 1, leadName: "B", dueDate: "2027-03-20" }),
    row({ leadId: 2, leadName: "A", dueDate: "2027-03-01" }),
    row({ leadId: 2, leadName: "A", status: "done" }),
    row({ leadId: 1, leadName: "B", direction: "from_us", dueDate: "2027-03-12" }),
  ];
  it("puts overdue groups first and counts", () => {
    const g = groupByLead(rows, T);
    expect(g.map((x) => [x.leadName, x.rows.length, x.done, x.overdue])).toEqual([["A", 2, 1, 1], ["B", 2, 0, 0]]);
  });
  it("summarises per direction", () => {
    expect(summarize(rows, T)).toEqual({ overdue: { from_them: 1, from_us: 0 }, dueWeek: 1, completion: { from_them: 33, from_us: 0 }, total: { from_them: 3, from_us: 1 } });
  });
});
