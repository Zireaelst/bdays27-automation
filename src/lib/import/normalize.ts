import {
  CHANNELS,
  CHANNEL_LABELS,
  CURRENCIES,
  LEAD_KINDS,
  LEAD_KIND_LABELS,
  PRIORITIES,
  PRIORITY_LABELS,
  SPONSOR_TIERS,
  SPONSOR_TYPES,
  SPONSOR_TYPE_LABELS,
  STAGE_LABELS,
  stagesFor,
  type Channel,
  type Currency,
  type LeadKind,
  type Priority,
  type SponsorTier,
  type SponsorType,
  type Stage,
} from "@/lib/domain/constants";

/** Case-, accent- and punctuation-insensitive key ("İlk Temas" → "ilk temas", "E-posta" → "e posta"). */
export function fold(value: string) {
  return value
    .replace(/[İIı]/g, "i")
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/** Match a cell against stored keys, their UI labels and extra synonyms. */
function matcher<T extends string>(
  keys: readonly T[],
  labels: Partial<Record<T, string>>,
  synonyms: Record<string, T> = {},
) {
  const table = new Map<string, T>();
  for (const [alias, key] of Object.entries(synonyms))
    table.set(fold(alias), key);
  for (const key of keys) {
    table.set(fold(key), key);
    const label = labels[key];
    if (label) table.set(fold(label), key);
  }
  return (value: string): T | null => table.get(fold(value)) ?? null;
}

export const parseKind = matcher<LeadKind>(LEAD_KINDS, LEAD_KIND_LABELS, {
  speaker: "speaker",
  konuşmacı: "speaker",
  sponsorluk: "sponsor",
  "medya partneri": "media",
  basın: "media",
  press: "media",
  ortak: "partner",
});

export const parsePriority = matcher<Priority>(PRIORITIES, PRIORITY_LABELS, {
  yüksek: "high",
  orta: "medium",
  normal: "medium",
  düşük: "low",
  "1": "high",
  "2": "medium",
  "3": "low",
});

export const parseSponsorType = matcher<SponsorType>(
  SPONSOR_TYPES,
  SPONSOR_TYPE_LABELS,
  {
    nakdi: "cash",
    nakit: "cash",
    para: "cash",
    ürün: "product",
    teknoloji: "product",
    workshop: "workshop",
    bounty: "workshop",
    ayni: "in_kind",
    ikram: "in_kind",
    konaklama: "in_kind",
    ulaşım: "in_kind",
    "in kind": "in_kind",
    medya: "media",
    kariyer: "career",
    yarışma: "career",
    topluluk: "community",
    akademik: "community",
    yatırım: "startup",
    girişim: "startup",
  },
);

export const parseTier = matcher<SponsorTier>(
  SPONSOR_TIERS,
  {},
  {
    altın: "gold",
    gümüş: "silver",
    bronz: "bronze",
    platin: "platinum",
    ana: "title",
  },
);

export const parseChannel = matcher<Channel>(CHANNELS, CHANNEL_LABELS, {
  mail: "email",
  "e mail": "email",
  eposta: "email",
  wa: "whatsapp",
  wp: "whatsapp",
  tg: "telegram",
  twitter: "x",
  telefon: "phone",
  call: "phone",
  "yüz yüze": "in_person",
  "in person": "in_person",
  meeting: "in_person",
});

export const parseCurrency = matcher<Currency>(
  CURRENCIES,
  {},
  { dolar: "USD", euro: "EUR", avro: "EUR", tl: "TRY", lira: "TRY" },
);
export function parseCurrencyCell(value: string): Currency | null {
  const symbol = ({ $: "USD", "€": "EUR", "₺": "TRY" } as const)[
    value.trim() as "$" | "€" | "₺"
  ];
  return symbol ?? parseCurrency(value);
}

/** Accepts stage keys or Turkish labels; null if unknown or not valid for this kind. */
export function parseStage(value: string, kind: LeadKind): Stage | null {
  const stages = stagesFor(kind);
  return matcher<Stage>(stages, STAGE_LABELS)(value);
}

/** "40.000", "40,000", "1.234,56", "$1,234.56", "10k" → number. */
export function parseAmount(value: string): number | null {
  let s = value
    .replace(/(usdt|usdc|usd|eur|try|tl)/gi, "")
    .replace(/[\s$€₺]/g, "");
  let multiplier = 1;
  if (/k$/i.test(s)) {
    multiplier = 1000;
    s = s.slice(0, -1);
  }
  if (!/^\d+([.,]\d+)*$/.test(s)) return null;
  const separators = s.match(/[.,]/g) ?? [];
  if (separators.length) {
    const last = Math.max(s.lastIndexOf("."), s.lastIndexOf(","));
    const decimals = s.length - last - 1;
    const mixed = new Set(separators).size > 1;
    // The last separator is a decimal point unless it groups thousands (exactly 3 digits, one kind).
    const isDecimal = mixed || (separators.length === 1 && decimals !== 3);
    if (!isDecimal && !/^\d{1,3}([.,]\d{3})+$/.test(s)) return null;
    s = isDecimal
      ? `${s.slice(0, last).replace(/[.,]/g, "")}.${s.slice(last + 1)}`
      : s.replace(/[.,]/g, "");
  }
  return Number(s) * multiplier;
}

/**
 * ISO (2026-03-05[ 14:30]) or day-first (05.03.2026, 5/3/2026). Falls back to month-first only
 * when day-first is impossible. Date-only values are pinned to 12:00 UTC.
 */
export function parseDate(value: string): string | null {
  const s = value.trim();
  const iso =
    /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ](\d{1,2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?)?$/.exec(
      s,
    );
  const local =
    /^(\d{1,2})[./-](\d{1,2})[./-](\d{4})(?:[ ,]+(\d{1,2}):(\d{2}))?$/.exec(s);
  let y: number,
    m: number,
    d: number,
    hh: string | undefined,
    mm: string | undefined;
  if (iso) {
    [y, m, d] = [+iso[1], +iso[2], +iso[3]];
    [hh, mm] = [iso[4], iso[5]];
  } else if (local) {
    [d, m, y] = [+local[1], +local[2], +local[3]];
    if (m > 12 && d <= 12) [d, m] = [m, d];
    [hh, mm] = [local[4], local[5]];
  } else return null;

  const date = new Date(Date.UTC(y, m - 1, d, hh ? +hh : 12, mm ? +mm : 0));
  if (
    date.getUTCMonth() !== m - 1 ||
    date.getUTCDate() !== d ||
    (hh && (+hh > 23 || +mm! > 59))
  )
    return null;
  // Full timestamps with an explicit zone are taken literally.
  if (iso?.[7]) return new Date(s.replace(" ", "T")).toISOString();
  return date.toISOString();
}

export function parseTags(value: string) {
  return [
    ...new Set(
      value
        .split(/[,;]/)
        .map((t) => t.trim())
        .filter(Boolean),
    ),
  ];
}

/** Dedupe key for a lead name. */
export const nameKey = (name: string) =>
  fold(name) || name.trim().toLowerCase();
