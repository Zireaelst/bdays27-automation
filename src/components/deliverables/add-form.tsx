"use client";
import { addDeliverableItem } from "@/app/deliverables/actions";
import { ActionForm } from "@/components/ops/action-form";
import { Field, Options } from "@/components/ops/forms";
import { Button, inputClass } from "@/components/ui/primitives";
import { LEAD_KIND_LABELS, type LeadKind } from "@/lib/domain/constants";

export function AddDeliverableForm({ leads, members, direction }: { leads: { id: number; name: string; kind: string }[]; members: { id: number; name: string }[]; direction: "from_them" | "from_us" }) {
  return (
    <ActionForm action={addDeliverableItem} resetOnSave>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Field name="Kayıt">
          <select name="leadId" required className={inputClass} defaultValue="">
            <option value="" disabled>Seçin…</option>
            {leads.map((l) => (
              <option key={l.id} value={l.id}>{l.name} · {LEAD_KIND_LABELS[l.kind as LeadKind]}</option>
            ))}
          </select>
        </Field>
        <Field name="Yön">
          <select name="direction" className={inputClass} defaultValue={direction}>
            <Options labels={{ from_them: "Onlardan beklenen", from_us: "Bizim göndereceğimiz" }} />
          </select>
        </Field>
        <Field name="Başlık">
          <input name="title" required maxLength={300} className={inputClass} />
        </Field>
        <Field name="Son tarih">
          <input name="dueDate" type="date" className={inputClass} />
        </Field>
        <Field name="Sorumlu">
          <select name="ownerId" className={inputClass} defaultValue="">
            <option value="">Atanmamış</option>
            {members.map((m) => (
              <option key={m.id} value={m.id}>{m.name}</option>
            ))}
          </select>
        </Field>
      </div>
      <Button>Ekle</Button>
    </ActionForm>
  );
}
