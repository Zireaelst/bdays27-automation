import type { LeadKind } from "@/lib/domain/constants";
import { FIELD_LABELS, IMPORT_FIELDS, type ImportField } from "./fields";
import { fold } from "./normalize";

type Field = Exclude<ImportField, "ignore">;

const SYNONYMS: Record<Field, string[]> = {
  kind: ["tür", "tip", "type", "kind", "kategori", "category"],
  name: [
    "kayıt adı",
    "lead",
    "lead name",
    "organizasyon",
    "organization",
    "kurum",
    "marka",
    "brand",
    "konuşmacı",
    "speaker",
    "sponsor",
  ],
  company: [
    "şirket",
    "şirket adı",
    "firma",
    "firma adı",
    "company",
    "company name",
    "affiliation",
  ],
  title: ["unvan", "ünvan", "title", "job title", "pozisyon", "position"],
  stage: ["aşama", "durum", "stage", "status", "statü"],
  priority: ["öncelik", "priority"],
  sponsorType: [
    "sponsor türü",
    "sponsorluk türü",
    "sponsorluk tipi",
    "destek türü",
    "sponsor type",
    "support type",
  ],
  owner: [
    "sorumlu",
    "owner",
    "sorumlu kişi",
    "assignee",
    "takip eden",
    "ilgilenen",
  ],
  website: ["web sitesi", "website", "web", "site", "url"],
  country: ["ülke", "country"],
  source: ["kaynak", "source"],
  tags: ["etiketler", "etiket", "tags", "tag"],
  topic: ["konu", "topic", "sunum konusu", "talk", "talk title"],
  notes: ["notlar", "not", "notes", "note", "açıklama", "yorum", "comments"],
  contactName: [
    "iletişim kişisi",
    "contact",
    "contact name",
    "contact person",
    "yetkili",
    "yetkili kişi",
    "kişi",
    "muhatap",
  ],
  contactRole: ["kişinin rolü", "rol", "role", "contact role", "görev"],
  email: [
    "e posta",
    "eposta",
    "email",
    "e mail",
    "mail",
    "mail adresi",
    "email address",
    "e posta adresi",
  ],
  phone: [
    "telefon",
    "tel",
    "phone",
    "gsm",
    "cep",
    "phone number",
    "telefon numarası",
  ],
  whatsapp: ["whatsapp", "wa", "wp"],
  telegram: ["telegram", "tg"],
  linkedin: ["linkedin", "linkedin url"],
  x: ["x", "twitter", "x twitter"],
  tier: ["sponsorluk paketi", "paket", "tier", "package", "sponsorship tier"],
  proposedAmount: [
    "teklif tutarı",
    "teklif",
    "tutar",
    "miktar",
    "bütçe",
    "amount",
    "proposed amount",
    "budget",
  ],
  currency: ["para birimi", "döviz", "currency"],
  lastContactedAt: [
    "son temas tarihi",
    "son temas",
    "son iletişim",
    "son iletişim tarihi",
    "last contacted",
    "last contacted at",
    "last contact",
    "last contact date",
  ],
  lastContactChannel: [
    "son temas kanalı",
    "kanal",
    "channel",
    "son iletişim kanalı",
    "last contact channel",
  ],
};

/** Headers that may mean either the lead's name or a person at the company. */
const AMBIGUOUS_NAME = [
  "ad",
  "adı",
  "isim",
  "name",
  "ad soyad",
  "adı soyadı",
  "isim soyisim",
  "full name",
].map(fold);

const LOOKUP = new Map<string, Field>();
for (const field of IMPORT_FIELDS) {
  if (field === "ignore") continue;
  for (const alias of [field, FIELD_LABELS[field], ...SYNONYMS[field]])
    LOOKUP.set(fold(alias), field);
}

/** One field per column; each field is used at most once (first column wins). */
export function guessMapping(
  headers: string[],
  defaultKind: LeadKind,
): ImportField[] {
  const used = new Set<ImportField>();
  const mapping: ImportField[] = headers.map((header) => {
    const field = LOOKUP.get(fold(header));
    if (!field || used.has(field)) return "ignore";
    used.add(field);
    return field;
  });
  const ambiguous = headers.findIndex(
    (h, i) => mapping[i] === "ignore" && AMBIGUOUS_NAME.includes(fold(h)),
  );
  const company = mapping.indexOf("company");

  if (!used.has("name")) {
    if (company >= 0 && ambiguous >= 0 && defaultKind !== "speaker") {
      // "Firma | İsim": the company is the lead, the person is its contact.
      mapping[company] = "name";
      if (!used.has("contactName")) mapping[ambiguous] = "contactName";
    } else if (ambiguous >= 0) mapping[ambiguous] = "name";
    else if (company >= 0) mapping[company] = "name";
    else if (used.has("contactName") && defaultKind === "speaker")
      mapping[mapping.indexOf("contactName")] = "name";
  } else if (ambiguous >= 0 && !used.has("contactName")) {
    mapping[ambiguous] = "contactName";
  }
  return mapping;
}

/** Reuse a saved header → field mapping where headers match; guess the rest. */
export function applySavedMapping(
  headers: string[],
  defaultKind: LeadKind,
  saved: Record<string, ImportField>,
): ImportField[] {
  const guessed = guessMapping(headers, defaultKind);
  const remembered = headers.map((h) => saved[fold(h)]);
  const taken = new Set<ImportField>(
    remembered.filter((f) => f && f !== "ignore"),
  );
  return headers.map(
    (_, i) => remembered[i] ?? (taken.has(guessed[i]) ? "ignore" : guessed[i]),
  );
}

export function toSavedMapping(
  headers: string[],
  mapping: ImportField[],
): Record<string, ImportField> {
  return Object.fromEntries(
    headers.map((h, i) => [fold(h), mapping[i] ?? "ignore"]),
  );
}
