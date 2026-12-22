import Link from "next/link";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  PageHeader,
} from "@/components/ui/primitives";
import { ActionForm } from "@/components/ops/action-form";
import {
  Disclosure,
  Field,
  fields,
  inputClass,
  type Params,
} from "@/components/ops/forms";
import { displayTime } from "@/components/ops/metrics";
import { allMeetings, leadChoices } from "@/lib/queries/ops";
import { advanceLead, createMeeting, finishMeeting } from "./actions";

const labels: Record<string, string> = {
  planned: "Planlandı",
  done: "Tamamlandı",
  cancelled: "İptal edildi",
  no_show: "Katılmadı",
};
export default async function MeetingsPage({
  searchParams,
}: {
  searchParams: Promise<Params>;
}) {
  const p = await searchParams;
  const past = p.tab === "past",
    now = new Date().toISOString();
  const rows = (await allMeetings()).filter(
    ({ meeting: m }) =>
      past === (m.status !== "planned" || m.scheduledAt < now),
  );
  if (past) rows.reverse();
  const leads = await leadChoices();
  return (
    <>
      <PageHeader title="Toplantılar" />
      <div className="space-y-4">
        <Disclosure title="Toplantı planla" open={!!p.newLead}>
          <ActionForm action={createMeeting} resetOnSave>
            <div className={fields}>
              <Field name="Aday">
                <select
                  name="leadId"
                  required
                  defaultValue={typeof p.newLead === "string" ? p.newLead : ""}
                  className={inputClass}
                >
                  <option value="">Aday seçin</option>
                  {leads
                    .filter((l) => !l.archived)
                    .map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.name}
                      </option>
                    ))}
                </select>
              </Field>
              <Field name="Başlık">
                <input
                  required
                  maxLength={300}
                  className={inputClass}
                  name="title"
                />
              </Field>
              <Field name="Tarih ve saat (İstanbul)">
                <input
                  required
                  className={inputClass}
                  type="datetime-local"
                  name="scheduledAt"
                />
              </Field>
              <Field name="Süre (dakika)">
                <input
                  required
                  className={inputClass}
                  type="number"
                  defaultValue={30}
                  min={1}
                  max={1440}
                  name="durationMin"
                />
              </Field>
              <Field name="Bağlantı">
                <input className={inputClass} type="url" name="link" />
              </Field>
              <Field name="Konum">
                <input className={inputClass} name="location" />
              </Field>
              <Field name="Katılımcılar">
                <input className={inputClass} name="attendees" />
              </Field>
            </div>
            <Button>Planla</Button>
          </ActionForm>
        </Disclosure>
        <nav className="flex gap-4 text-sm" aria-label="Toplantı listesi">
          {[
            [false, "Yaklaşan"],
            [true, "Geçmiş"],
          ].map(([value, title]) => (
            <Link
              key={String(title)}
              aria-current={value === past ? "page" : undefined}
              className={
                value === past ? "border-b-2 pb-1 font-semibold" : "opacity-70"
              }
              href={value ? "/meetings?tab=past" : "/meetings"}
            >
              {title}
            </Link>
          ))}
        </nav>
        {rows.map(({ meeting: m, leadName, stage, archived }) => (
          <Card key={m.id} id={"meeting-" + m.id} className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-semibold">{m.title}</h2>
              <Badge tone={m.status === "done" ? "green" : "neutral"}>
                {labels[m.status]}
              </Badge>
            </div>
            <p className="text-sm">
              {displayTime(m.scheduledAt)} · {m.durationMin} dk ·{" "}
              <Link className="underline" href={"/leads/" + m.leadId}>
                {leadName}
              </Link>
            </p>
            {m.location && <p className="text-sm">Konum · {m.location}</p>}
            {m.attendees && (
              <p className="text-sm">Katılımcılar · {m.attendees}</p>
            )}
            {m.link && /^https?:\/\//i.test(m.link) && (
              <a className="text-sm underline" href={m.link}>
                Toplantıya katıl
              </a>
            )}
            {m.outcome && (
              <p className="text-sm font-medium">Sonuç · {m.outcome}</p>
            )}
            {m.notes && (
              <p className="whitespace-pre-wrap text-sm">{m.notes}</p>
            )}
            {m.status === "planned" && (
              <>
                <Disclosure title="Toplantıyı tamamla">
                  <ActionForm action={finishMeeting}>
                    <input type="hidden" name="id" value={m.id} />
                    <input type="hidden" name="status" value="done" />
                    <Field name="Sonuç">
                      <input required className={inputClass} name="outcome" />
                    </Field>
                    <Field name="Notlar">
                      <textarea className={inputClass} name="notes" />
                    </Field>
                    <Button>Tamamla</Button>
                  </ActionForm>
                </Disclosure>
                <div className="flex gap-2">
                  {["cancelled", "no_show"].map((status) => (
                    <ActionForm key={status} action={finishMeeting}>
                      <input type="hidden" name="id" value={m.id} />
                      <input type="hidden" name="status" value={status} />
                      <Button variant="secondary">
                        {status === "cancelled" ? "İptal et" : "Katılmadı"}
                      </Button>
                    </ActionForm>
                  ))}
                </div>
              </>
            )}
            {m.status === "done" && !archived && (
              <div className="flex flex-wrap items-center gap-3">
                <Link
                  className="text-sm underline"
                  href={"/tasks?newLead=" + m.leadId}
                >
                  Meet sonrası görev ekle
                </Link>
                {[
                  "target",
                  "invited",
                  "first_contact",
                  "awaiting_reply",
                ].includes(stage) && (
                  <ActionForm action={advanceLead}>
                    <input type="hidden" name="id" value={m.id} />
                    <Button variant="secondary">
                      Adayı Meet aşamasına taşı
                    </Button>
                  </ActionForm>
                )}
              </div>
            )}
          </Card>
        ))}
        {!rows.length && (
          <EmptyState>
            {past ? "Geçmiş toplantı yok." : "Yaklaşan toplantı yok."}
          </EmptyState>
        )}
      </div>
    </>
  );
}
