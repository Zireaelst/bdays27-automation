import Link from "next/link";
import { AddDeliverableForm } from "@/components/deliverables/add-form";
import {
  filterRows,
  groupByLead,
  summarize,
  todayStr,
  type Row,
} from "@/components/deliverables/logic";
import { DeliverableRow } from "@/components/deliverables/row";
import { Field, Options, param, type Params } from "@/components/ops/forms";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  inputClass,
  PageHeader,
} from "@/components/ui/primitives";
import {
  LEAD_KIND_LABELS,
  WORK_STATUS_LABELS,
  type DeliverableDirection,
} from "@/lib/domain/constants";
import {
  activeMembers,
  deliverableRows,
  leadOptions,
} from "@/lib/queries/deliverables";

const TABS: Record<DeliverableDirection, string> = {
  from_them: "Onlardan beklenen",
  from_us: "Bizim göndereceğimiz",
};

function Tile({
  label,
  value,
  sub,
  tone,
}: {
  label: string;
  value: string | number;
  sub?: string;
  tone?: "red";
}) {
  return (
    <Card
      className={
        tone === "red" && Number(value) > 0
          ? "border-red-500/40 bg-red-500/10"
          : ""
      }
    >
      <div className="text-xs opacity-65">{label}</div>
      <div className="mt-1 text-2xl font-semibold">{value}</div>
      {sub && <div className="mt-0.5 text-xs opacity-65">{sub}</div>}
    </Card>
  );
}

