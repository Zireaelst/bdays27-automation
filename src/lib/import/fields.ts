export const IMPORT_FIELDS = [
  "ignore",
  // lead
  "kind",
  "name",
  "company",
  "title",
  "stage",
  "priority",
  "sponsorType",
  "owner",
  "website",
  "country",
  "source",
  "tags",
  "topic",
  "notes",
  // contact
  "contactName",
  "contactRole",
  "email",
  "phone",
  "whatsapp",
  "telegram",
  "linkedin",
  "x",
  // sponsorship
  "tier",
  "proposedAmount",
  "currency",
  // touchpoint
  "lastContactedAt",
  "lastContactChannel",
] as const;
export type ImportField = (typeof IMPORT_FIELDS)[number];

export const FIELD_GROUPS: {
  label: string;
  fields: Exclude<ImportField, "ignore">[];
}[] = [
  {
    label: "Kayıt",
    fields: [
      "kind",
      "name",
      "company",
      "title",
      "stage",
      "priority",
      "sponsorType",
      "owner",
      "website",
      "country",
      "source",
      "tags",
      "topic",
      "notes",
    ],
  },
  {
    label: "İletişim kişisi",
    fields: [
      "contactName",
      "contactRole",
      "email",
      "phone",
      "whatsapp",
      "telegram",
      "linkedin",
      "x",
    ],
  },
  { label: "Sponsorluk", fields: ["tier", "proposedAmount", "currency"] },
  { label: "Son temas", fields: ["lastContactedAt", "lastContactChannel"] },
];

export const FIELD_LABELS: Record<ImportField, string> = {
  ignore: "— Yok say —",
  kind: "Tür",
  name: "Kayıt adı",
  company: "Şirket",
  title: "Unvan",
  stage: "Aşama",
  priority: "Öncelik",
  sponsorType: "Sponsor türü",
  owner: "Sorumlu",
  website: "Web sitesi",
  country: "Ülke",
  source: "Kaynak",
  tags: "Etiketler",
  topic: "Konu",
  notes: "Notlar",
  contactName: "İletişim kişisi",
  contactRole: "Kişinin rolü",
  email: "E-posta",
  phone: "Telefon",
  whatsapp: "WhatsApp",
  telegram: "Telegram",
  linkedin: "LinkedIn",
  x: "X / Twitter",
  tier: "Sponsorluk paketi",
  proposedAmount: "Teklif tutarı",
  currency: "Para birimi",
  lastContactedAt: "Son temas tarihi",
  lastContactChannel: "Son temas kanalı",
};

export const DEDUPE_MODES = ["skip", "fill", "overwrite"] as const;
export type DedupeMode = (typeof DEDUPE_MODES)[number];
export const DEDUPE_MODE_LABELS: Record<DedupeMode, string> = {
  skip: "Atla",
  fill: "Sadece boş alanları doldur",
  overwrite: "Üzerine yaz",
};
