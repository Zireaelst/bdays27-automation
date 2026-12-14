import { Button, Badge, EmptyState } from "@/components/ui/primitives";
import {
  saveSponsorship,
  addDeliverable,
  setDeliverable,
  addMeeting,
  finishMeeting,
  addTask,
} from "@/app/leads/[id]/actions";
import {
  WORK_STATUS_LABELS,
  type WorkStatus,
  CURRENCIES,
} from "@/lib/domain/constants";
import type { Detail } from "@/lib/queries/leads";
import { fmtDate, fmtDateTime, fmtMoney } from "@/lib/format";
import { ApplyChecklistButton } from "@/components/deliverables/apply-button";
import { pendingTierTemplates } from "@/lib/services/deliverables";
import { Field, Area, Select, Owner, Panel, Disclosure, grid } from "./fields";

const tiers = {
  title: "İsim sponsoru",
  platinum: "Platin",
  gold: "Altın",
  silver: "Gümüş",
  bronze: "Bronz",
  community: "Topluluk",
  custom: "Özel",
};
const payments = {
  none: "Ödeme yok",
  invoiced: "Faturalandı",
  partial: "Kısmi ödeme",
  paid: "Ödendi",
};
const contracts = {
  none: "Sözleşme yok",
  draft: "Taslak",
  sent: "Gönderildi",
  signed: "İmzalandı",
};
const directions = {
  from_them: "Onlardan beklenen",
  from_us: "Bizim göndereceğimiz",
};
const meetingStatuses: Record<string, string> = {
  planned: "Planlandı",
  done: "Tamamlandı",
  cancelled: "İptal edildi",
  no_show: "Katılmadı",
};
const ownerName = (d: Detail, id: number | null) =>
  d.members.find((m) => m.id === id)?.name ?? "Atanmamış";

