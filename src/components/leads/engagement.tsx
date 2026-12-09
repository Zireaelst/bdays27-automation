import { Button, Badge, EmptyState } from "@/components/ui/primitives";
import {
  addTouch,
  quickReply,
  noReply,
  saveContact,
  deleteContact,
  setIntervalDays,
  snooze,
} from "@/app/leads/[id]/actions";
import type { Detail } from "@/lib/queries/leads";
import { CHANNEL_LABELS } from "@/lib/domain/constants";
import { followUpUrgency } from "@/lib/domain/followup";
import { fmtDate } from "@/lib/format";
import { Panel, grid, Field, Area, Select, Disclosure } from "./fields";
import { ContactFields } from "./profile";
import { Channels, Urgency } from "./table";

export function Engagement({ detail }: { detail: Detail }) {
  const { lead, people, touches } = detail,
    id = lead.id;
  const last = touches.find((t) => t.direction === "outbound"),
    pending = touches.find(
      (t) => t.direction === "outbound" && t.replyStatus === "pending",
    );
  return (
    <Panel title="Hızlı temas kaydı">
      <form action={addTouch.bind(null, id)} className="space-y-3">
        <div className={grid}>
          <Select
            label="Kanal"
            name="channel"
            options={CHANNEL_LABELS}
            defaultValue={last?.channel}
          />
          <Select
            label="Yön"
            name="direction"
            options={{ outbound: "Biz yazdık", inbound: "Dönüş geldi" }}
          />
          <Select
            label="Kişi"
            name="contactId"
            empty="Belirtilmedi"
            options={Object.fromEntries(people.map((c) => [c.id, c.name]))}
            defaultValue={people[0]?.id}
          />
          <Field
            name="occurredAt"
            label="Tarih (İstanbul, boşsa şimdi)"
            type="datetime-local"
          />
          <Field name="subject" label="Konu" />
          <Area name="summary" label="Özet" />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="isFollowUp" />
            Takip teması mı?
          </label>
          <Button>Teması kaydet</Button>
        </div>
      </form>
      <div className="flex flex-wrap gap-2 border-t border-current/10 pt-3">
        <form action={quickReply.bind(null, id)}>
          <Button variant="secondary" disabled={!last}>
            Dönüş geldi
          </Button>
        </form>
        <form action={noReply.bind(null, id, pending?.id ?? 0)}>
          <Button variant="secondary" disabled={!pending}>
            Cevap yok olarak işaretle
          </Button>
        </form>
      </div>
    </Panel>
  );
}
export function FollowUp({ detail }: { detail: Detail }) {
  const l = detail.lead;
  return (
    <Panel title="Sonraki takip">
      <div className="flex flex-wrap items-center gap-2">
        <strong>{fmtDate(l.nextFollowUpAt)}</strong>
        <Urgency value={followUpUrgency(l.nextFollowUpAt)} />
      </div>
      <form
        action={snooze.bind(null, l.id)}
        className="flex flex-wrap items-center gap-2"
      >
        <span className="text-xs">Ertele</span>
        {[3, 7, 14].map((d) => (
          <Button
            key={d}
            name="days"
            value={d}
            variant="secondary"
            disabled={!l.nextFollowUpAt}
          >
            {d} gün
          </Button>
        ))}
      </form>
      <form
        action={setIntervalDays.bind(null, l.id)}
        className="flex items-end gap-2"
      >
        <Field
          type="number"
          min={1}
          max={3650}
          label="Takip aralığı (gün)"
          name="days"
          placeholder="Varsayılan"
          defaultValue={l.followUpIntervalDays ?? ""}
        />
        <Button variant="secondary">Kaydet</Button>
      </form>
    </Panel>
  );
}
export function People({ detail }: { detail: Detail }) {
  const { lead, people } = detail;
  return (
    <Panel title="Kişiler">
      {!people.length && <EmptyState>Kişi eklenmemiş.</EmptyState>}
      {people.map((c) => (
        <div key={c.id} className="space-y-2 border-b border-current/10 pb-3">
          <div className="flex flex-wrap items-center gap-2">
            <strong className="text-sm">{c.name}</strong>
            {c.isPrimary && <Badge tone="green">Birincil</Badge>}
            <span className="text-sm">{c.role}</span>
            <Channels person={c} />
          </div>
          <Disclosure title="Kişiyi düzenle">
            <form
              action={saveContact.bind(null, lead.id, c.id)}
              className="space-y-3"
            >
              <ContactFields person={c} required />
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  name="isPrimary"
                  defaultChecked={c.isPrimary}
                />
                Birincil kişi
              </label>
              <Button>Kaydet</Button>
            </form>
            <form
              action={deleteContact.bind(null, lead.id, c.id)}
              className="mt-3"
            >
              <Button variant="danger">Bu kişiyi sil</Button>
            </form>
          </Disclosure>
        </div>
      ))}
      <Disclosure title="+ Kişi ekle">
        <form
          action={saveContact.bind(null, lead.id, null)}
          className="space-y-3"
        >
          <ContactFields required />
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              name="isPrimary"
              defaultChecked={!people.length}
            />
            Birincil kişi
          </label>
          <Button>Kişiyi ekle</Button>
        </form>
      </Disclosure>
    </Panel>
  );
}
