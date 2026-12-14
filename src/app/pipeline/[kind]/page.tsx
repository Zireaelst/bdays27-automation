import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader, Badge, Button } from "@/components/ui/primitives";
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
  type LeadKind,
} from "@/lib/domain/constants";
import { daysSince } from "@/lib/domain/followup";
import { getSetting } from "@/lib/services/core";
import { getLeadRows, listMembers } from "@/lib/queries/leads";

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
  const rows = selectRows(await getLeadRows(kind), {
    owner: p.owner,
    sort: p.sort,
    dir: p.dir,
  });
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
        </>
      ),
      cards: group.map((r) => {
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
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <form className="flex items-end gap-2">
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
