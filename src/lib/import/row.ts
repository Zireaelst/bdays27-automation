// Pure: one CSV row + column mapping → a typed, validated record.
import {
  LEAD_KIND_LABELS,
  type Channel,
  type Currency,
  type LeadKind,
  type Priority,
  type SponsorTier,
  type SponsorType,
  type Stage,
} from "@/lib/domain/constants";
import type { ImportField } from "./fields";
import {
  fold,
  parseAmount,
  parseChannel,
  parseCurrencyCell,
  parseDate,
  parseKind,
  parsePriority,
  parseSponsorType,
  parseStage,
  parseTags,
  parseTier,
} from "./normalize";

export interface LeadValues {
  company?: string;
  title?: string;
  priority?: Priority;
  sponsorType?: SponsorType;
  ownerId?: number;
  website?: string;
  country?: string;
  source?: string;
  tags?: string[];
  topic?: string;
  notes?: string;
}

export interface ContactValues {
  name?: string;
  role?: string;
  email?: string;
  phone?: string;
  whatsapp?: string;
  telegram?: string;
  linkedin?: string;
  x?: string;
}

export interface ImportRecord {
  kind: LeadKind;
  name: string;
  lead: LeadValues;
  /** Parsed stage; unset when the cell is empty or unrecognised (new leads then start at "target"). */
  stage?: Stage;
  contact?: ContactValues;
  sponsorship?: {
    tier?: SponsorTier;
    proposedAmount?: number;
    currency?: Currency;
  };
  lastContact?: { occurredAt: string; channel: Channel };
}

export type RowResult =
  | { ok: true; record: ImportRecord; warnings: string[] }
  | { ok: false; name: string; error: string };

export interface RowContext {
  mapping: ImportField[];
  defaultKind: LeadKind;
  members: { id: number; name: string }[];
  now?: Date;
}

/** Exact name match first, then a unique first-name match. */
export function findMember(value: string, members: RowContext["members"]) {
  const wanted = fold(value);
  const exact = members.find((m) => fold(m.name) === wanted);
  if (exact) return exact;
  const partial = members.filter((m) => fold(m.name).split(" ")[0] === wanted);
  return partial.length === 1 ? partial[0] : undefined;
}

const defined = <T extends object>(o: T): T | undefined =>
  Object.values(o).some((v) => v !== undefined) ? o : undefined;

export function parseRow(
  cells: string[],
  { mapping, defaultKind, members, now = new Date() }: RowContext,
): RowResult {
  // Several columns may feed one field: notes and tags are combined, otherwise the first value wins.
  const values: Partial<Record<ImportField, string>> = {};
  mapping.forEach((field, i) => {
    const cell = cells[i]?.trim();
    if (field === "ignore" || !cell) return;
    if (!values[field]) values[field] = cell;
    else if (field === "notes") values[field] += `\n${cell}`;
    else if (field === "tags") values[field] += `,${cell}`;
  });
  const v = (f: ImportField) => values[f];
  const warnings: string[] = [];
  function parse<T>(
    field: ImportField,
    parser: (s: string) => T | null | undefined,
    message: string,
  ): T | undefined {
    const raw = v(field);
    if (!raw) return undefined;
    const parsed = parser(raw);
    if (parsed == null) warnings.push(`${message}: "${raw}"`);
    return parsed ?? undefined;
  }

  const name = v("name")?.replace(/\s+/g, " ");
  if (!name) return { ok: false, name: "", error: "Kayıt adı boş" };

  const kind =
    parse(
      "kind",
      parseKind,
      `Bilinmeyen tür, ${LEAD_KIND_LABELS[defaultKind]} kabul edildi`,
    ) ?? defaultKind;
  const stage = parse(
    "stage",
    (s) => parseStage(s, kind),
    "Bilinmeyen aşama (yeni kayıt Hedef olur, mevcut aşama korunur)",
  );
  const lead: LeadValues = {
    company: v("company"),
    title: v("title"),
    priority: parse("priority", parsePriority, "Bilinmeyen öncelik"),
    sponsorType: parse(
      "sponsorType",
      parseSponsorType,
      "Bilinmeyen sponsor türü",
    ),
    ownerId: parse(
      "owner",
      (s) => findMember(s, members)?.id,
      "Ekipte bulunamayan sorumlu",
    ),
    website: v("website"),
    country: v("country"),
    source: v("source"),
    tags: v("tags") ? parseTags(v("tags")!) : undefined,
    topic: v("topic"),
    notes: v("notes"),
  };
  const contact = defined<ContactValues>({
    name: v("contactName"),
    role: v("contactRole"),
    email: v("email"),
    phone: v("phone"),
    whatsapp: v("whatsapp"),
    telegram: v("telegram"),
    linkedin: v("linkedin"),
    x: v("x"),
  });

  let sponsorship = defined({
    tier: parse("tier", parseTier, "Bilinmeyen sponsorluk paketi"),
    proposedAmount: parse("proposedAmount", parseAmount, "Okunamayan tutar"),
    currency: parse("currency", parseCurrencyCell, "Bilinmeyen para birimi"),
  });
  // A currency on its own says nothing about a sponsorship.
  if (
    sponsorship &&
    sponsorship.tier === undefined &&
    sponsorship.proposedAmount === undefined
  )
    sponsorship = undefined;
  if (sponsorship && kind !== "sponsor") {
    warnings.push(
      "Sponsorluk alanları yalnızca sponsor kayıtlarında kullanılır",
    );
    sponsorship = undefined;
  }

  let occurredAt = parse("lastContactedAt", parseDate, "Okunamayan tarih");
  // Date-only values are pinned to noon, so allow up to a day of slack for "today".
  if (occurredAt && Date.parse(occurredAt) > now.getTime() + 86_400_000) {
    warnings.push(
      `Gelecek tarihli son temas yok sayıldı: "${v("lastContactedAt")}"`,
    );
    occurredAt = undefined;
  }
  const channel =
    parse(
      "lastContactChannel",
      parseChannel,
      "Bilinmeyen kanal, Diğer kabul edildi",
    ) ?? (v("lastContactChannel") ? "other" : "email");

  return {
    ok: true,
    warnings,
    record: {
      kind,
      name,
      lead,
      stage,
      contact,
      sponsorship,
      lastContact: occurredAt ? { occurredAt, channel } : undefined,
    },
  };
}