export async function Sponsorship({ detail: d }: { detail: Detail }) {
  const s = d.sponsorship;
  const pending = (await pendingTierTemplates(d.lead.id)).length;
  return (
    <Panel title="Sponsorluk">
      {s && (
        <div className="grid grid-cols-3 gap-2 text-xs">
          {(
            [
              ["Teklif", s.proposedAmount],
              ["Anlaşılan", s.agreedAmount],
              ["Ödenen", s.paidAmount],
            ] as const
          ).map(([text, amount]) => (
            <div key={text} className="rounded-md bg-current/5 p-2">
              {text}
              <strong className="mt-1 block text-sm">
                {fmtMoney(amount, s.currency)}
              </strong>
            </div>
          ))}
        </div>
      )}
      <Disclosure
        title={
          s ? "Sponsorluk bilgilerini düzenle" : "+ Sponsorluk bilgilerini ekle"
        }
      >
        <form
          action={saveSponsorship.bind(null, d.lead.id)}
          className="space-y-3"
        >
          <div className={grid}>
            <Select
              label="Paket"
              name="tier"
              empty="Seçilmedi"
              options={tiers}
              defaultValue={s?.tier ?? ""}
            />
            <Select
              label="Para birimi"
              name="currency"
              options={Object.fromEntries(CURRENCIES.map((c) => [c, c]))}
              defaultValue={s?.currency ?? "USD"}
            />
            {Object.entries({
              proposedAmount: "Teklif tutarı",
              agreedAmount: "Anlaşılan tutar",
              paidAmount: "Ödenen tutar",
            } as const).map(([name, label]) => (
              <Field
                key={name}
                {...{ name, label }}
                type="number"
                min="0"
                step="any"
                defaultValue={
                  s?.[
                    name as "proposedAmount" | "agreedAmount" | "paidAmount"
                  ] ?? ""
                }
              />
            ))}
            <Select
              name="paymentStatus"
              label="Ödeme durumu"
              options={payments}
              defaultValue={s?.paymentStatus}
            />
            <Select
              name="contractStatus"
              label="Sözleşme durumu"
              options={contracts}
              defaultValue={s?.contractStatus}
            />
            <Area
              name="expectations"
              label="Beklentiler"
              defaultValue={s?.expectations ?? ""}
            />
          </div>
          <Button>Kaydet</Button>
        </form>
      </Disclosure>
      <ApplyChecklistButton
        leadId={d.lead.id}
        tierLabel={
          s?.tier ? (tiers[s.tier as keyof typeof tiers] ?? s.tier) : null
        }
        pending={pending}
      />
    </Panel>
  );
}
export function Deliverables({ detail: d }: { detail: Detail }) {
  return (
    <Panel title="Teslim listesi">
      {Object.entries(directions).map(([dir, label]) => {
        const items = d.items.filter((i) => i.direction === dir);
        return (
          <section className="space-y-2" key={dir}>
            <h3 className="text-sm font-semibold">{label}</h3>
            {!items.length && (
              <p className="text-xs opacity-60">Teslim kalemi yok.</p>
            )}
            {items.map((i) => (
              <div
                key={i.id}
                className="flex flex-wrap items-end justify-between gap-2 border-t border-current/10 py-2"
              >
                <div>
                  <strong className="text-sm">{i.title}</strong>
                  <p className="text-xs opacity-65">
                    {ownerName(d, i.ownerId)} · {fmtDate(i.dueDate)}
                  </p>
                </div>
                <form
                  action={setDeliverable.bind(null, d.lead.id, i.id)}
                  className="flex items-end gap-1"
                >
                  <Select
                    label="Durum"
                    name="status"
                    options={WORK_STATUS_LABELS}
                    defaultValue={i.status}
                  />
                  <Button variant="secondary">Kaydet</Button>
                </form>
              </div>
            ))}
          </section>
        );
      })}
      <Disclosure title="+ Teslim kalemi ekle">
        <form action={addDeliverable.bind(null, d.lead.id)} className={grid}>
          <Field label="Başlık" name="title" required />
          <Select label="Yön" name="direction" options={directions} />
          <Field label="Son tarih" type="date" name="dueDate" />
          <Owner members={d.members} value={d.lead.ownerId} />
          <Button>Ekle</Button>
        </form>
      </Disclosure>
    </Panel>
  );
}
export function Meetings({ detail: d }: { detail: Detail }) {
  return (
    <Panel title="Toplantılar">
      {!d.meetings.length && <EmptyState>Toplantı eklenmemiş.</EmptyState>}
      {d.meetings.map((m) => (
        <div
          key={m.id}
          className="space-y-1 border-b border-current/10 pb-3 text-sm"
        >
          <div className="flex items-center gap-2">
            <strong>{m.title}</strong>
            <Badge>{meetingStatuses[m.status]}</Badge>
          </div>
          <p>
            {fmtDateTime(m.scheduledAt)} · {m.durationMin} dk
          </p>
          {m.attendees && <p>Katılımcılar · {m.attendees}</p>}
          {m.link && /^https?:\/\//i.test(m.link) && (
            <a href={m.link} className="underline">
              Toplantı bağlantısı ↗
            </a>
          )}
          {m.outcome && <p>Sonuç · {m.outcome}</p>}
          {m.status === "planned" && (
            <form
              action={finishMeeting.bind(null, d.lead.id, m.id)}
              className="flex flex-wrap gap-2 items-end"
            >
              <Field
                name="outcome"
                label="Toplantı sonucu"
                required
                maxLength={500}
              />
              <Button variant="secondary">Tamamla</Button>
            </form>
          )}
        </div>
      ))}
      <Disclosure title="+ Toplantı ekle">
        <form action={addMeeting.bind(null, d.lead.id)} className={grid}>
          <Field label="Başlık" name="title" required />
          <Field
            label="Tarih ve saat (İstanbul)"
            type="datetime-local"
            name="scheduledAt"
            required
          />
          <Field
            label="Bağlantı"
            name="link"
            type="url"
            pattern="https?://.+"
          />
          <Field label="Katılımcılar" name="attendees" />
          <Button>Toplantı ekle</Button>
        </form>
      </Disclosure>
    </Panel>
  );
}
export function Tasks({ detail: d }: { detail: Detail }) {
  return (
    <Panel title="Görevler">
      {!d.tasks.length && <EmptyState>Görev eklenmemiş.</EmptyState>}
      {d.tasks.map((t) => (
        <div key={t.id} className="border-b border-current/10 pb-2 text-sm">
          <div className="flex items-center gap-2">
            <strong>{t.title}</strong>
            <Badge>{WORK_STATUS_LABELS[t.status as WorkStatus]}</Badge>
          </div>
          <p className="mt-1 text-xs opacity-65">
            {ownerName(d, t.assigneeId)} · {fmtDate(t.dueDate)}
          </p>
        </div>
      ))}
      <Disclosure title="+ Görev ekle">
        <form action={addTask.bind(null, d.lead.id)} className={grid}>
          <Field label="Başlık" name="title" required />
          <Owner name="assigneeId" members={d.members} value={d.lead.ownerId} />
          <Field label="Son tarih" type="date" name="dueDate" />
          <Button>Görev ekle</Button>
        </form>
      </Disclosure>
    </Panel>
  );
}
