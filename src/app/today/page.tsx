import Link from "next/link";
import {
  closeMeeting,
  completeDeliverable,
  completeTask,
  postponeTask,
} from "@/app/today/actions";
import { parseDue } from "@/components/followups/logic";
import { SubmitButton } from "@/components/followups/submit-button";
import {
  FollowUpActions,
  LeadHeading,
  LeadLink,
  listClass,
  Section,
  smallButton,
  ThreadInfo,
} from "@/components/followups/ui";
import { Badge, EmptyState, PageHeader } from "@/components/ui/primitives";
import { fmtDate } from "@/lib/format";
import {
  getAgenda,
  groupByAssignee,
  type DeliverableItem,
  type FollowUpItem,
  type MeetingItem,
  type TaskItem,
} from "@/lib/queries/followups";

export const metadata = { title: "Bugün · BDays27" };

const safeUrl = (url: string | null) =>
  url && /^https?:\/\//i.test(url) ? url : null;
const time = (iso: string) =>
  parseDue(iso).toLocaleTimeString("tr-TR", {
    hour: "2-digit",
    minute: "2-digit",
  });

function FollowUpList({
  items,
  empty,
}: {
  items: FollowUpItem[];
  empty: string;
}) {
  if (!items.length) return <EmptyState>{empty}</EmptyState>;
  return (
    <ul className={listClass}>
      {items.map((item) => (
        <li
          key={item.leadId}
          className="flex flex-wrap items-center justify-between gap-2 px-3 py-2"
        >
          <div className="min-w-0 space-y-1">
            <LeadHeading item={item} />
            <ThreadInfo item={item} />
          </div>
          <div className="flex flex-wrap items-center gap-1">
            <Link
              href={`/followups?lead=${item.leadId}`}
              className="rounded-md bg-foreground px-2 py-1 text-xs font-medium text-background hover:opacity-90"
            >
              Mesaj yaz
            </Link>
            <FollowUpActions item={item} />
          </div>
        </li>
      ))}
    </ul>
  );
}

function MeetingRow({ m }: { m: MeetingItem }) {
  const link = safeUrl(m.link);
  return (
    <li className="flex flex-wrap items-center gap-2 px-3 py-2 text-sm">
      <Badge tone={m.day === "today" ? "amber" : "blue"}>
        {m.day === "today" ? "Bugün" : "Yarın"} {time(m.scheduledAt)}
      </Badge>
      <span className="font-medium">{m.title}</span>
      <span className="min-w-0 flex-1 truncate text-xs opacity-60">
        <LeadLink id={m.leadId}>{m.leadName}</LeadLink> · {m.durationMin} dk
        {m.attendees && ` · ${m.attendees}`}
        {m.location && ` · ${m.location}`}
      </span>
      {link && (
        <a
          href={link}
          target="_blank"
          rel="noreferrer"
          className="text-xs underline"
        >
          Katıl ↗
        </a>
      )}
      {m.day === "today" && (
        <form action={closeMeeting} className="flex gap-1">
          <input type="hidden" name="id" value={m.id} />
          <SubmitButton
            name="status"
            value="done"
            variant="secondary"
            className={smallButton}
          >
            Yapıldı
          </SubmitButton>
          <SubmitButton
            name="status"
            value="no_show"
            variant="ghost"
            className={smallButton}
          >
            Gelmedi
          </SubmitButton>
          <SubmitButton
            name="status"
            value="cancelled"
            variant="ghost"
            className={smallButton}
            confirmText="Meet iptal edilsin mi?"
          >
            İptal
          </SubmitButton>
        </form>
      )}
    </li>
  );
}

function TaskRow({ t }: { t: TaskItem }) {
  return (
    <li className="flex flex-wrap items-center gap-2 px-3 py-2 text-sm">
      <Badge tone={t.overdue ? "red" : "amber"}>
        {t.overdue ? fmtDate(t.dueDate) : "Bugün"}
      </Badge>
      <span className="min-w-0 flex-1">
        {t.title}
        {t.leadId && t.leadName && (
          <span className="ml-2 text-xs opacity-60">
            <LeadLink id={t.leadId}>{t.leadName}</LeadLink>
          </span>
        )}
      </span>
      {t.priority === "high" && <Badge tone="red">Yüksek</Badge>}
      <form action={completeTask}>
        <input type="hidden" name="id" value={t.id} />
        <SubmitButton variant="secondary" className={smallButton}>
          Tamamlandı
        </SubmitButton>
      </form>
      <form action={postponeTask}>
        <input type="hidden" name="id" value={t.id} />
        <SubmitButton variant="ghost" className={smallButton}>
          Yarına al
        </SubmitButton>
      </form>
    </li>
  );
}

