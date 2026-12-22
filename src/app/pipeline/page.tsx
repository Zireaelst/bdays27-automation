import Link from "next/link";
import { Button, EmptyState, inputClass, PageHeader } from "@/components/ui/primitives";
import { param, queryLink, type Params } from "@/components/leads/filter";
import { selectBoard, type BoardCard, type ColumnKey } from "@/components/board/board";
import { tabColor } from "@/components/sheets/style";
import { displayTime } from "@/components/ops/metrics";
import { getBoardDetails, getBoardRows } from "@/lib/queries/board";
import type { SheetKind } from "@/lib/queries/sheets";
import { sheetUrl } from "@/lib/sync/fetch";

const KINDS = [
  { key: "sponsor", label: "Sponsorlar", source: "sponsors" },
  { key: "speaker", label: "Konuşmacılar", source: "speakers" },
  { key: "partner", label: "Topluluklar", source: "partners" },
] as const satisfies { key: SheetKind; label: string; source: string }[];
/** Cards drawn per column; the rest stays reachable through the list. */
const CARD_LIMIT = 100;
const tone: Record<ColumnKey, string> = {
  sent: "bg-yellow-300 text-black",
  waiting: "bg-amber-400 text-black",
  talking: "bg-sky-300 text-black",
  won: "bg-green-400 text-black",
  lost: "bg-red-400 text-black",
};
const chip = (on: boolean) =>
  "inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-sm " +
  (on ? "border-transparent bg-foreground text-background" : "border-current/15");

function stateText({ state, meetingAt }: BoardCard, column: ColumnKey) {
  const { kind, days } = state;
  const ago = days === null ? "" : days < 1 ? "bugün" : days + " gün önce";
  if (kind === "meeting") return "Toplantı: " + displayTime(meetingAt!);
  if (kind === "ours") return "Sıra bizde" + (days ? ` · ${days} gündür` : "");
  if (kind === "late") return `Takip günü geldi · ${ago} yazıldı`;
  if (kind === "closed") return ago && `${ago} ${column === "won" ? "kesinleşti" : "kapandı"}`;
  return ago && `${ago} yazıldı`;
}

