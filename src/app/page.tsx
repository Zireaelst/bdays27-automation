import Link from "next/link";
import {
  Badge,
  Card,
  EmptyState,
  PageHeader,
} from "@/components/ui/primitives";
import { Budget } from "@/components/ops/budget";
import { Panel, tableClass } from "@/components/ops/forms";
import { displayTime } from "@/components/ops/metrics";
import { Charts } from "@/components/dashboard/charts";
import { fmtMoney } from "@/lib/format";
import { dashboard } from "@/lib/queries/dashboard";

const entities: Record<string, string> = {
  lead: "Aday",
  touchpoint: "Temas",
  task: "Görev",
  meeting: "Toplantı",
  sponsorship: "Sponsorluk",
  deliverable: "Teslimat",
  contact: "Kişi",
  import: "İçe aktarma",
  team_member: "Ekip üyesi",
  settings: "Ayarlar",
  template: "Şablon",
};
const actions: Record<string, string> = {
  created: "oluşturuldu",
  updated: "güncellendi",
  deleted: "silindi",
  stage_changed: "aşaması değişti",
  status_changed: "durumu değişti",
  reply_received: "yanıt alındı",
  contacted: "temas kuruldu",
  follow_up_snoozed: "takip ertelendi",
};
export default async function DashboardPage() {
  const d = await dashboard();
  const tiles = [
    [
      "Ulaşılan sponsor",
      d.sponsors + " / " + d.sponsorTarget,
      "/pipeline/sponsor",
    ],
    [
      "Onaylı konuşmacı",
      d.speakers + " / " + d.speakerTarget,
      "/pipeline/speaker",
    ],
    ["Dönüş oranı", "%" + d.reply.percent, "/leads"],
    [
      "Açık teklif değeri",
      fmtMoney(d.book.pipeline, d.book.base),
      "/sponsorships",
    ],
    ["Geciken takip", d.overdueCount, "/followups"],
    ["Geciken görev", d.overdueTasks, "/tasks"],
    ["Bu haftaki toplantı", d.meetingCount, "/meetings"],
  ] as const;
  return (
    <>
      <PageHeader
        title="Genel bakış"
        subtitle={new Intl.DateTimeFormat("tr-TR", {
          dateStyle: "full",
          timeZone: "Europe/Istanbul",
        }).format(new Date())}
        actions={
          <Badge tone="blue">
            {d.eventDays === null
              ? "Etkinlik tarihi bekleniyor"
              : d.eventDays === 0
                ? "Etkinlik bugün"
                : d.eventDays > 0
                  ? "Etkinliğe " + d.eventDays + " gün"
                  : "Etkinlik sona erdi"}
          </Badge>
        }
      />
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Card className="min-w-0">
            <Budget {...d.book} />
            {d.book.missing && (
              <Link className="text-xs underline" href="/settings">
                Eksik kurları tamamlayın
              </Link>
            )}
          </Card>
          {tiles.map(([title, value, href]) => (
            <Link key={title} href={href}>
              <Card className="h-full hover:border-teal-600">
                <p className="text-sm opacity-75">{title}</p>
                <strong className="mt-1 block text-2xl tabular-nums">
                  {value}
                </strong>
                {title === "Dönüş oranı" && (
                  <span className="text-xs opacity-70">
                    {d.reply.replied} yanıt / {d.reply.contacted} aday
                  </span>
                )}
              </Card>
            </Link>
          ))}
        </div>
        <div className="grid gap-4 xl:grid-cols-2">
          <Panel title="Bugün yapılacaklar">
            <ul className="space-y-2 text-sm">
              {d.overdue.map((l) => (
                <li key={l.id}>
                  <Link className="underline" href={"/leads/" + l.id}>
                    {l.name}
                  </Link>{" "}
                  · Geciken takip · {displayTime(l.nextFollowUpAt!)}
                </li>
              ))}
              {d.dueToday.map((t) => (
                <li key={"task" + t.id}>
                  <Link className="underline" href="/tasks">
                    {t.title}
                  </Link>{" "}
                  · Görev bugün
                </li>
              ))}
            </ul>
            {!d.overdue.length && !d.dueToday.length && (
              <EmptyState>
                Geciken takip veya bugün teslim edilecek görev yok.
              </EmptyState>
            )}
            <Link className="mt-3 inline-block text-sm underline" href="/today">
              Bugünün tüm işleri →
            </Link>
          </Panel>
          <Panel title="Yaklaşan toplantılar · 7 gün">
            <ul className="space-y-3">
              {d.upcoming.map(({ meeting: m, leadName }) => (
                <li key={m.id}>
                  <Link
                    className="font-medium underline"
                    href={"/meetings#meeting-" + m.id}
                  >
                    {m.title}
                  </Link>
                  <p className="text-xs opacity-70">
                    {displayTime(m.scheduledAt)} · {leadName}
                  </p>
                </li>
              ))}
            </ul>
            {!d.upcoming.length && (
              <EmptyState>Önümüzdeki 7 gün için toplantı yok.</EmptyState>
            )}
          </Panel>
        </div>
        <Charts {...d} />
        <Panel title="Ekip iş yükü">
          {d.workload.length ? (
            <div className="overflow-x-auto">
              <table className={tableClass}>
                <thead>
                  <tr>
                    {[
                      "Üye",
                      "Açık aday",
                      "Geciken takip",
                      "Açık görev",
                      "Geciken görev",
                    ].map((h) => (
                      <th key={h}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {d.workload.map((m) => (
                    <tr key={m.id}>
                      <th scope="row">{m.name}</th>
                      <td>{m.leads}</td>
                      <td>{m.followUps}</td>
                      <td>{m.tasks}</td>
                      <td>{m.overdueTasks}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState>Ekip üyesi yok.</EmptyState>
          )}
        </Panel>
        <Panel title="Son hareketler">
          <ol className="divide-y divide-black/10 dark:divide-white/10">
            {d.activity.map(({ entry: e, name }) => (
              <li
                key={e.id}
                className="flex flex-wrap items-baseline justify-between gap-2 py-2 text-sm"
              >
                <span>
                  {entities[e.entityType] ?? e.entityType}{" "}
                  {actions[e.action] ?? e.action}
                  {typeof e.details?.title === "string" &&
                    " · " + e.details.title}
                  {typeof e.details?.name === "string" &&
                    " · " + e.details.name}
                  {e.leadId && name && (
                    <>
                      {" "}
                      ·{" "}
                      <Link className="underline" href={"/leads/" + e.leadId}>
                        {name}
                      </Link>
                    </>
                  )}
                </span>
                <time className="text-xs opacity-65" dateTime={e.createdAt}>
                  {displayTime(e.createdAt)}
                </time>
              </li>
            ))}
          </ol>
          {!d.activity.length && (
            <EmptyState>Henüz hareket kaydı yok.</EmptyState>
          )}
        </Panel>
      </div>
    </>
  );
}
