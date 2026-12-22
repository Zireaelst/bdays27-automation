import { fold } from "@/lib/import/normalize";
import { daysSince } from "@/lib/domain/followup";

/** What the board needs to know about one record. All times are ISO strings. */
export interface BoardRow {
  id: number;
  name: string;
  tab: string;
  row: number;
  status: string;
  /** Joined cell values, for search. */
  text: string;
  lastContactAt: string | null;
  lastReplyAt: string | null;
  nextFollowUpAt: string | null;
  meetingAt: string | null;
}
export interface BoardCard extends BoardRow {
  /** One line on where it stands; `alert` = we have to do something now. */
  state: { kind: "meeting" | "ours" | "late" | "waiting" | "closed"; days: number | null };
  alert: boolean;
}

/** Board columns, left to right, and the Drive statuses each one collects. */
export const COLUMNS = [
  { key: "sent", title: "Yazıldı", statuses: ["Yazıldı"] },
  { key: "waiting", title: "Haber bekleniyor", statuses: ["Hatırlatıldı", "Beklemede"] },
  { key: "talking", title: "Görüşülüyor", statuses: ["Görüşülüyor"] },
  { key: "won", title: "Kesinleşti", statuses: ["Onaylandı"] },
  { key: "lost", title: "İptal", statuses: ["Reddetti"] },
] as const;
export type ColumnKey = (typeof COLUMNS)[number]["key"];

const HIDDEN = "yazilmayacak";
const columnOf = new Map<string, ColumnKey>(
  COLUMNS.flatMap((c) => c.statuses.map((s) => [fold(s), c.key] as const)),
);

function cardFor(row: BoardRow, column: ColumnKey, now: Date): BoardCard {
  const days = (iso: string | null) => daysSince(iso, now);
  const last = [row.lastContactAt, row.lastReplyAt].filter((d) => d !== null).sort().at(-1) ?? null;
  if (column === "won" || column === "lost")
    return { ...row, state: { kind: "closed", days: days(last) }, alert: false };
  if (row.meetingAt) return { ...row, state: { kind: "meeting", days: null }, alert: false };
  if (row.lastReplyAt && (!row.lastContactAt || row.lastReplyAt > row.lastContactAt))
    return { ...row, state: { kind: "ours", days: days(row.lastReplyAt) }, alert: true };
  if (row.nextFollowUpAt && Date.parse(row.nextFollowUpAt) <= now.getTime())
    return { ...row, state: { kind: "late", days: days(row.lastContactAt) }, alert: true };
  return { ...row, state: { kind: "waiting", days: days(row.lastContactAt) }, alert: false };
}

export function selectBoard(
  rows: BoardRow[],
  p: { tab?: string; q?: string },
  tabOrder: string[],
  now = new Date(),
) {
  const rank = (t: string) => (tabOrder.indexOf(t) === -1 ? 999 : tabOrder.indexOf(t));
  const names = [...new Set(rows.map((r) => r.tab))].sort(
    (a, b) => rank(a) - rank(b) || a.localeCompare(b, "tr"),
  );
  const tab = p.tab && names.includes(p.tab) ? p.tab : "";
  const needle = fold(p.q ?? "");
  const found = needle ? rows.filter((r) => fold(r.text).includes(needle)) : rows;

  const todo = new Map(names.map((n) => [n, 0]));
  const cards = new Map<ColumnKey, BoardCard[]>(COLUMNS.map((c) => [c.key, []]));
  for (const r of found) {
    const status = fold(r.status);
    if (status === HIDDEN) continue;
    const column = columnOf.get(status);
    // An unknown status counts as not contacted yet, the same way the sync treats it.
    if (!column) todo.set(r.tab, todo.get(r.tab)! + 1);
    else if (!tab || r.tab === tab) cards.get(column)!.push(cardFor(r, column, now));
  }
  const time = (c: BoardCard) => c.meetingAt ?? c.nextFollowUpAt ?? c.lastContactAt ?? "9";
  return {
    tab,
    tabs: [...todo],
    todo: tab ? todo.get(tab)! : [...todo.values()].reduce((a, b) => a + b, 0),
    columns: COLUMNS.map((c) => ({
      ...c,
      cards: cards
        .get(c.key)!
        .sort(
          (a, b) =>
            Number(b.alert) - Number(a.alert) ||
            time(a).localeCompare(time(b)) ||
            rank(a.tab) - rank(b.tab) ||
            a.row - b.row,
        ),
    })),
  };
}
