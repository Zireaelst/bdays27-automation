import { expect, it } from "vitest";
import { ALL, selectSheet, type SheetRow } from "./select";

const make = (id: number, tab: string, name: string, type: string, status = "Yazılacak"): SheetRow => ({
  id, tab, name, status, row: id, archived: false,
  fields: [["Kurum", name], ["Tür", type], ["Durum", status], ["Not", "x"]],
});
const rows = [make(3, "Trade", "C", "Prop"), make(2, "Banka", "B", "Ödeme", "Yazıldı"), make(1, "Banka", "Ağ", "Banka")];
const order = ["Banka", "Trade"];

it("opens on the first Drive tab, in sheet order, with its own columns", () => {
  const v = selectSheet(rows, {}, order);
  expect([v.tab, v.rows.map((r) => r.id), v.columns, v.tabs]).toEqual(["Banka", [1, 2], ["Tür", "Not"], [["Banka", 2], ["Trade", 1]]]);
});
it("filters by status and type", () => {
  expect(selectSheet(rows, { tab: "Banka", status: "Yazıldı" }, order).rows.map((r) => r.id)).toEqual([2]);
  expect(selectSheet(rows, { tab: "Banka", type: "Banka" }, order).rows.map((r) => r.id)).toEqual([1]);
});
it("searches all tabs without a tab, ignoring Turkish letters", () => {
  const v = selectSheet(rows, { q: "ag" }, order);
  expect([v.tab, v.rows.map((r) => r.id)]).toEqual([ALL, [1]]);
});
