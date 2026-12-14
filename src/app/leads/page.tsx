import Link from "next/link";
import { PageHeader, Button, Card } from "@/components/ui/primitives";
import { Field, Select, linkButton } from "@/components/leads/fields";
import { LeadTable } from "@/components/leads/table";
import { BulkSelection } from "@/components/leads/selection";
import {
  selectRows,
  param,
  urgencyLabels,
  type Params,
} from "@/components/leads/filter";
import {
  LEAD_KIND_LABELS,
  PRIORITY_LABELS,
  SPONSOR_TYPE_LABELS,
  STAGE_LABELS,
  type LeadKind,
} from "@/lib/domain/constants";
import { getLeadRows, listMembers } from "@/lib/queries/leads";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Params>;
}) {
  const p = await searchParams,
    all = await getLeadRows(),
    rows = selectRows(all, p);
  const tags = [...new Set(all.flatMap((r) => r.lead.tags))].sort((a, b) =>
    a.localeCompare(b, "tr"),
  );
  const members = await listMembers();
  const filters = [
    ["kind", "Tür", LEAD_KIND_LABELS],
    ["stage", "Aşama", STAGE_LABELS],
    [
      "owner",
      "Sorumlu",
      {
        none: "Atanmamış",
        ...Object.fromEntries(members.map((m) => [m.id, m.name])),
      },
    ],
    ["priority", "Öncelik", PRIORITY_LABELS],
    ["sponsorType", "Sponsor türü", SPONSOR_TYPE_LABELS],
    ["urgency", "Takip zamanı", urgencyLabels],
    ["tag", "Etiket", Object.fromEntries(tags.map((t) => [t, t]))],
  ] as const;
  return (
    <>
      <PageHeader
        title="Tüm kayıtlar"
        subtitle={rows.length + " kayıt"}
        actions={
          <Link className={linkButton} href="/leads/new">
            + Yeni kayıt
          </Link>
        }
      />
      <Card className="mb-4">
        <form className="grid gap-3 sm:grid-cols-3 lg:grid-cols-4">
          <Field
            label="Ara"
            name="q"
            type="search"
            placeholder="Ad, şirket veya kişi"
            defaultValue={param(p, "q")}
          />
          {filters.map(([name, label, options]) => (
            <Select
              key={name}
              {...{ name, label, options }}
              empty="Tümü"
              defaultValue={param(p, name)}
            />
          ))}
          <Select
            label="Arşiv durumu"
            name="archived"
            options={{
              no: "Aktif kayıtlar",
              yes: "Arşivlenenler",
              all: "Tüm kayıtlar",
            }}
            defaultValue={param(p, "archived") || "no"}
          />
          <input type="hidden" name="sort" value={param(p, "sort")} />
          <input type="hidden" name="dir" value={param(p, "dir")} />
          <div className="flex items-center gap-3">
            <Button>Filtrele</Button>
            <Link className="text-sm underline" href="/leads">
              Temizle
            </Link>
          </div>
        </form>
      </Card>
      <BulkSelection
        rows={rows.map(({ lead }) => ({
          id: lead.id,
          kind: lead.kind as LeadKind,
        }))}
        members={members}
        tags={tags}
      >
        <LeadTable rows={rows} params={p} selectable />
      </BulkSelection>
    </>
  );
}
