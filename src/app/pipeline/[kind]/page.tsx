import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import {
  PageHeader,
  Badge,
  Button,
  inputClass,
} from "@/components/ui/primitives";
import { Select } from "@/components/leads/fields";
import { LeadTable } from "@/components/leads/table";
import { DragBoard } from "@/components/leads/drag-board";
import {
  selectRows,
  urgencyLabels,
  queryLink,
  param,
  type Params,
} from "@/components/leads/filter";
import { proposalTotal } from "@/components/leads/pipeline";
import { contactLinks, channelMarks } from "@/components/leads/channels";
import {
  LEAD_KINDS,
  LEAD_KIND_LABELS,
  STAGE_LABELS,
  CHANNEL_LABELS,
  stagesFor,
  SETTING_KEYS,
  PRIORITY_LABELS,
  SPONSOR_TYPE_LABELS,
  type LeadKind,
  type SponsorType,
} from "@/lib/domain/constants";
import { daysSince } from "@/lib/domain/followup";
import { getSetting } from "@/lib/services/core";
import { getLeadRows, listMembers } from "@/lib/queries/leads";
import { getSheetRows, type SheetKind } from "@/lib/queries/sheets";
import { selectSheet } from "@/components/sheets/select";
import { SheetView } from "@/components/sheets/view";
import { sheetUrl } from "@/lib/sync/fetch";

