"use client";

import { useActionState, useState } from "react";
import { saveTemplate } from "@/app/templates/actions";
import { Card, inputClass } from "@/components/ui/primitives";
import { LANGUAGES, LEAD_KIND_LABELS, LEAD_KINDS, TEMPLATE_CHANNELS } from "@/lib/domain/constants";
import { fillTemplate } from "@/lib/format";
import { EVENT_NAME, unfilledPlaceholders } from "./logic";
import { SubmitButton } from "./submit-button";
import { LANGUAGE_LABELS, PURPOSE_LABELS, TEMPLATE_CHANNEL_LABELS } from "./template-labels";

const PLACEHOLDERS: [string, string, string][] = [
  ["name", "Kişinin adı", "Elif"],
  ["company", "Şirket", "Nebula Chain Labs"],
  ["owner", "Sorumlu ekip üyesi", "Ayşe"],
  ["event", "Etkinlik adı", EVENT_NAME],
  ["topic", "Konuşma konusu", "ZK proofs in practice"],
  ["days_since", "Son mesajımızdan beri gün", "6"],
];
const SAMPLE = Object.fromEntries(PLACEHOLDERS.map(([key, , sample]) => [key, sample]));

export interface TemplateDraft {
  id?: number;
  name: string;
  channel: string;
  language: string;
  leadKind: string | null;
  purpose: string;
  subject: string | null;
  body: string;
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs opacity-60">{label}</span>
      {children}
    </label>
  );
}

export function TemplateEditor({ template }: { template: TemplateDraft }) {
  const [state, action] = useActionState(saveTemplate, null);
  // Fully controlled: React resets uncontrolled fields after an action, which would wipe input on a validation error.
  const [form, setForm] = useState({ ...template, leadKind: template.leadKind ?? "", subject: template.subject ?? "" });
  const bind = (key: "name" | "channel" | "language" | "leadKind" | "purpose" | "subject" | "body") => ({
    name: key,
    value: form[key],
    className: inputClass,
    onChange: (e: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: e.target.value })),
  });
  const isEmail = form.channel === "email";
  const preview = fillTemplate(form.body, SAMPLE);
  const unknown = unfilledPlaceholders(preview);

  return (
    <div className="space-y-3">
      <Card>
        <form action={action} className="space-y-3">
          {template.id && <input type="hidden" name="id" value={template.id} />}
          <Field label="Şablon adı">
            <input {...bind("name")} required maxLength={120} />
          </Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Kanal">
              <select {...bind("channel")}>
                {TEMPLATE_CHANNELS.map((c) => (
                  <option key={c} value={c}>{TEMPLATE_CHANNEL_LABELS[c]}</option>
                ))}
              </select>
            </Field>
            <Field label="Dil">
              <select {...bind("language")}>
                {LANGUAGES.map((l) => (
                  <option key={l} value={l}>{LANGUAGE_LABELS[l]}</option>
                ))}
              </select>
            </Field>
            <Field label="Kayıt türü">
              <select {...bind("leadKind")}>
                <option value="">Hepsi</option>
                {LEAD_KINDS.map((k) => (
                  <option key={k} value={k}>{LEAD_KIND_LABELS[k]}</option>
                ))}
              </select>
            </Field>
            <Field label="Amaç">
              <select {...bind("purpose")}>
                {Object.entries(PURPOSE_LABELS).map(([v, l]) => (
                  <option key={v} value={v}>{l}</option>
                ))}
              </select>
            </Field>
          </div>
          {isEmail && (
            <Field label="Konu">
              <input {...bind("subject")} maxLength={300} />
            </Field>
          )}
          <Field label="Metin">
            <textarea {...bind("body")} required rows={isEmail ? 10 : 4} />
          </Field>
          <div className="flex flex-wrap gap-1">
            {PLACEHOLDERS.map(([key, help]) => (
              <button
                key={key}
                type="button"
                title={`${help} (metnin sonuna ekler)`}
                onClick={() => setForm((f) => ({ ...f, body: `${f.body}{{${key}}}` }))}
                className="rounded-md bg-black/5 px-1.5 py-0.5 font-mono text-xs hover:bg-black/10 dark:bg-white/10 dark:hover:bg-white/20"
              >
                {`{{${key}}}`}
              </button>
            ))}
          </div>
          {state?.error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{state.error}</p>}
          <SubmitButton>{template.id ? "Kaydet" : "Şablon oluştur"}</SubmitButton>
        </form>
      </Card>
      <Card>
        <div className="mb-2 text-xs font-medium uppercase tracking-wide opacity-50">Önizleme (örnek veriyle)</div>
        {isEmail && form.subject && <div className="mb-2 text-sm font-semibold">{fillTemplate(form.subject, SAMPLE)}</div>}
        <div className="whitespace-pre-wrap break-words text-sm">{preview || <span className="opacity-50">Metin boş.</span>}</div>
        {unknown.length > 0 && <p className="mt-2 text-xs text-amber-700 dark:text-amber-300">Tanınmayan alanlar: {unknown.map((u) => `{{${u}}}`).join(", ")}</p>}
      </Card>
    </div>
  );
}