export default async function PipelinePage({ searchParams }: { searchParams: Promise<Params> }) {
  const p = await searchParams;
  const kind = KINDS.find((k) => k.key === param(p, "kind")) ?? KINDS[0];
  const { rows, tabOrder } = await getBoardRows(kind.key);
  const q = param(p, "q").trim();
  const board = selectBoard(rows, { tab: param(p, "tab"), q }, tabOrder);
  const details = await getBoardDetails(
    board.columns.flatMap((c) => c.cards.slice(0, CARD_LIMIT).map((r) => r.id)),
  );
  const query = { kind: kind.key, tab: board.tab, q };
  const list = (patch: Record<string, string>) =>
    queryLink("/pipeline/" + kind.key, { tab: board.tab || "hepsi", q }, patch);
  const drive = sheetUrl(kind.source);
  const active = board.columns.reduce((n, c) => n + c.cards.length, 0);

  return (
    <>
      <PageHeader
        title="Pipeline"
        subtitle="Durumlar Drive'daki Durum sütunundan gelir"
        actions={
          drive && (
            <a href={drive} target="_blank" rel="noopener noreferrer" className="rounded-md border border-current/15 px-3 py-1.5 text-sm">
              Drive&apos;da aç
            </a>
          )
        }
      />
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="Liste" className="flex flex-wrap gap-2">
          {KINDS.map((k) => (
            <Link key={k.key} href={"/pipeline?kind=" + k.key} aria-current={k === kind ? "page" : undefined} className={chip(k === kind)}>
              {k.label}
            </Link>
          ))}
        </nav>
        <form className="flex gap-2">
          <input type="hidden" name="kind" value={kind.key} />
          <input type="hidden" name="tab" value={board.tab} />
          <input key={q} name="q" type="search" defaultValue={q} aria-label="Pipeline'da ara" placeholder="Kurum, kişi, not…" className={inputClass + " w-52"} />
          <Button variant="secondary">Ara</Button>
        </form>
      </div>

      {!rows.length ? (
        <EmptyState>Drive&apos;dan henüz kayıt gelmedi. Soldaki Eşitle düğmesine basın.</EmptyState>
      ) : (
        <>
          <section aria-label="Yazılacak" className="mb-4 rounded-lg border border-current/10 p-3">
            <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-sm font-medium">
                Yazılacak <span className="tabular-nums opacity-65">{board.todo.toLocaleString("tr-TR")}</span>
              </h2>
              <Link className="text-sm underline" href={list({ status: "Yazılacak" })}>
                Listeyi aç
              </Link>
            </div>
            <nav aria-label="Kategoriler" className="flex flex-wrap gap-2">
              {board.tabs.map(([tab, n]) => (
                <Link
                  key={tab}
                  href={queryLink("/pipeline", query, { tab: tab === board.tab ? "" : tab })}
                  aria-current={tab === board.tab ? "true" : undefined}
                  className={chip(tab === board.tab)}
                >
                  <span className="size-2 rounded-full" style={{ background: tabColor(tab) }} aria-hidden />
                  {tab} <span className="text-xs tabular-nums opacity-65">{n}</span>
                </Link>
              ))}
            </nav>
          </section>

          {/* Always one row: on a narrow screen it scrolls sideways instead of wrapping. */}
          <div className="overflow-x-auto pb-2" tabIndex={0} role="region" aria-label="Pipeline panosu">
            <div className="grid min-w-[56rem] grid-cols-5 items-start gap-3">
              {board.columns.map((c) => (
                <section key={c.key} aria-label={c.title} className="min-w-0 rounded-lg bg-black/5 p-2 dark:bg-white/5">
                  <h2 className="flex items-center justify-between gap-2 text-sm font-medium">
                    <span className={"rounded px-2 py-0.5 " + tone[c.key]}>{c.title}</span>
                    <span className="tabular-nums opacity-65">{c.cards.length}</span>
                  </h2>
                  {!c.cards.length && <p className="px-1 py-3 text-xs opacity-65">Kayıt yok</p>}
                  <ul className="mt-2 space-y-2">
                    {c.cards.slice(0, CARD_LIMIT).map((card) => {
                      const info = details.get(card.id);
                      const person = info?.people[0];
                      const address = person?.email ?? person?.linkedin ?? person?.telegram ?? person?.x ?? person?.phone;
                      return (
                        <li key={card.id}>
                          <details name="pipeline-card" className="rounded-md border border-current/10 bg-background text-sm open:border-current/40">
                            <summary className="cursor-pointer list-none p-2 [&::-webkit-details-marker]:hidden">
                              <span className="block break-words font-medium">{card.name}</span>
                              <span className="mt-0.5 flex items-center gap-1.5 text-xs opacity-65">
                                <span className="size-2 shrink-0 rounded-full" style={{ background: tabColor(card.tab) }} aria-hidden />
                                {card.tab}
                              </span>
                              <span className={"mt-0.5 block text-xs " + (card.alert ? "text-red-700 dark:text-red-300" : "opacity-65")}>
                                {stateText(card, c.key)}
                              </span>
                            </summary>
                            <div className="space-y-2 border-t border-current/10 p-2 text-xs">
                              {person && (
                                <p className="break-words">
                                  {person.name}
                                  {person.role && <span className="opacity-65"> · {person.role}</span>}
                                  {address && <span className="block break-all">{address}</span>}
                                </p>
                              )}
                              {info?.note && <p className="line-clamp-4 opacity-80" title={info.note}>{info.note}</p>}
                              <p className="flex flex-wrap gap-x-3 gap-y-1">
                                <Link className="underline" href={"/leads/" + card.id}>Kaydı aç</Link>
                                <Link className="underline" href={"/tasks?newLead=" + card.id}>Görev ekle</Link>
                                <Link className="underline" href={"/meetings?newLead=" + card.id}>Toplantı ekle</Link>
                              </p>
                            </div>
                          </details>
                        </li>
                      );
                    })}
                  </ul>
                  {c.cards.length > CARD_LIMIT && (
                    <Link className="mt-2 block px-1 text-xs underline" href={list({ status: c.statuses[0] })}>
                      {c.cards.length - CARD_LIMIT} kayıt daha, listede gör
                    </Link>
                  )}
                </section>
              ))}
            </div>
          </div>
          {!active && (
            <p className="mt-3 text-sm opacity-65">
              Drive&apos;da durumu &quot;Yazıldı&quot; yaptığınız kayıtlar bir sonraki eşitlemede buraya düşer.
            </p>
          )}
        </>
      )}
    </>
  );
}
