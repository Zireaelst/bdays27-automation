import Link from "next/link";
import { markNoReply } from "@/app/followups/actions";
import { Composer } from "@/components/followups/composer";
import {
  filterQueue,
  templateVars,
  URGENCY_LABELS,
  type QueueFilters,
} from "@/components/followups/logic";
import { SubmitButton } from "@/components/followups/submit-button";
import {
  channelLabel,
  FollowUpActions,
  LeadHeading,
  LeadLink,
  listClass,
  Section,
  smallButton,
  ThreadInfo,
} from "@/components/followups/ui";
import {
  Badge,
  Button,
  EmptyState,
  inputClass,
  PageHeader,
} from "@/components/ui/primitives";
import {
  CHANNEL_LABELS,
  CHANNELS,
  LEAD_KIND_LABELS,
  LEAD_KINDS,
  type Language,
} from "@/lib/domain/constants";
import {
  DEFAULT_NO_REPLY_DAYS,
  getFollowUpQueue,
  getMembers,
  getTemplates,
  getUnanswered,
  type FollowUpItem,
} from "@/lib/queries/followups";

export const metadata = { title: "Follow-up'lar · BDays27" };

const one = (v: string | string[] | undefined) =>
  (Array.isArray(v) ? v[0] : v) || undefined;

/** Contacts carry no language field, so guess from Turkish signals. */
function guessLanguage(i: FollowUpItem): Language {
  const turkish =
    /^(tr|türkiye|turkey|turkiye)$/i.test(i.country ?? "") ||
    /^(\+90|0090|05)/.test(i.contact?.whatsapp ?? i.contact?.phone ?? "") ||
    /[çğışİ]/.test(i.contact?.name ?? "");
  return turkish ? "tr" : "en";
}

