"use client";

import Link from "next/link";
import { useState } from "react";
import { markSent } from "@/app/followups/actions";
import { Button, inputClass } from "@/components/ui/primitives";
import { CHANNEL_LABELS, CHANNELS, LANGUAGES, type Channel, type Language } from "@/lib/domain/constants";
import { fillTemplate } from "@/lib/format";
import { deepLink, templateChannelFor, unfilledPlaceholders, type ContactLite } from "./logic";
import { SubmitButton } from "./submit-button";

export interface ComposerTemplate {
  id: number;
  name: string;
  channel: string;
  language: string;
  leadKind: string | null;
  purpose: string;
  subject: string | null;
  body: string;
}

interface Props {
  leadId: number;
  leadKind: string;
  contact: ContactLite | null;
  available: Channel[];
  suggested: Channel;
  defaultLanguage: Language;
  templates: ComposerTemplate[];
  vars: Record<string, string | number | null>;
}

function matching(templates: ComposerTemplate[], leadKind: string, channel: Channel, language: Language) {
  return templates
    .filter((t) => t.channel === templateChannelFor(channel) && t.language === language && (!t.leadKind || t.leadKind === leadKind))
    .sort((a, b) => Number(b.purpose === "follow_up") - Number(a.purpose === "follow_up") || Number(!!b.leadKind) - Number(!!a.leadKind));
}

export function Composer({ leadId, leadKind, contact, available, suggested, defaultLanguage, templates, vars }: Props) {
  const [channel, setChannel] = useState<Channel>(suggested);
  const [language, setLanguage] = useState<Language>(() =>
    matching(templates, leadKind, suggested, defaultLanguage).length ? defaultLanguage : defaultLanguage === "tr" ? "en" : "tr",
  );
  const [templateId, setTemplateId] = useState<number | null>(null);
  // Manual edits, keyed to the template they were made on so switching templates discards them.
  const [draft, setDraft] = useState<{ key: string; subject: string; body: string } | null>(null);
  const [copied, setCopied] = useState<"ok" | "error" | null>(null);

  const options = matching(templates, leadKind, channel, language);
  const template = options.find((t) => t.id === templateId) ?? options[0];
  const key = `${channel}:${language}:${template?.id ?? "none"}`;
  const filled = { subject: fillTemplate(template?.subject ?? "", vars), body: fillTemplate(template?.body ?? "", vars) };
  const { subject, body } = draft?.key === key ? draft : filled;
  const missing = unfilledPlaceholders(`${subject}\n${body}`);
  const link = deepLink(channel, contact, { subject, body });
  const isEmail = channel === "email";
  const channels = [...new Set([suggested, ...available, ...CHANNELS])];

  async function copy() {
    try {
      await navigator.clipboard.writeText(isEmail && subject ? `${subject}\n\n${body}` : body);
      setCopied("ok");
    } catch {
      setCopied("error");
    }
    setTimeout(() => setCopied(null), 2000);
  }

  return (
    <div className="mt-3 space-y-2">
      <div className="grid gap-2 sm:grid-cols-[1fr_6rem_2fr]">
        <select aria-label="Kanal" className={inputClass} value={channel} onChange={(e) => setChannel(e.target.value as Channel)}>
          {channels.map((c) => (
            <option key={c} value={c}>
              {CHANNEL_LABELS[c]}
              {c === suggested ? " (önerilen)" : ""}
            </option>
          ))}
        </select>
        <select aria-label="Dil" className={inputClass} value={language} onChange={(e) => setLanguage(e.target.value as Language)}>
          {LANGUAGES.map((l) => (
            <option key={l} value={l}>
              {l.toUpperCase()}
            </option>
          ))}
        </select>
        <select aria-label="Şablon" className={inputClass} value={template?.id ?? ""} onChange={(e) => setTemplateId(Number(e.target.value))} disabled={!options.length}>
          {!options.length && <option value="">Uygun şablon yok</option>}
          {options.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
      </div>
      {!options.length && (
        <p className="text-xs opacity-60">
          Bu kanal ve dil için şablon yok. Metni elle yazabilir ya da{" "}
          <Link href="/templates?new=1" className="underline">
            şablon ekleyebilirsin
          </Link>
          .
        </p>
      )}
      {isEmail && <input aria-label="Konu" placeholder="Konu" className={inputClass} value={subject} onChange={(e) => setDraft({ key, body, subject: e.target.value })} />}
      <textarea aria-label="Mesaj" placeholder="Mesaj" rows={isEmail ? 8 : 3} className={inputClass} value={body} onChange={(e) => setDraft({ key, subject, body: e.target.value })} />
      {missing.length > 0 && <p className="text-xs text-amber-700 dark:text-amber-300">Doldurulamayan alanlar: {missing.map((m) => `{{${m}}}`).join(", ")}</p>}

      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="secondary" onClick={copy} disabled={!body}>
          {copied === "ok" ? "Kopyalandı ✓" : copied === "error" ? "Kopyalanamadı" : "Kopyala"}
        </Button>
        {link ? (
          <a
            href={link}
            target={link.startsWith("http") ? "_blank" : undefined}
            rel="noreferrer"
            className="inline-flex items-center rounded-md border border-black/15 px-3 py-1.5 text-sm font-medium hover:bg-black/5 dark:border-white/15 dark:hover:bg-white/5"
          >
            {CHANNEL_LABELS[channel]} aç ↗
          </a>
        ) : (
          <span className="text-xs opacity-50">Kişide {CHANNEL_LABELS[channel]} bilgisi yok</span>
        )}
        {/* Telegram and LinkedIn links cannot carry a prefilled message. */}
        {link && (channel === "telegram" || channel === "linkedin") && <span className="text-xs opacity-50">Önce kopyala, sonra yapıştır</span>}
        <form action={markSent} className="sm:ml-auto">
          <input type="hidden" name="leadId" value={leadId} />
          <input type="hidden" name="channel" value={channel} />
          {contact && <input type="hidden" name="contactId" value={contact.id} />}
          <input type="hidden" name="subject" value={isEmail ? subject.slice(0, 500) : ""} />
          <input type="hidden" name="summary" value={template ? `Follow-up: ${template.name}`.slice(0, 500) : "Follow-up gönderildi"} />
          <SubmitButton>Gönderildi olarak işaretle</SubmitButton>
        </form>
      </div>
    </div>
  );
}
