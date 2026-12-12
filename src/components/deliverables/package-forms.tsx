"use client";
import { addTemplate, updateTemplate } from "@/app/sponsorships/packages/actions";
import { ActionForm } from "@/components/ops/action-form";
import { Options } from "@/components/ops/forms";
import { Button, inputClass } from "@/components/ui/primitives";

const dirs = { from_them: "Onlardan beklenen", from_us: "Bizim göndereceğimiz" };
const cell = inputClass + " !w-auto";

function Fields({ d }: { d?: { direction: string; title: string; daysBeforeEvent: number | null } }) {
  return (
    <div className="flex flex-wrap items-end gap-2">
      <select name="direction" aria-label="Yön" className={cell} defaultValue={d?.direction ?? "from_them"}>
        <Options labels={dirs} />
      </select>
      <input name="title" aria-label="Başlık" required maxLength={300} placeholder="Başlık" className={cell + " min-w-[12rem] flex-1"} defaultValue={d?.title} />
      <input name="daysBeforeEvent" aria-label="Etkinlikten kaç gün önce" type="number" min={0} max={3650} placeholder="Gün önce" title="Etkinlikten kaç gün önce (boş = tarihsiz)" className={cell + " !w-28"} defaultValue={d?.daysBeforeEvent ?? ""} />
    </div>
  );
}

export function EditTemplateForm({ item }: { item: { id: number; direction: string; title: string; daysBeforeEvent: number | null } }) {
  return (
    <ActionForm action={updateTemplate.bind(null, item.id)} className="flex-1">
      <div className="flex flex-wrap items-end gap-2">
        <Fields d={item} />
        <Button variant="secondary">Kaydet</Button>
      </div>
    </ActionForm>
  );
}

export function AddTemplateForm({ tier }: { tier: string }) {
  return (
    <ActionForm action={addTemplate.bind(null, tier)} resetOnSave className="mt-3">
      <div className="flex flex-wrap items-end gap-2">
        <Fields />
        <Button>Ekle</Button>
      </div>
    </ActionForm>
  );
}
