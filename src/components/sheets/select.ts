import { CATEGORY_HEADERS } from "@/lib/sync/parse";
import { fold } from "@/lib/import/normalize";

export interface SheetRow {
  id: number;
  name: string;
  tab: string;
  row: number;
  status: string;
  fields: [header: string, value: string][];
  archived: boolean;
}
export const PAGE_SIZE = 100;
export const ALL = "hepsi";
const STATUS_ORDER = [
  "Yazılacak", "Beklemede", "Yazıldı", "Hatırlatıldı", "Görüşülüyor", "Onaylandı", "Reddetti", "Yazılmayacak",
];

export const field = (row: SheetRow, header: string) =>
  row.fields.find(([h]) => h === header)?.[1] ?? "";

const count = (values: string[]) => {
  const map = new Map<string, number>();
  for (const v of values) if (v) map.set(v, (map.get(v) ?? 0) + 1);
  return map;
};

/** Everything the category page shows, from the raw rows and the URL. */
export function selectSheet(
  rows: SheetRow[],
  p: { tab?: string; status?: string; type?: string; q?: string; page?: string },
  tabOrder: string[],
) {
  const byTab = count(rows.map((r) => r.tab));
  const rank = (t: string) => (tabOrder.indexOf(t) === -1 ? 999 : tabOrder.indexOf(t));
  const tabs = [...byTab].sort((a, b) => rank(a[0]) - rank(b[0]) || a[0].localeCompare(b[0], "tr"));
  const tab = p.tab === ALL || (p.tab && byTab.has(p.tab)) ? p.tab : p.q ? ALL : tabs[0]?.[0];
  const needle = fold(p.q ?? "");
  const inTab = rows
    .filter((r) => tab === ALL || r.tab === tab)
    .filter((r) => !needle || fold(r.fields.map(([, v]) => v).join(" ")).includes(needle))
    .sort((a, b) => rank(a.tab) - rank(b.tab) || a.tab.localeCompare(b.tab, "tr") || a.row - b.row);

  const headers = [...new Set(inTab.flatMap((r) => r.fields.map(([h]) => h)))];
  // A column nobody filled yet only takes space. The job title is shown under the person.
  const filled = new Set(
    rows.filter((r) => r.tab === tab).flatMap((r) => r.fields.filter(([, v]) => v).map(([h]) => h)),
  );
  const typeHeader = tab === ALL ? undefined : CATEGORY_HEADERS.find((h) => headers.includes(h));
  const type = (r: SheetRow) => (typeHeader ? field(r, typeHeader) : "");
  const ofType = inTab.filter((r) => !typeHeader || !p.type || type(r) === p.type);
  const statusRank = (s: string) => (STATUS_ORDER.indexOf(s) + 1 || 99);
  const list = ofType.filter((r) => !p.status || r.status === p.status);
  const pages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
  const page = Math.min(pages, Math.max(1, Math.trunc(Number(p.page)) || 1));
  return {
    tab: tab ?? ALL,
    tabs,
    typeHeader,
    types: [...count(inTab.map(type))].sort((a, b) => b[1] - a[1]),
    statuses: [...count(ofType.map((r) => r.status))].sort((a, b) => statusRank(a[0]) - statusRank(b[0])),
    // Across tabs only the shared columns fit; inside a tab show exactly what Drive shows.
    columns:
      tab === ALL
        ? ["Kategori", "İletişim Kişisi", "İletişim", "İletişime Geçen", "Not"]
        : headers.slice(1).filter((h) => h !== "Durum" && h !== "Ünvan" && filled.has(h)),
    total: list.length,
    page,
    pages,
    rows: list.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
  };
}