export default async function FollowUpsPage({
  searchParams,
}: PageProps<"/followups">) {
  const sp = await searchParams;
  const filters: QueueFilters = {
    kind: one(sp.kind),
    owner: one(sp.owner),
    urgency: one(sp.urgency),
    channel: one(sp.channel),
  };
  const openLead = Number(one(sp.lead)) || null;
  const noReplyDays = Math.max(
    1,
    Math.min(365, Number(one(sp.days)) || DEFAULT_NO_REPLY_DAYS),
  );

  const now = new Date();
  const queue = await getFollowUpQueue(now);
  const filtered = filterQueue(queue, filters);
  // A deep-linked lead (from /today or Telegram) goes first so its composer is in view.
  const items = openLead
    ? [...filtered].sort(
        (a, b) => Number(b.leadId === openLead) - Number(a.leadId === openLead),
      )
    : filtered;
  const members = await getMembers();
  const templates = await getTemplates();
  const unanswered = await getUnanswered(noReplyDays, now);
  const hasFilters = Object.values(filters).some(Boolean);
  const count = (u: string) => queue.filter((i) => i.urgency === u).length;

  return (
    <div className="max-w-5xl">
      <PageHeader
        title="Follow-up'lar"
        subtitle={`${count("overdue")} gecikmiş · ${count("today")} bugün · ${count("soon")} yakında · toplam ${queue.length}`}
      />

      <form
        className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-[repeat(4,minmax(0,1fr))_auto_auto]"
        action="/followups"
      >
        <select
          name="urgency"
          aria-label="Aciliyet"
          defaultValue={filters.urgency ?? ""}
          key={`u${filters.urgency}`}
          className={inputClass}
        >
          <option value="">Tüm aciliyetler</option>
          {Object.entries(URGENCY_LABELS).map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </select>
        <select
          name="kind"
          aria-label="Tür"
          defaultValue={filters.kind ?? ""}
          key={`k${filters.kind}`}
          className={inputClass}
        >
          <option value="">Tüm türler</option>
          {LEAD_KINDS.map((k) => (
            <option key={k} value={k}>
              {LEAD_KIND_LABELS[k]}
            </option>
          ))}
        </select>
        <select
          name="owner"
          aria-label="Sorumlu"
          defaultValue={filters.owner ?? ""}
          key={`o${filters.owner}`}
          className={inputClass}
        >
          <option value="">Tüm sorumlular</option>
          {members.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
          <option value="none">Atanmamış</option>
        </select>
        <select
          name="channel"
          aria-label="Önerilen kanal"
          defaultValue={filters.channel ?? ""}
          key={`c${filters.channel}`}
          className={inputClass}
        >
          <option value="">Tüm kanallar</option>
          {CHANNELS.map((c) => (
            <option key={c} value={c}>
              {CHANNEL_LABELS[c]}
            </option>
          ))}
        </select>
        <Button type="submit" variant="secondary">
          Filtrele
        </Button>
        {hasFilters && (
          <Link
            href="/followups"
            className="self-center text-sm underline opacity-70"
          >
            Temizle
          </Link>
        )}
      </form>

      {items.length === 0 ? (
        <EmptyState>
          {hasFilters
            ? "Bu filtrelere uyan follow-up yok."
            : "Bekleyen follow-up yok. 🎉"}
        </EmptyState>
      ) : (
        <ul className="space-y-2">
          {items.map((item) => (
            <li
              key={item.leadId}
              className="rounded-xl border border-black/10 bg-white/60 p-3 dark:border-white/10 dark:bg-white/[0.03]"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0 space-y-1">
                  <LeadHeading item={item} />
                  <ThreadInfo item={item} />
                </div>
                <FollowUpActions item={item} />
              </div>
              <details className="mt-2" open={item.leadId === openLead}>
                <summary className="cursor-pointer text-sm opacity-80 hover:opacity-100">
                  Mesaj hazırla · önerilen:{" "}
                  <Badge tone="blue">
                    {channelLabel(item.suggestedChannel)}
                  </Badge>
                  {item.thread.unansweredEmails >= 2 &&
                    item.suggestedChannel !== "email" && (
                      <span className="ml-2 text-xs opacity-60">
                        {item.thread.unansweredEmails} e-posta cevapsız
                      </span>
                    )}
                </summary>
                <Composer
                  // Remount after a new message so the suggestion and draft reset.
                  key={`${item.leadId}:${item.thread.lastOutbound?.occurredAt}`}
                  leadId={item.leadId}
                  leadKind={item.kind}
                  contact={item.contact}
                  available={item.channels}
                  suggested={item.suggestedChannel}
                  defaultLanguage={guessLanguage(item)}
                  templates={templates}
                  vars={templateVars({
                    kind: item.kind,
                    name: item.name,
                    company: item.company,
                    topic: item.topic,
                    contactName: item.contact?.name ?? null,
                    ownerName: item.ownerName,
                    daysSinceOutbound: item.thread.daysSinceOutbound,
                  })}
                />
              </details>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-8" id="cevapsiz">
        <Section
          title={`Cevapsız kalanlar (${noReplyDays} günden eski)`}
          count={unanswered.length}
          tone="amber"
          action={
            <span className="flex gap-2">
              {[3, 7, 14, 30].map((d) => (
                <Link
                  key={d}
                  href={{
                    pathname: "/followups",
                    query: { ...sp, days: d },
                    hash: "cevapsiz",
                  }}
                  className={
                    d === noReplyDays
                      ? "font-semibold underline"
                      : "opacity-60 hover:underline"
                  }
                >
                  {d}g
                </Link>
              ))}
            </span>
          }
        >
          {unanswered.length === 0 ? (
            <EmptyState>Bu süreden uzun cevap bekleyen mesaj yok.</EmptyState>
          ) : (
            <ul className={listClass}>
              {unanswered.map((u) => (
                <li
                  key={u.touchpointId}
                  className="flex flex-wrap items-center gap-2 px-3 py-2 text-sm"
                >
                  <LeadLink id={u.leadId}>{u.leadName}</LeadLink>
                  <span className="min-w-0 flex-1 truncate text-xs opacity-60">
                    {channelLabel(u.channel)} · {u.subject ?? u.summary ?? "—"}
                    {u.ownerName && ` · ${u.ownerName}`}
                  </span>
                  <Badge tone="amber">{u.days} gün</Badge>
                  <form action={markNoReply}>
                    <input type="hidden" name="leadId" value={u.leadId} />
                    <SubmitButton variant="ghost" className={smallButton}>
                      Cevap yok
                    </SubmitButton>
                  </form>
                </li>
              ))}
            </ul>
          )}
        </Section>
      </div>
    </div>
  );
}
