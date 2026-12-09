import Link from "next/link";
import type { ReactNode } from "react";
import { markNoReply, markReplied, snooze } from "@/app/followups/actions";
import { Badge, type Tone } from "@/components/ui/primitives";
import { CHANNEL_LABELS, LEAD_KIND_LABELS, STAGE_LABELS, type Channel, type LeadKind, type Stage } from "@/lib/domain/constants";
import { fmtDate } from "@/lib/format";
import type { FollowUpItem } from "@/lib/queries/followups";
import { URGENCY_LABELS } from "./logic";
import { SubmitButton } from "./submit-button";

export const URGENCY_TONES: Record<FollowUpItem["urgency"], Tone> = { overdue: "red", today: "amber", soon: "blue", later: "neutral" };

export const channelLabel = (c: string) => CHANNEL_LABELS[c as Channel] ?? c;

export const smallButton = "!px-2 !py-1 !text-xs";

export function LeadLink({ id, children }: { id: number; children: ReactNode }) {
  return (
    <Link href={`/leads/${id}`} className="font-medium hover:underline">
      {children}
    </Link>
  );
}

export function Section({ title, count, tone = "neutral", action, children }: { title: string; count: number; tone?: Tone; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="mb-6">
      <div className="mb-2 flex items-center gap-2">
        <h2 className="text-sm font-semibold">{title}</h2>
        <Badge tone={count ? tone : "neutral"}>{count}</Badge>
        {action && <div className="ml-auto text-xs">{action}</div>}
      </div>
      {children}
    </section>
  );
}

export const listClass = "divide-y divide-black/5 dark:divide-white/10 rounded-xl border border-black/10 dark:border-white/10 bg-white/60 dark:bg-white/[0.03]";

/** One-line history: whose turn it is, last outbound, follow-up count. */
export function ThreadInfo({ item }: { item: FollowUpItem }) {
  const { thread } = item;
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
      {thread.ball === "ours" ? <Badge tone="violet">Cevap sırası bizde</Badge> : <Badge>Onlardan bekleniyor</Badge>}
      <span className="opacity-60">
        {thread.lastOutbound ? `Son mesajımız: ${channelLabel(thread.lastOutbound.channel)}, ${thread.daysSinceOutbound === 0 ? "bugün" : `${thread.daysSinceOutbound} gün önce`}` : "Henüz mesaj göndermedik"}
        {thread.followUpsSent > 0 && ` · ${thread.followUpsSent} follow-up gönderildi`}
        {` · Vade ${fmtDate(item.dueAt)}`}
        {item.ownerName && ` · ${item.ownerName}`}
      </span>
    </div>
  );
}

export function LeadHeading({ item }: { item: FollowUpItem }) {
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <Badge tone={URGENCY_TONES[item.urgency]}>{URGENCY_LABELS[item.urgency]}</Badge>
      <LeadLink id={item.leadId}>{item.name}</LeadLink>
      <span className="text-xs opacity-60">
        {LEAD_KIND_LABELS[item.kind as LeadKind]} · {STAGE_LABELS[item.stage as Stage]}
        {item.contact && item.contact.name !== item.name && ` · ${item.contact.name}`}
      </span>
      {item.priority === "high" && <Badge tone="red">Yüksek öncelik</Badge>}
    </div>
  );
}

/** Reply received / no reply / snooze. */
export function FollowUpActions({ item }: { item: FollowUpItem }) {
  const replyChannel = item.thread.lastOutbound?.channel ?? item.suggestedChannel;
  return (
    <div className="flex flex-wrap items-center gap-1">
      <form action={markReplied}>
        <input type="hidden" name="leadId" value={item.leadId} />
        <input type="hidden" name="channel" value={replyChannel} />
        <SubmitButton variant="secondary" className={smallButton} title={`${channelLabel(replyChannel)} üzerinden gelen cevap olarak kaydedilir`}>
          Dönüş geldi
        </SubmitButton>
      </form>
      {item.thread.ball === "theirs" && item.thread.lastOutbound?.replyStatus === "pending" && (
        <form action={markNoReply}>
          <input type="hidden" name="leadId" value={item.leadId} />
          <SubmitButton variant="ghost" className={smallButton}>
            Cevap yok
          </SubmitButton>
        </form>
      )}
      <form action={snooze} className="flex items-center gap-0.5">
        <input type="hidden" name="leadId" value={item.leadId} />
        <span className="px-1 text-xs opacity-50">Ertele</span>
        {[3, 7, 14].map((d) => (
          <SubmitButton key={d} name="days" value={d} variant="ghost" className={smallButton}>
            {d}g
          </SubmitButton>
        ))}
      </form>
    </div>
  );
}
