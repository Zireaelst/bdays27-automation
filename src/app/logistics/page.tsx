import Link from "next/link";
import {
  PageHeader,
  Card,
  Badge,
  EmptyState,
} from "@/components/ui/primitives";
import { logisticsOverview } from "@/lib/queries/program";
import { COVERAGE_LABELS, type CoverageParty } from "@/lib/domain/constants";
import { dayKey, displayTime } from "@/components/ops/metrics";
import { dayLabel, time } from "@/components/program/schedule";
import { nights, missingInfo } from "@/components/program/travel";

type Person = Awaited<ReturnType<typeof logisticsOverview>>[number];
function personLink(p: Person) {
  return (
    <Link
      href={"/leads/" + p.id}
      className="font-medium underline underline-offset-2"
    >
      {p.name}
    </Link>
  );
}
function groupBy(rows: Person[], key: (p: Person) => string) {
  const groups = new Map<string, Person[]>();
  for (const row of rows) {
    const k = key(row);
    const people = groups.get(k) ?? [];
    people.push(row);
    groups.set(k, people);
  }
  return [...groups].sort(([a], [b]) => a.localeCompare(b, "tr"));
}
const coverage = (value?: string) =>
  COVERAGE_LABELS[(value ?? "tbd") as CoverageParty];
const yesNo = (v?: boolean) => (v == null ? "—" : v ? "Evet" : "Hayır");

export default async function Page() {
  const people = await logisticsOverview();
  const arrivals = groupBy(
    people
      .filter((p) => p.logistics?.arrivalAt)
      .sort(
        (a, b) =>
          Date.parse(a.logistics!.arrivalAt!) -
          Date.parse(b.logistics!.arrivalAt!),
      ),
    (p) => dayKey(p.logistics!.arrivalAt!),
  );
  const hotels = groupBy(
    people.filter((p) => p.logistics?.hotel),
    (p) => p.logistics!.hotel!,
  );
  const missing = people
    .map((p) => ({ p, fields: missingInfo(p.logistics) }))
    .filter((m) => m.fields.length);
  const paid = people.reduce(
    (sum, p) =>
      sum +
      (p.logistics?.hotelCoveredBy === "us" ? (nights(p.logistics) ?? 0) : 0),
    0,
  );
  const fees = new Map<string, number>();
  for (const { logistics: r } of people) {
    if (r?.honorariumCurrency && r.honorariumAmount != null)
      fees.set(
        r.honorariumCurrency,
        (fees.get(r.honorariumCurrency) ?? 0) + r.honorariumAmount,
      );
  }
  return (
    <div className="space-y-5">
      <PageHeader
        title="Konuşmacı lojistiği"
        subtitle="Seyahat, konaklama ve İstanbul saatine göre varışlar"
      />
      <div className="grid gap-3 sm:grid-cols-2">
        <Card>
          <h2>Karşıladığımız gece</h2>
          <strong className="text-2xl">{paid}</strong>
        </Card>
        <Card>
          <h2>Toplam konuşmacı ücreti</h2>
          <strong>
            {[...fees]
              .map(
                ([c, v]) =>
                  v.toLocaleString("tr-TR", { maximumFractionDigits: 8 }) +
                  " " +
                  c,
              )
              .join(" · ") || "Ücret girilmedi"}
          </strong>
        </Card>
      </div>
      <Card>
        <h2 className="mb-3 text-lg font-semibold">
          Konuşmacılar ({people.length})
        </h2>
        {!people.length ? (
          <EmptyState>Listelenecek konuşmacı yok.</EmptyState>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr>
                  {[
                    "Konuşmacı",
                    "Çıkış şehri",
                    "Varış",
                    "Dönüş",
                    "Otel",
                    "Yol / otel masrafı",
                    "Transfer",
                    "Vize",
                    "Beslenme",
                    "Oturumlar",
                  ].map((h) => (
                    <th key={h} className="whitespace-nowrap px-2 py-2">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {people.map((p) => {
                  const r = p.logistics;
                  return (
                    <tr
                      key={p.id}
                      className="border-t border-black/10 align-top dark:border-white/10 [&>td]:px-2 [&>td]:py-3"
                    >
                      <td>
                        {personLink(p)}
                        {missingInfo(r).length > 0 && (
                          <div>
                            <Badge tone="amber">Eksik bilgi</Badge>
                          </div>
                        )}
                      </td>
                      <td>{r?.city || "—"}</td>
                      <td>
                        {r?.arrivalAt ? displayTime(r.arrivalAt) : "—"}
                        <div>{r?.arrivalInfo}</div>
                      </td>
                      <td>
                        {r?.departureAt ? displayTime(r.departureAt) : "—"}
                        <div>{r?.departureInfo}</div>
                      </td>
                      <td>{r?.hotel || "—"}</td>
                      <td>
                        {coverage(r?.travelCoveredBy)} /{" "}
                        {coverage(r?.hotelCoveredBy)}
                      </td>
                      <td>{yesNo(r?.needsAirportPickup)}</td>
                      <td>{yesNo(r?.needsVisa)}</td>
                      <td>{r?.dietary || "—"}</td>
                      <td>
                        {p.sessions.map((s) => s.title).join(", ") || "—"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Card>
          <h2 className="text-lg font-semibold">Varışlar</h2>
          {!arrivals.length && <p>Planlanmış varış yok.</p>}
          {arrivals.map(([day, rows]) => (
            <section className="mt-3" key={day}>
              <h3 className="font-medium">{dayLabel(day)}</h3>
              <ul className="mt-1 space-y-1 text-sm">
                {rows.map((p) => (
                  <li key={p.id}>
                    {time(p.logistics!.arrivalAt!)} · {personLink(p)} ·{" "}
                    {p.logistics?.city || "Şehir belirtilmedi"}{" "}
                    {p.logistics?.arrivalInfo}{" "}
                    {p.logistics?.needsAirportPickup && (
                      <Badge tone="blue">Transfer</Badge>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </Card>
        <Card>
          <h2 className="text-lg font-semibold">Otel listesi</h2>
          {!hotels.length && <p>Kaydedilmiş otel yok.</p>}
          {hotels.map(([hotel, rows]) => (
            <section className="mt-3" key={hotel}>
              <h3 className="font-medium">{hotel}</h3>
              <ul className="mt-1 space-y-1 text-sm">
                {rows.map((p) => (
                  <li key={p.id}>
                    {personLink(p)} · {p.logistics?.checkIn || "Giriş eksik"} →{" "}
                    {p.logistics?.checkOut || "Çıkış eksik"} ·{" "}
                    {nights(p.logistics) ?? "—"} gece
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </Card>
      </div>
      <Card>
        <h2 className="text-lg font-semibold">
          Eksik bilgiler ({missing.length})
        </h2>
        {!missing.length ? (
          <p>Eksik bilgi yok.</p>
        ) : (
          <ul className="mt-2 space-y-2 text-sm">
            {missing.map(({ p, fields }) => (
              <li key={p.id}>
                {personLink(p)} · {fields.join(", ")}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