export default async function DeliverablesPage({
  searchParams,
}: {
  searchParams: Promise<Params>;
}) {
  const p = await searchParams;
  const tab: DeliverableDirection =
    param(p, "tab") === "from_us" ? "from_us" : "from_them";
  const today = todayStr();
  const all: Row[] = await deliverableRows();
  const members = await activeMembers();
  const leadChoices = await leadOptions();
  const sum = summarize(all, today);
  const filters = {
    status: param(p, "status"),
    owner: param(p, "owner"),
    kind: param(p, "kind"),
    overdue: param(p, "overdue") === "1",
    week: param(p, "week") === "1",
    q: param(p, "q"),
  };
  const rows = filterRows(
    all.filter((r) => r.direction === tab),
    filters,
    today,
  );
  const groups = groupByLead(rows, today);
  const keep = new URLSearchParams(
    Object.entries(p).filter(
      (e): e is [string, string] => typeof e[1] === "string" && e[0] !== "tab",
    ),
  );
  const tabHref = (t: string) =>
    "/deliverables?" +
    new URLSearchParams({ ...Object.fromEntries(keep), tab: t }).toString();
  const filtered = Object.values(filters).some(Boolean);

  return (
    <>
      <PageHeader
        title="Teslimatlar"
        subtitle="Kim bize ne borçlu, biz kime ne borçluyuz"
        actions={
          <Link
            href="/sponsorships/packages"
            className="rounded-md border border-black/15 px-3 py-1.5 text-sm hover:bg-black/5 dark:border-white/15 dark:hover:bg-white/5"
          >
            Paket şablonları
          </Link>
        }
      />
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Tile
          label="Geciken · onlardan"
          value={sum.overdue.from_them}
          tone="red"
        />
        <Tile label="Geciken · bizden" value={sum.overdue.from_us} tone="red" />
        <Tile
          label="Bu hafta teslim"
          value={sum.dueWeek}
          sub="önümüzdeki 7 gün"
        />
        <Tile
          label="Tamamlanma · onlardan"
          value={`%${sum.completion.from_them}`}
          sub={`${sum.total.from_them} kalem`}
        />
        <Tile
          label="Tamamlanma · bizden"
          value={`%${sum.completion.from_us}`}
          sub={`${sum.total.from_us} kalem`}
        />
      </div>

      <div
        role="tablist"
        className="mb-3 flex gap-1 border-b border-black/10 dark:border-white/10"
      >
        {(Object.keys(TABS) as DeliverableDirection[]).map((t) => (
          <Link
            key={t}
            role="tab"
            aria-selected={tab === t}
            href={tabHref(t)}
            className={
              "-mb-px border-b-2 px-3 py-2 text-sm font-medium " +
              (tab === t
                ? "border-foreground"
                : "border-transparent opacity-60 hover:opacity-100")
            }
          >
            {TABS[t]}{" "}
            <Badge className="ml-1">
              {
                all.filter((r) => r.direction === t && r.status !== "done")
                  .length
              }
            </Badge>
          </Link>
        ))}
      </div>

      <Card className="mb-4">
        <form className="flex flex-wrap items-end gap-3">
          <input type="hidden" name="tab" value={tab} />
          <Field name="Ara">
            <input
              name="q"
              defaultValue={filters.q}
              placeholder="Başlık veya kayıt"
              className={inputClass}
            />
          </Field>
          <Field name="Durum">
            <select
              name="status"
              defaultValue={filters.status}
              className={inputClass}
            >
              <option value="">Tümü</option>
              <Options labels={WORK_STATUS_LABELS} />
            </select>
          </Field>
          <Field name="Sorumlu">
            <select
              name="owner"
              defaultValue={filters.owner}
              className={inputClass}
            >
              <option value="">Tümü</option>
              <option value="none">Atanmamış</option>
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </Field>
          <Field name="Tür">
            <select
              name="kind"
              defaultValue={filters.kind}
              className={inputClass}
            >
              <option value="">Tümü</option>
              <Options labels={LEAD_KIND_LABELS} />
            </select>
          </Field>
          <label className="flex items-center gap-1.5 pb-2 text-sm">
            <input
              type="checkbox"
              name="overdue"
              value="1"
              defaultChecked={filters.overdue}
            />{" "}
            Sadece gecikenler
          </label>
          <label className="flex items-center gap-1.5 pb-2 text-sm">
            <input
              type="checkbox"
              name="week"
              value="1"
              defaultChecked={filters.week}
            />{" "}
            7 gün içinde
          </label>
          <Button variant="secondary">Filtrele</Button>
          {filtered && (
            <Link
              className="pb-2 text-sm underline"
              href={`/deliverables?tab=${tab}`}
            >
              Sıfırla
            </Link>
          )}
        </form>
      </Card>

      {groups.length ? (
        <div className="space-y-3">
          {groups.map((g) => (
            <details
              key={g.leadId}
              open
              className="overflow-hidden rounded-xl border border-black/10 dark:border-white/10"
            >
              <summary className="flex cursor-pointer flex-wrap items-center gap-2 bg-black/[0.03] px-3 py-2 dark:bg-white/[0.04]">
                <Link
                  href={`/leads/${g.leadId}`}
                  className="font-medium underline-offset-2 hover:underline"
                >
                  {g.leadName}
                </Link>
                <Badge tone="violet">{LEAD_KIND_LABELS[g.leadKind]}</Badge>
                <Badge>
                  {g.done}/{g.rows.length} tamam
                </Badge>
                {g.overdue > 0 && (
                  <Badge tone="red">{g.overdue} gecikmiş</Badge>
                )}
              </summary>
              <ul>
                {g.rows.map((r) => (
                  <DeliverableRow
                    key={r.id}
                    row={r}
                    members={members}
                    today={today}
                  />
                ))}
              </ul>
            </details>
          ))}
        </div>
      ) : (
        <EmptyState>
          {filtered
            ? "Bu filtreyle eşleşen kalem yok."
            : "Henüz teslimat kalemi yok. Aşağıdan ekleyin ya da bir sponsoru “Kazanıldı” yapın."}
        </EmptyState>
      )}

      <Card className="mt-6">
        <h2 className="mb-3 font-semibold">Teslimat ekle</h2>
        {leadChoices.length ? (
          <AddDeliverableForm
            leads={leadChoices}
            members={members}
            direction={tab}
          />
        ) : (
          <p className="text-sm opacity-65">Önce bir kayıt oluşturun.</p>
        )}
      </Card>
    </>
  );
}
