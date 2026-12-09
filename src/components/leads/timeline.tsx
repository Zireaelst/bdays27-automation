import type { Detail } from "@/lib/queries/leads";
import {
  CHANNEL_LABELS,
  STAGE_LABELS,
  type Stage,
  type Channel,
} from "@/lib/domain/constants";
import { fmtDateTime } from "@/lib/format";
import { EmptyState } from "@/components/ui/primitives";
import { channelMarks } from "./channels";
import { Panel } from "./fields";

const entities: Record<string, string> = {
  lead: "Kayıt",
  contact: "Kişi",
  task: "Görev",
  meeting: "Toplantı",
  sponsorship: "Sponsorluk",
  deliverable: "Teslim",
  touchpoint: "Temas",
  import: "İçe aktarma",
};
const actions: Record<string, string> = {
  created: "oluşturuldu",
  updated: "güncellendi",
  deleted: "silindi",
  archived: "arşivlendi",
  restored: "arşivden çıkarıldı",
  done: "tamamlandı",
  no_reply: "cevapsız olarak işaretlendi",
  follow_up_snoozed: "takibi ertelendi",
  interval_changed: "takip aralığı değişti",
  stage_changed: "aşaması değişti",
  completed: "tamamlandı",
  status_changed: "durumu değişti",
};
export function Timeline({ detail }: { detail: Detail }) {
  const touchIds = new Set(detail.touches.map((t) => t.id));
  const events = detail.events
    .filter(
      (e) =>
        !(
          e.entityType === "touchpoint" &&
          e.entityId &&
          touchIds.has(e.entityId) &&
          ["contacted", "reply_received"].includes(e.action)
        ),
    )
    .map((e) => {
      const d = e.details;
      const info =
        e.action === "stage_changed"
          ? [STAGE_LABELS[d?.from as Stage], STAGE_LABELS[d?.to as Stage]].join(
              " → ",
            )
          : e.action === "follow_up_snoozed" && typeof d?.until === "string"
            ? fmtDateTime(d.until)
            : String(d?.name ?? d?.title ?? "");
      return {
        key: "a" + e.id,
        date: e.createdAt,
        title:
          (entities[e.entityType] ?? e.entityType) +
          " " +
          (actions[e.action] ?? e.action),
        body: info,
        mark: "•",
      };
    });
  const entries = [
    ...events,
    ...detail.touches.map((t) => {
      const k = t.channel as Channel,
        person = detail.people.find((c) => c.id === t.contactId);
      const state =
        t.direction === "inbound"
          ? "Dönüş geldi"
          : t.isFollowUp
            ? "Tekrar ulaşıldı"
            : "Biz yazdık";
      const reply =
        t.direction === "outbound"
          ? {
              pending: "Dönüş bekleniyor",
              no_reply: "Cevap yok",
              replied: "Yanıtlandı",
            }[t.replyStatus]
          : "";
      return {
        key: "t" + t.id,
        date: t.occurredAt,
        title: CHANNEL_LABELS[k] + " · " + state,
        mark: channelMarks[k],
        body: [person?.name, t.subject, t.summary, reply]
          .filter(Boolean)
          .join(" · "),
      };
    }),
  ].sort((a, b) => b.date.localeCompare(a.date));
  return (
    <Panel title="Zaman çizelgesi">
      {entries.length ? (
        <ol className="divide-y divide-current/10">
          {entries.map((e) => (
            <li key={e.key} className="flex gap-3 py-3">
              <span
                aria-hidden
                className="flex size-7 shrink-0 items-center justify-center rounded-full bg-current/5 text-xs font-semibold"
              >
                {e.mark}
              </span>
              <div className="min-w-0">
                <div className="text-sm font-medium">{e.title}</div>
                <time dateTime={e.date} className="text-xs opacity-60">
                  {fmtDateTime(e.date)}
                </time>
                {e.body && (
                  <p className="mt-1 whitespace-pre-line break-words text-sm">
                    {e.body}
                  </p>
                )}
              </div>
            </li>
          ))}
        </ol>
      ) : (
        <EmptyState>Henüz hareket yok.</EmptyState>
      )}
    </Panel>
  );
}
