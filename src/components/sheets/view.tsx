import Link from "next/link";
import type { ReactNode } from "react";
import { Button, EmptyState, inputClass } from "@/components/ui/primitives";
import { fold } from "@/lib/import/normalize";
import { contactValue } from "@/lib/sync/parse";
import { ALL, field, type SheetRow, type selectSheet } from "./select";
import { statusStyle, tabColor } from "./style";

type Selection = ReturnType<typeof selectSheet>;
type Query = { tab?: string; status?: string; type?: string; q?: string; page?: string };

/** Readable label for a link cell; the full address stays in the tooltip. */
function shortUrl(url: string) {
  try {
    const u = new URL(url);
    const label = decodeURIComponent(u.hostname.replace(/^www\./, "") + u.pathname).replace(/\/$/, "");
    return label.length > 38 ? label.slice(0, 37) + "…" : label;
  } catch {
    return url;
  }
}
export function CellValue({ value }: { value: string }): ReactNode {
  if (!value) return null;
  const link = "text-blue-700 hover:underline dark:text-blue-300";
  if (/^https?:\/\//.test(value))
    return (
      <a href={value} target="_blank" rel="noopener noreferrer" title={value} className={link + " whitespace-nowrap"}>
        {shortUrl(value)}
      </a>
    );
  const found = contactValue(value);
  if (found?.slot === "email" && found.value === value)
    return <a href={"mailto:" + value} className={link}>{value}</a>;
  return value;
}
export function StatusPill({ status }: { status: string }) {
  return (
    <span className={"inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium " + statusStyle(status).pill}>
      {status}
    </span>
  );
}
const widths: Record<string, string> = {
  Not: "min-w-80 max-w-lg",
  "Sponsor Olduğu Etkinlikler": "min-w-72 max-w-sm",
  "İletişim Kişisi": "min-w-44 max-w-60",
};
/** Licence state of exchanges, coloured like the sheet. */
const spkTone = (value: string) =>
  value.startsWith("Listede,")
    ? "text-amber-700 dark:text-amber-300"
    : value.startsWith("Listede")
      ? "text-green-700 dark:text-green-300"
      : value.startsWith("Kuruluş")
        ? "text-sky-700 dark:text-sky-300"
        : "text-red-700 dark:text-red-300";

function Cell({ row, column }: { row: SheetRow; column: string }) {
  if (column === "Kategori")
    return (
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
        <span className="size-2 rounded-full" style={{ background: tabColor(row.tab) }} aria-hidden />
        {row.tab}
      </span>
    );
  const value = field(row, column);
  if (column === "SPK Durumu") return <span className={"whitespace-nowrap " + spkTone(value)}>{value}</span>;
  if (column === "Sponsor Olduğu Etkinlikler" || column === "Not")
    return <span className="line-clamp-2" title={value}>{value}</span>;
  if (column === "İletişim Kişisi")
    return (
      <>
        {value}
        <span className="block text-xs opacity-60">{field(row, "Ünvan")}</span>
      </>
    );
  return <CellValue value={value} />;
}

export function SheetView({
  path,
  query,
  view,
}: {
  path: string;
  query: Query;
  view: Selection;
}) {
  const href = (patch: Query) => {
    const next = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...query, page: undefined, ...patch })) if (v) next.set(k, v);
    const s = next.toString();
    return s ? path + "?" + s : path;
  };
  const total = view.tabs.reduce((n, [, c]) => n + c, 0);
  const chip = (active: boolean) =>
    "inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-sm whitespace-nowrap " +
    (active
      ? "border-foreground bg-foreground text-background"
      : "border-current/15 hover:bg-black/5 dark:hover:bg-white/5");
  return (
    <>
      {view.tabs.length > 1 && (
        <nav aria-label="Kategoriler" className="mb-4 flex flex-wrap gap-2">
          {view.tabs.map(([tab, n]) => (
            <Link
              key={tab}
              href={href({ tab, status: undefined, type: undefined })}
              aria-current={view.tab === tab ? "page" : undefined}
              className={chip(view.tab === tab)}
            >
              <span className="size-2.5 rounded-full" style={{ background: tabColor(tab) }} aria-hidden />
              {tab}
              <span className="text-xs tabular-nums opacity-60">{n}</span>
            </Link>
          ))}
          <Link
            href={href({ tab: ALL, status: undefined, type: undefined })}
            aria-current={view.tab === ALL ? "page" : undefined}
            className={chip(view.tab === ALL)}
          >
            Hepsi <span className="text-xs tabular-nums opacity-60">{total}</span>
          </Link>
        </nav>
      )}
      <div className="mb-3 flex flex-wrap items-end gap-3">
        <form action={path} className="flex flex-wrap items-end gap-2">
          <input type="hidden" name="tab" value={view.tab} />
          {query.status && <input type="hidden" name="status" value={query.status} />}
          <label className="grid w-56 gap-1 text-xs font-medium">
            Ara
            <input name="q" defaultValue={query.q} placeholder="Kurum, kişi, e-posta, not…" className={inputClass} />
          </label>
          {view.typeHeader && view.types.length > 1 && (
            <label className="grid w-48 gap-1 text-xs font-medium">
              {view.typeHeader}
              <select name="type" defaultValue={query.type ?? ""} className={inputClass}>
                <option value="">Tümü</option>
                {view.types.map(([t, n]) => (
                  <option key={t} value={t}>
                    {t} ({n})
                  </option>
                ))}
              </select>
            </label>
          )}
          <Button variant="secondary">Filtrele</Button>
          {(query.q || query.type || query.status) && (
            <Link className="px-2 py-1.5 text-sm underline opacity-75" href={path + "?tab=" + encodeURIComponent(view.tab)}>
              Temizle
            </Link>
          )}
        </form>
        <nav aria-label="Durum" className="ml-auto flex flex-wrap gap-1.5">
          {view.statuses.map(([s, n]) => (
            <Link
              key={s}
              href={href({ status: query.status === s ? undefined : s })}
              aria-current={query.status === s ? "true" : undefined}
              className={
                "rounded-full px-2.5 py-1 text-xs font-medium " +
                statusStyle(s).pill +
                (query.status === s ? " outline-2 outline-offset-2 outline-current" : "")
              }
            >
              {s} {n}
            </Link>
          ))}
        </nav>
      </div>
      {!view.rows.length ? (
        <EmptyState>Eşleşen kayıt bulunamadı.</EmptyState>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-current/10">
          <table className="w-full text-left text-sm">
            <thead className="text-xs text-white" style={{ background: view.tab === ALL ? "#3f3f46" : `color-mix(in srgb, ${tabColor(view.tab)} 62%, black)` }}>
              <tr>
                <th className="p-2.5">{view.rows[0].fields[0]?.[0] ?? "Kurum"}</th>
                <th className="p-2.5">Durum</th>
                {view.columns.map((c) => (
                  <th key={c} className="whitespace-nowrap p-2.5">{c}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {view.rows.map((r) => (
                <tr key={r.id} className={"border-t border-current/10 align-top " + statusStyle(r.status).row}>
                  <th scope="row" className="min-w-44 p-2.5 font-semibold">
                    <Link href={"/leads/" + r.id} className="hover:underline">{r.name}</Link>
                  </th>
                  <td className="p-2.5"><StatusPill status={r.status} /></td>
                  {view.columns.map((c) => (
                    <td key={c} className={"p-2.5 " + (widths[c] ?? "max-w-72 break-words")}>
                      <Cell row={r} column={c} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {view.pages > 1 && (
        <nav aria-label="Sayfalar" className="mt-3 flex items-center justify-between text-sm">
          <span className="opacity-65">
            {view.total} kayıt · sayfa {view.page} / {view.pages}
          </span>
          <span className="flex gap-2">
            {view.page > 1 && (
              <Link className={chip(false)} href={href({ page: String(view.page - 1) })}>Önceki</Link>
            )}
            {view.page < view.pages && (
              <Link className={chip(false)} href={href({ page: String(view.page + 1) })}>Sonraki</Link>
            )}
          </span>
        </nav>
      )}
    </>
  );
}

/** The record's row in Drive, on its own page. */
export function SheetPanel({
  tab,
  fields,
  url,
}: {
  tab: string;
  fields: [string, string][];
  url: string | null;
}) {
  const shown = fields.filter(([h, v]) => v && fold(h) !== "durum");
  return (
    <section className="rounded-xl border border-current/10 p-4">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          <span className="size-2.5 rounded-full" style={{ background: tabColor(tab) }} aria-hidden />
          Drive · {tab}
        </h2>
        {url && (
          <a href={url} target="_blank" rel="noopener noreferrer" className="text-sm underline">
            Drive&apos;da düzenle
          </a>
        )}
      </div>
      <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[max-content_1fr]">
        {shown.map(([h, v]) => (
          <div key={h} className="contents">
            <dt className="opacity-60">{h}</dt>
            <dd className="min-w-0 break-words"><CellValue value={v} /></dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
