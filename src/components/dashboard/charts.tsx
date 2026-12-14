import {
  CHANNELS,
  CHANNEL_LABELS,
  LEAD_KIND_LABELS,
  SPONSOR_TYPE_LABELS,
  STAGE_LABELS,
} from "@/lib/domain/constants";
import Link from "next/link";
import type { dashboard } from "@/lib/queries/dashboard";
import { Panel } from "@/components/ops/forms";

type Data = Awaited<ReturnType<typeof dashboard>>;
const colors = {
  email: "#2563eb",
  whatsapp: "#15803d",
  telegram: "#0891b2",
  linkedin: "#4338ca",
  x: "#64748b",
  phone: "#d97706",
  in_person: "#9333ea",
  other: "#be185d",
};
export function Charts({
  funnels,
  weeks,
  mix,
  sponsorTypes,
}: Pick<Data, "funnels" | "weeks" | "mix" | "sponsorTypes">) {
  const typePeak = Math.max(1, ...sponsorTypes.map((t) => t.total));
  const peak = Math.max(1, ...weeks.map((w) => w.total)),
    total = weeks.reduce((s, w) => s + w.total, 0);
  return (
    <>
      <Panel title="Sponsor türlerine göre">
        <dl className="grid gap-x-8 gap-y-2 md:grid-cols-2">
          {sponsorTypes
            .filter((t) => t.total > 0)
            .map(({ type, total, contacted, won }) => (
              <div key={type ?? "none"}>
                <div className="flex justify-between gap-2 text-xs">
                  <dt>
                    {type ? (
                      <Link
                        className="hover:underline"
                        href={"/leads?sponsorType=" + type}
                      >
                        {SPONSOR_TYPE_LABELS[type]}
                      </Link>
                    ) : (
                      "Türü belirtilmemiş"
                    )}
                  </dt>
                  <dd className="tabular-nums">
                    {total} kayıt · {contacted} temas · {won} kazanıldı
                  </dd>
                </div>
                <div className="mt-1 h-1 rounded bg-black/5 dark:bg-white/10">
                  <div
                    className="h-full rounded bg-violet-600"
                    style={{ width: (100 * total) / typePeak + "%" }}
                  />
                </div>
              </div>
            ))}
        </dl>
      </Panel>
      <Panel title="Aşamalara göre adaylar">
        <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-4">
          {funnels.map(({ kind, stages }) => (
            <section key={kind}>
              <h3 className="mb-3 text-sm font-semibold">
                {LEAD_KIND_LABELS[kind]}
              </h3>
              <dl className="space-y-2">
                {stages.map(({ stage, count }) => (
                  <div key={stage}>
                    <div className="flex justify-between gap-2 text-xs">
                      <dt>{STAGE_LABELS[stage]}</dt>
                      <dd>{count}</dd>
                    </div>
                    <div className="mt-1 h-1 rounded bg-black/5 dark:bg-white/10">
                      <div
                        className="h-full rounded bg-teal-600"
                        style={{
                          width:
                            (100 * count) /
                              Math.max(1, ...stages.map((s) => s.count)) +
                            "%",
                        }}
                      />
                    </div>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>
      </Panel>
      <div className="grid gap-4 xl:grid-cols-[2fr_1fr]">
        <Panel title="Haftalık temaslar · Son 8 hafta">
          <div className="space-y-2">
            {weeks.map((w) => (
              <div
                key={w.start}
                className="grid grid-cols-[5rem_1fr_2rem] items-center gap-2 text-xs"
              >
                <span>
                  {new Intl.DateTimeFormat("tr-TR", {
                    day: "numeric",
                    month: "short",
                  }).format(new Date(w.start + "T12:00:00Z"))}
                </span>
                <div className="flex h-3 overflow-hidden rounded bg-black/5 dark:bg-white/10">
                  {CHANNELS.map((c) => (
                    <span
                      key={c}
                      title={CHANNEL_LABELS[c] + " · " + w.counts[c]}
                      style={{
                        width: (100 * w.counts[c]) / peak + "%",
                        background: colors[c],
                      }}
                    />
                  ))}
                </div>
                <b className="text-right">{w.total}</b>
              </div>
            ))}
          </div>
          <details className="mt-3 text-xs">
            <summary className="cursor-pointer">
              Haftalık kanal değerleri
            </summary>
            <div className="mt-2 overflow-x-auto">
              <table className="w-full text-left [&_td]:p-1 [&_th]:p-1">
                <thead>
                  <tr>
                    <th>Hafta</th>
                    {CHANNELS.map((c) => (
                      <th key={c}>{CHANNEL_LABELS[c]}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {weeks.map((w) => (
                    <tr key={w.start}>
                      <th>{w.start}</th>
                      {CHANNELS.map((c) => (
                        <td key={c}>{w.counts[c]}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </Panel>
        <Panel title="Kanal dağılımı · Son 8 hafta">
          <dl className="space-y-2">
            {CHANNELS.map((c) => (
              <div key={c} className="flex justify-between text-sm">
                <dt>
                  <span
                    className="mr-2 inline-block size-2 rounded-full"
                    style={{ background: colors[c] }}
                  />
                  {CHANNEL_LABELS[c]}
                </dt>
                <dd>
                  {mix[c]}{" "}
                  <span className="opacity-65">
                    (%{total ? Math.round((100 * mix[c]) / total) : 0})
                  </span>
                </dd>
              </div>
            ))}
          </dl>
        </Panel>
      </div>
    </>
  );
}
