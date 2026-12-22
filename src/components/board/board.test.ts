import { expect, it } from "vitest";
import { selectBoard, type BoardRow } from "./board";

const now = new Date("2027-01-10T12:00:00.000Z");
const make = (id: number, status: string, more: Partial<BoardRow> = {}): BoardRow => ({
  id, status, name: "K" + id, tab: "Banka", row: id, text: "K" + id,
  lastContactAt: null, lastReplyAt: null, nextFollowUpAt: null, meetingAt: null, ...more,
});
const ids = (v: ReturnType<typeof selectBoard>) =>
  Object.fromEntries(v.columns.map((c) => [c.key, c.cards.map((x) => x.id)]));

it("puts every Drive status in its column and leaves 'Yazılmayacak' out", () => {
  const statuses = ["Yazılacak", "Yazıldı", "Hatırlatıldı", "Beklemede", "Görüşülüyor", "Onaylandı", "Reddetti", "Yazılmayacak", "bilinmeyen"];
  const v = selectBoard(statuses.map((s, i) => make(i + 1, s)), {}, []);
  expect(ids(v)).toEqual({ sent: [2], waiting: [3, 4], talking: [5], won: [6], lost: [7] });
  expect(v.todo).toBe(2);
});
it("lists what needs us first and says why", () => {
  const v = selectBoard(
    [
      make(1, "Yazıldı", { lastContactAt: "2027-01-08T12:00:00.000Z", nextFollowUpAt: "2027-01-13T12:00:00.000Z" }),
      make(2, "Yazıldı", { lastContactAt: "2027-01-01T12:00:00.000Z", nextFollowUpAt: "2027-01-06T12:00:00.000Z" }),
      make(3, "Görüşülüyor", { lastContactAt: "2027-01-01T12:00:00.000Z", lastReplyAt: "2027-01-07T12:00:00.000Z" }),
      make(4, "Görüşülüyor", { lastReplyAt: "2027-01-07T12:00:00.000Z", meetingAt: "2027-01-11T12:00:00.000Z" }),
      make(5, "Onaylandı", { lastReplyAt: "2027-01-07T12:00:00.000Z" }),
    ],
    {}, [], now,
  );
  expect(ids(v)).toMatchObject({ sent: [2, 1], talking: [3, 4] });
  expect(v.columns.flatMap((c) => c.cards.map((x) => [x.id, x.state.kind, x.state.days, x.alert]))).toEqual([
    [2, "late", 9, true], [1, "waiting", 2, false], [3, "ours", 3, true], [4, "meeting", null, false], [5, "closed", 3, false],
  ]);
});
it("filters by category and search, keeping the category counts", () => {
  const rows = [make(1, "Yazılacak"), make(2, "Yazılacak", { tab: "AI" }), make(3, "Yazıldı", { tab: "AI", text: "Ağ" }), make(4, "Yazıldı")];
  const v = selectBoard(rows, { tab: "AI" }, ["AI", "Banka"]);
  expect([v.tabs, v.todo, ids(v).sent]).toEqual([[["AI", 1], ["Banka", 1]], 1, [3]]);
  expect(ids(selectBoard(rows, { q: "ag" }, [])).sent).toEqual([3]);
  expect(selectBoard(rows, { tab: "Yok" }, []).tab).toBe("");
});
