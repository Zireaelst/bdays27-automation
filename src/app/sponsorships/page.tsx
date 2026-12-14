import Link from "next/link";
import {
  Button,
  Card,
  EmptyState,
  PageHeader,
} from "@/components/ui/primitives";
import {
  Field,
  inputClass,
  Options,
  param,
  tableClass,
  type Params,
} from "@/components/ops/forms";
import { Budget } from "@/components/ops/budget";
import { STAGE_LABELS, type Stage } from "@/lib/domain/constants";
import { fmtMoney } from "@/lib/format";
import { sponsorBook } from "@/lib/queries/ops";

const payments: Record<string, string> = {
  none: "Bekliyor",
  invoiced: "Faturalandı",
  partial: "Kısmi ödeme",
  paid: "Ödendi",
};
const contracts: Record<string, string> = {
  none: "Başlanmadı",
  draft: "Taslak",
  sent: "Gönderildi",
  signed: "İmzalandı",
};
const tiers: Record<string, string> = {
  title: "İsim sponsoru",
  platinum: "Platin",
  gold: "Altın",
  silver: "Gümüş",
  bronze: "Bronz",
  community: "Topluluk",
  custom: "Özel",
};
export default async function SponsorshipPage({
  searchParams,
}: {
  searchParams: Promise<Params>;
}) {
  const p = await searchParams,
    book = await sponsorBook();
  const rows = book.rows.filter(
    (row) =>
      (!param(p, "payment") || p.payment === row.paymentStatus) &&
      (!param(p, "contract") || p.contract === row.contractStatus),
  );
  const sum = (key: "proposed" | "agreed" | "paid" | "ours" | "theirs") =>
    rows.reduce((total, row) => total + (row[key] ?? 0), 0);
  const money = (value: number | null) => fmtMoney(value, book.base);
  return (
    <>
      <PageHeader
        title="Sponsorluklar"
        subtitle={book.rows.length + " sponsorluk kaydı"}
        actions={
          <Link
            className="rounded-md border border-black/15 px-3 py-1.5 text-sm hover:bg-black/5 dark:border-white/15 dark:hover:bg-white/5"
            href="/sponsorships/packages"
          >
            Paket şablonları
          </Link>
        }
      />
      <div className="space-y-4">
        <Card>
          <Budget {...book} />
          {book.missing && (
            <p className="mt-2 text-sm text-amber-700">
              Kuru eksik tutarlar baz para toplamına dahil edilmedi.
            </p>
          )}
        </Card>
        <Card>
          <form className="flex flex-wrap items-end gap-3">
            {(
              [
                ["payment", "Ödeme durumu", payments],
                ["contract", "Sözleşme durumu", contracts],
              ] as const
            ).map(([key, label, options]) => (
              <Field key={key} name={label}>
                <select
                  name={key}
                  className={inputClass}
                  defaultValue={param(p, key)}
                >
                  <option value="">Tümü</option>
                  <Options labels={options} />
                </select>
              </Field>
            ))}
            <Button variant="secondary">Filtrele</Button>
            <Link className="text-sm underline" href="/sponsorships">
              Sıfırla
            </Link>
          </form>
        </Card>
        {rows.length ? (
          <Card className="overflow-x-auto">
            <table className={tableClass + " whitespace-nowrap"}>
              <caption className="pb-3 text-left font-semibold">
                Sponsorluk defteri
              </caption>
              <thead>
                <tr>
                  {[
                    "Sponsor / aşama",
                    "Paket",
                    "Teklif",
                    "Anlaşılan",
                    "Para birimi",
                    "Anlaşılan (" + book.base + ")",
                    "Ödenen",
                    "Ödeme",
                    "Sözleşme",
                    "Bizden beklenen",
                    "Karşı taraftan",
                  ].map((h) => (
                    <th key={h}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id}>
                    <td>
                      <Link
                        className="font-medium underline"
                        href={"/leads/" + row.leadId}
                      >
                        {row.name}
                      </Link>
                      <div className="text-xs opacity-65">
                        {STAGE_LABELS[row.stage as Stage]}
                      </div>
                    </td>
                    <td>{tiers[row.tier ?? ""] ?? "—"}</td>
                    <td>{fmtMoney(row.proposedAmount, row.currency)}</td>
                    <td>{fmtMoney(row.agreedAmount, row.currency)}</td>
                    <td>{row.currency}</td>
                    <td>{money(row.agreed)}</td>
                    <td>{fmtMoney(row.paidAmount, row.currency)}</td>
                    <td>{payments[row.paymentStatus]}</td>
                    <td>{contracts[row.contractStatus]}</td>
                    <td>{row.ours}</td>
                    <td>{row.theirs}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="font-semibold">
                  <td colSpan={2}>Seçili toplam ({book.base})</td>
                  <td>{money(sum("proposed"))}</td>
                  <td>{money(sum("agreed"))}</td>
                  <td>{book.base}</td>
                  <td>{money(sum("agreed"))}</td>
                  <td>{money(sum("paid"))}</td>
                  <td colSpan={2}></td>
                  <td>{sum("ours")}</td>
                  <td>{sum("theirs")}</td>
                </tr>
              </tfoot>
            </table>
          </Card>
        ) : (
          <EmptyState>Bu seçimde sponsorluk yok.</EmptyState>
        )}
      </div>
    </>
  );
}