function Deliverables({
  title,
  items,
}: {
  title: string;
  items: DeliverableItem[];
}) {
  return (
    <div>
      <h3 className="mb-1 text-xs font-medium uppercase tracking-wide opacity-50">
        {title}
      </h3>
      {!items.length ? (
        <EmptyState>Geciken yok.</EmptyState>
      ) : (
        <ul className={listClass}>
          {items.map((d) => (
            <li
              key={d.id}
              className="flex items-center gap-2 px-3 py-2 text-sm"
            >
              <div className="min-w-0 flex-1">
                <div>{d.title}</div>
                <div className="text-xs opacity-60">
                  <LeadLink id={d.leadId}>{d.leadName}</LeadLink> ·{" "}
                  {fmtDate(d.dueDate)}
                  {d.ownerName && ` · ${d.ownerName}`}
                </div>
              </div>
              <form action={completeDeliverable}>
                <input type="hidden" name="id" value={d.id} />
                <SubmitButton variant="secondary" className={smallButton}>
                  {d.direction === "from_them" ? "Alındı" : "Gönderildi"}
                </SubmitButton>
              </form>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default async function TodayPage() {
  const now = new Date();
  const { followUps, meetings, tasks, deliverables } = await getAgenda(now);
  const total =
    followUps.overdue.length +
    followUps.today.length +
    meetings.length +
    tasks.length +
    deliverables.length;

  return (
    <div className="max-w-5xl">
      <PageHeader
        title="Bugün"
        subtitle={`${now.toLocaleDateString("tr-TR", { weekday: "long", day: "numeric", month: "long" })} · ${total ? `${total} açık madde` : "her şey yolunda"}`}
        actions={
          <Link href="/followups" className="text-sm underline opacity-70">
            Tüm follow-up kuyruğu →
          </Link>
        }
      />

      {!(process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHAT_ID) &&
        !process.env.RESEND_API_KEY && (
          <p className="mb-4 rounded-md border border-dashed border-black/15 px-3 py-2 text-xs opacity-60 dark:border-white/15">
            Sabah özeti kapalı: Telegram ya da e-posta bildirimi için{" "}
            <code>docs/NOTIFICATIONS.md</code> adımlarını izleyin.
          </p>
        )}

      <Section
        title="Geciken follow-up'lar"
        count={followUps.overdue.length}
        tone="red"
      >
        <FollowUpList
          items={followUps.overdue}
          empty="Geciken follow-up yok."
        />
      </Section>

      <Section
        title="Bugün yapılacak follow-up'lar"
        count={followUps.today.length}
        tone="amber"
      >
        <FollowUpList
          items={followUps.today}
          empty="Bugün vadesi gelen follow-up yok."
        />
      </Section>

      <Section
        title="Meet'ler (bugün ve yarın)"
        count={meetings.length}
        tone="blue"
      >
        {meetings.length ? (
          <ul className={listClass}>
            {meetings.map((m) => (
              <MeetingRow key={m.id} m={m} />
            ))}
          </ul>
        ) : (
          <EmptyState>Bugün ve yarın planlı meet yok.</EmptyState>
        )}
      </Section>

      <Section
        title="Görevler (bugün ve gecikmiş)"
        count={tasks.length}
        tone="amber"
      >
        {tasks.length ? (
          <div className="space-y-3">
            {groupByAssignee(tasks).map(([assignee, list]) => (
              <div key={assignee}>
                <h3 className="mb-1 text-xs font-medium uppercase tracking-wide opacity-50">
                  {assignee} · {list.length}
                </h3>
                <ul className={listClass}>
                  {list.map((t) => (
                    <TaskRow key={t.id} t={t} />
                  ))}
                </ul>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState>Vadesi gelen görev yok.</EmptyState>
        )}
      </Section>

      <Section
        title="Geciken teslimatlar"
        count={deliverables.length}
        tone="red"
      >
        <div className="grid gap-3 lg:grid-cols-2">
          <Deliverables
            title="Onlardan beklenen"
            items={deliverables.filter((d) => d.direction === "from_them")}
          />
          <Deliverables
            title="Bizim göndereceğimiz"
            items={deliverables.filter((d) => d.direction === "from_us")}
          />
        </div>
      </Section>
    </div>
  );
}
