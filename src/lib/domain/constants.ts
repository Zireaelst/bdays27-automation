// Shared enums and pipeline definitions. Single source of truth for UI + DB.
// UI labels are Turkish; stored values are stable English keys.

export const LEAD_KINDS = ["sponsor", "speaker", "partner", "media"] as const;
export type LeadKind = (typeof LEAD_KINDS)[number];

export const LEAD_KIND_LABELS: Record<LeadKind, string> = {
  sponsor: "Sponsor",
  speaker: "Konuşmacı",
  partner: "Partner",
  media: "Medya",
};

export const SPONSOR_STAGES = [
  "target",
  "first_contact",
  "awaiting_reply",
  "meeting",
  "proposal_sent",
  "negotiation",
  "won",
  "lost",
] as const;

export const SPEAKER_STAGES = [
  "target",
  "invited",
  "awaiting_reply",
  "meeting",
  "confirmed",
  "content_received",
  "logistics",
  "finalized",
  "declined",
] as const;

export const GENERIC_STAGES = [
  "target",
  "first_contact",
  "awaiting_reply",
  "meeting",
  "agreed",
  "lost",
] as const;

export type Stage =
  | (typeof SPONSOR_STAGES)[number]
  | (typeof SPEAKER_STAGES)[number]
  | (typeof GENERIC_STAGES)[number];

export const STAGE_LABELS: Record<Stage, string> = {
  target: "Hedef",
  first_contact: "İlk temas",
  invited: "Davet edildi",
  awaiting_reply: "Dönüş bekleniyor",
  meeting: "Meet",
  proposal_sent: "Teklif gönderildi",
  negotiation: "Müzakere",
  won: "Kazanıldı",
  lost: "Kaybedildi",
  confirmed: "Onaylandı",
  content_received: "İçerik alındı",
  logistics: "Lojistik",
  finalized: "Kesinleşti",
  declined: "Reddetti",
  agreed: "Anlaşıldı",
};

export function stagesFor(kind: LeadKind): readonly Stage[] {
  if (kind === "sponsor") return SPONSOR_STAGES;
  if (kind === "speaker") return SPEAKER_STAGES;
  return GENERIC_STAGES;
}

/** Stages where the lead is closed (no follow-ups generated). */
export const CLOSED_STAGES: readonly Stage[] = [
  "won",
  "lost",
  "finalized",
  "declined",
  "agreed",
];
/** Stages counting as a positive outcome. */
export const WON_STAGES: readonly Stage[] = [
  "won",
  "confirmed",
  "content_received",
  "logistics",
  "finalized",
  "agreed",
];
/** Stages meaning "we have not contacted them yet". */
export const NOT_CONTACTED_STAGES: readonly Stage[] = ["target"];

export const CHANNELS = [
  "email",
  "whatsapp",
  "telegram",
  "linkedin",
  "x",
  "phone",
  "in_person",
  "other",
] as const;
export type Channel = (typeof CHANNELS)[number];
export const CHANNEL_LABELS: Record<Channel, string> = {
  email: "E-posta",
  whatsapp: "WhatsApp",
  telegram: "Telegram",
  linkedin: "LinkedIn",
  x: "X / Twitter",
  phone: "Telefon",
  in_person: "Yüz yüze",
  other: "Diğer",
};

export const DIRECTIONS = ["outbound", "inbound"] as const;
export type Direction = (typeof DIRECTIONS)[number];

/** Reply status of an outbound touchpoint. Inbound touchpoints use "n/a". */
export const REPLY_STATUSES = [
  "pending",
  "replied",
  "no_reply",
  "n/a",
] as const;
export type ReplyStatus = (typeof REPLY_STATUSES)[number];

export const PRIORITIES = ["low", "medium", "high"] as const;
export type Priority = (typeof PRIORITIES)[number];
export const PRIORITY_LABELS: Record<Priority, string> = {
  low: "Düşük",
  medium: "Orta",
  high: "Yüksek",
};

export const SPONSOR_TIERS = [
  "title",
  "platinum",
  "gold",
  "silver",
  "bronze",
  "community",
  "custom",
] as const;
export type SponsorTier = (typeof SPONSOR_TIERS)[number];

export const CURRENCIES = ["USD", "EUR", "TRY", "USDT", "USDC"] as const;
export type Currency = (typeof CURRENCIES)[number];