/** A board with ~1000 cards per column is unusable and slow; the table view shows everything. */
const CARD_LIMIT = 100;
const SHEET_TITLES: Record<LeadKind, string> = {
  sponsor: "Sponsorlar",
  speaker: "Konuşmacılar",
  partner: "Topluluk partnerleri",
  media: "Medya",
};
const SHEET_SOURCE = {
  sponsor: "sponsors",
  speaker: "speakers",
  partner: "partners",
} as const;
const dots = {
  overdue: "bg-red-500",
  today: "bg-amber-500",
  soon: "bg-blue-500",
  later: "bg-emerald-500",
  none: "bg-zinc-400",
};
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ kind: string }>;
  searchParams: Promise<Params>;
}) {
  const { kind: raw } = await params,
    p = await searchParams;
  if (!LEAD_KINDS.includes(raw as LeadKind)) notFound();
  const kind = raw as LeadKind,
    path = "/pipeline/" + kind,
    table = p.view === "table";
  const kindNav = (
    <nav aria-label="Pipeline türü" className="mb-4 flex flex-wrap gap-2">
      {LEAD_KINDS.map((k) => (
        <Link
          key={k}
          href={"/pipeline/" + k}
          aria-current={k === kind ? "page" : undefined}
          className={
            "rounded-md px-3 py-1.5 text-sm " +
            (k === kind
              ? "bg-foreground text-background"
              : "border border-current/10")
          }
        >
          {LEAD_KIND_LABELS[k]}
        </Link>
      ))}
    </nav>
  );
  // Kinds that live in Drive are shown the way the sheet is organised: tab by tab.
  const sheet = await getSheetRows(kind);
  if (sheet.rows.length) {
    const query = {
      tab: param(p, "tab"),
      status: param(p, "status"),
      type: param(p, "type"),
      q: param(p, "q"),
      page: param(p, "page"),
    };
    const view = selectSheet(sheet.rows, query, sheet.tabOrder);
    const source = SHEET_SOURCE[kind as SheetKind];
    const url = source && sheetUrl(source);
    return (
      <>
        <PageHeader
          title={SHEET_TITLES[kind]}
          subtitle={sheet.rows.length + " kayıt · Drive'daki tabloyla aynı"}
          actions={
            url && (
              <a
                href={url}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-md border border-current/15 px-3 py-1.5 text-sm"
              >
                Drive&apos;da aç
              </a>
            )
          }
        />
        {kindNav}
        {sheet.manual > 0 && (
          <p className="mb-3 text-sm opacity-70">
            {sheet.manual} kayıt yalnızca panelde var, Drive&apos;da yok.{" "}
            <Link className="underline" href={"/leads?kind=" + kind}>
              Tüm kayıtlarda gör
            </Link>
          </p>
        )}
        <SheetView path={path} query={{ ...query, tab: view.tab }} view={view} />
      </>
    );
  }
  // The media list is a tab of the sponsor sheet.
  if (kind === "media" && (await getSheetRows("sponsor")).rows.length)
    redirect("/pipeline/sponsor?tab=Medya");
  const all = await getLeadRows(kind);
  const rows = selectRows(all, {
    owner: p.owner,
    sponsorType: p.sponsorType,
    priority: p.priority,
    tag: p.tag,
    q: p.q,
    sort: p.sort,
    dir: p.dir,
  });
  const tags = [...new Set(all.flatMap((r) => r.lead.tags))].sort((a, b) =>
    a.localeCompare(b, "tr"),
  );
  const filtered = ["owner", "sponsorType", "priority", "tag", "q"].some((k) =>
    param(p, k),
  );
  const members = await listMembers();
  const base = (await getSetting(SETTING_KEYS.baseCurrency)) ?? "USD";
  let rates: Record<string, number> = {};
  try {
    rates = JSON.parse((await getSetting(SETTING_KEYS.fxRates)) ?? "{}") ?? {};
  } catch {}
  const columns = stagesFor(kind).map((stage) => {
    const group = rows.filter((r) => r.lead.stage === stage);
    return {
      stage,
      header: (
        <>
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold">{STAGE_LABELS[stage]}</h2>
            <Badge>{group.length}</Badge>
          </div>
          {kind === "sponsor" && (
            <p className="mt-1 text-xs opacity-65">
              Teklif · {proposalTotal(group, base, rates)}
            </p>
          )}
          {group.length > CARD_LIMIT && (
            <p className="mt-1 text-xs opacity-65">
              İlk {CARD_LIMIT} kart gösteriliyor ·{" "}
              <Link
                className="underline"
                href={queryLink(path, p, { view: "table" })}
              >
                tümü tabloda
              </Link>
            </p>
          )}
        </>
      ),
      cards: group.slice(0, CARD_LIMIT).map((r) => {
        const c = contactLinks(r.people[0])[0],
          days = daysSince(r.lead.lastContactAt);
        const initials =
          r.owner
            ?.match(/\p{L}+/gu)
            ?.slice(0, 2)
            .map((s) => s[0])
            .join("")
            .toLocaleUpperCase("tr") ?? "—";
        return {
          id: r.lead.id,
          body: (
            <>
              <Link
                draggable={false}
                className="block text-sm font-semibold hover:underline"
                href={"/leads/" + r.lead.id}
              >
                {r.lead.name}
              </Link>
              <div className="flex items-center gap-2 text-xs">
                <span
                  className={"size-2 rounded-full " + dots[r.urgency]}
                  aria-hidden
                />
                <span>{urgencyLabels[r.urgency]}</span>
              </div>
              {r.lead.sponsorType && (
                <div>
                  <Badge>
                    {SPONSOR_TYPE_LABELS[r.lead.sponsorType as SponsorType]}
                  </Badge>
                </div>
              )}
              <div className="flex items-center gap-2 text-xs">
                <span className="mr-auto opacity-65">
                  {days === null ? "Temas yok" : days + " gün önce"}
                </span>
                {c && (
                  <a
                    href={c[1]}
                    title={CHANNEL_LABELS[c[0]]}
                    aria-label={CHANNEL_LABELS[c[0]]}
                  >
                    {channelMarks[c[0]]}
                  </a>
                )}
                <span
                  className="grid size-6 place-items-center rounded-full bg-current/5"
                  title={r.owner ?? "Atanmamış"}
                  aria-label={r.owner ?? "Atanmamış"}
                >
                  {initials}
                </span>
              </div>
            </>
          ),
        };
      }),
    };
  });
  return (
    <>
      <PageHeader
        title={LEAD_KIND_LABELS[kind] + " pipeline"}
        subtitle={rows.length + " aktif kayıt"}
      />
      {kindNav}
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <form className="flex flex-wrap items-end gap-2">
          <label className="grid w-48 gap-1 text-xs font-medium">
            Ara
            <input
              name="q"
              defaultValue={param(p, "q")}
              placeholder="Ad, kişi, e-posta…"
              className={inputClass}
            />
          </label>
          {kind === "sponsor" && (
            <Select
              name="sponsorType"
              label="Sponsor türü"
              empty="Tümü"
              defaultValue={param(p, "sponsorType")}
              options={SPONSOR_TYPE_LABELS}
            />
          )}
          <Select
            name="tag"
            label="Kategori / etiket"
            empty="Tümü"
            defaultValue={param(p, "tag")}
            options={Object.fromEntries(tags.map((t) => [t, t]))}
          />
          <Select
            name="priority"
            label="Öncelik"
            empty="Tümü"
            defaultValue={param(p, "priority")}
            options={PRIORITY_LABELS}
          />
          <Select
            name="owner"
            label="Sorumlu"
            empty="Tümü"
            defaultValue={param(p, "owner")}
            options={{
              none: "Atanmamış",
              ...Object.fromEntries(members.map((m) => [m.id, m.name])),
            }}
          />
          <input type="hidden" name="view" value={table ? "table" : "board"} />
          <Button variant="secondary">Filtrele</Button>
          {filtered && (
            <Link
              className="px-2 py-1.5 text-sm underline opacity-75"
              href={path + (table ? "?view=table" : "")}
            >
              Temizle
            </Link>
          )}
        </form>
        <Link
          className="rounded-md border border-current/15 px-3 py-1.5 text-sm"
          href={queryLink(path, p, { view: table ? "board" : "table" })}
        >
          {table ? "Pano görünümü" : "Tablo görünümü"}
        </Link>
      </div>
      {table ? (
        <LeadTable rows={rows} params={p} path={path} />
      ) : (
        <DragBoard kind={kind} columns={columns} />
      )}
    </>
  );
}