export const PAYMENT_STATUSES = [
  "none",
  "invoiced",
  "partial",
  "paid",
] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const CONTRACT_STATUSES = ["none", "draft", "sent", "signed"] as const;
export type ContractStatus = (typeof CONTRACT_STATUSES)[number];

/** from_them = they owe us (logo, bio...), from_us = we owe them (deck, contract, invoice...). */
export const DELIVERABLE_DIRECTIONS = ["from_them", "from_us"] as const;
export type DeliverableDirection = (typeof DELIVERABLE_DIRECTIONS)[number];

export const WORK_STATUSES = ["todo", "doing", "done", "blocked"] as const;
export type WorkStatus = (typeof WORK_STATUSES)[number];
export const WORK_STATUS_LABELS: Record<WorkStatus, string> = {
  todo: "Yapılacak",
  doing: "Devam ediyor",
  done: "Tamamlandı",
  blocked: "Bloke",
};

export const MEETING_STATUSES = [
  "planned",
  "done",
  "cancelled",
  "no_show",
] as const;
export type MeetingStatus = (typeof MEETING_STATUSES)[number];

export const TEMPLATE_CHANNELS = ["email", "short"] as const; // short = WA/TG/DM
export type TemplateChannel = (typeof TEMPLATE_CHANNELS)[number];
export const LANGUAGES = ["tr", "en"] as const;
export type Language = (typeof LANGUAGES)[number];

/** Settings keys stored in the `settings` table. */
export const SETTING_KEYS = {
  sponsorBudgetTarget: "sponsor_budget_target", // number, in baseCurrency
  baseCurrency: "base_currency", // Currency
  defaultFollowUpDays: "default_follow_up_days", // number, default 5
  speakerTarget: "speaker_target", // number
  sponsorTarget: "sponsor_target", // number
  eventDate: "event_date", // ISO date
  fxRates: "fx_rates", // JSON { "EUR": 1.08, ... } → multiplier to baseCurrency
} as const;

export const SESSION_FORMATS = [
  "keynote",
  "talk",
  "panel",
  "fireside",
  "workshop",
  "other",
] as const;
export type SessionFormat = (typeof SESSION_FORMATS)[number];
export const SESSION_FORMAT_LABELS: Record<SessionFormat, string> = {
  keynote: "Keynote",
  talk: "Konuşma",
  panel: "Panel",
  fireside: "Fireside chat",
  workshop: "Workshop",
  other: "Diğer",
};

export const SESSION_STATUSES = ["draft", "confirmed", "cancelled"] as const;
export type SessionStatus = (typeof SESSION_STATUSES)[number];
export const SESSION_STATUS_LABELS: Record<SessionStatus, string> = {
  draft: "Taslak",
  confirmed: "Kesin",
  cancelled: "İptal",
};

export const SESSION_ROLES = ["speaker", "moderator"] as const;
export type SessionRole = (typeof SESSION_ROLES)[number];
export const SESSION_ROLE_LABELS: Record<SessionRole, string> = {
  speaker: "Konuşmacı",
  moderator: "Moderatör",
};

export const COVERAGE_PARTIES = ["tbd", "us", "them", "shared"] as const;
export type CoverageParty = (typeof COVERAGE_PARTIES)[number];
export const COVERAGE_LABELS: Record<CoverageParty, string> = {
  tbd: "Belirsiz",
  us: "Biz",
  them: "Kendisi",
  shared: "Ortak",
};

export const SPONSOR_TIER_LABELS: Record<SponsorTier, string> = {
  title: "Title",
  platinum: "Platinum",
  gold: "Gold",
  silver: "Silver",
  bronze: "Bronze",
  community: "Community",
  custom: "Özel",
};

/** What kind of support a sponsor gives (independent of the package tier). */
export const SPONSOR_TYPES = [
  "cash",
  "product",
  "workshop",
  "in_kind",
  "media",
  "career",
  "community",
  "startup",
] as const;
export type SponsorType = (typeof SPONSOR_TYPES)[number];
export const SPONSOR_TYPE_LABELS: Record<SponsorType, string> = {
  cash: "Nakdi sponsor",
  product: "Ürün / teknoloji",
  workshop: "Workshop / bounty",
  in_kind: "Ayni (ikram, konaklama, ulaşım)",
  media: "Medya",
  career: "Kariyer / yarışma",
  community: "Topluluk / akademik",
  startup: "Yatırım / girişim",
};
