// Pure part of the Drive sync: spreadsheet cells → records. No I/O here.
import type { Channel, LeadKind, Stage } from "@/lib/domain/constants";
import { fold } from "@/lib/import/normalize";

export type SheetSource = "sponsors" | "speakers" | "partners";
export type Cell = string | number | boolean | Date | null | undefined;
export type SheetTab = { sheet: string; data: Cell[][] };

export interface SheetContact {
  name: string;
  role: string | null;
  email: string | null;
  phone: string | null;
  telegram: string | null;
  linkedin: string | null;
  x: string | null;
}
export interface SheetRecord {
  key: string;
  kind: LeadKind;
  tab: string;
  row: number;
  name: string;
  status: string;
  stage: Stage;
  category: string | null;
  company: string | null;
  title: string | null;
  website: string | null;
  owner: string | null;
  fields: [header: string, value: string][];
  contacts: SheetContact[];
}

export const SOURCE_KIND: Record<SheetSource, LeadKind> = {
  sponsors: "sponsor",
  speakers: "speaker",
  partners: "partner",
};
const NAME_HEADER: Record<SheetSource, string> = {
  sponsors: "kurum",
  speakers: "konusmaci",
  partners: "topluluk",
};
/** The column that sub-divides a tab, in order of preference. */
export const CATEGORY_HEADERS = [
  "Tür",
  "SPK Durumu",
  "2026 Paketi",
  "Bölge",
  "Nereden",
  "Üniversite",
];

export const NOT_CONTACTED = "Yazılacak";
const STATUS: Record<string, "todo" | "sent" | "talking" | "yes" | "no"> = {
  yazilacak: "todo",
  beklemede: "todo",
  yazildi: "sent",
  hatirlatildi: "sent",
  gorusuluyor: "talking",
  onaylandi: "yes",
  reddetti: "no",
  yazilmayacak: "no",
};
export const statusPhase = (status: string) => STATUS[fold(status)] ?? "todo";

export function stageFor(kind: LeadKind, status: string): Stage {
  const phase = statusPhase(status);
  if (phase === "todo") return "target";
  if (phase === "sent") return "awaiting_reply";
  if (phase === "talking") return "meeting";
  if (phase === "yes")
    return kind === "sponsor" ? "won" : kind === "speaker" ? "confirmed" : "agreed";
  return kind === "speaker" ? "declined" : "lost";
}

const text = (v: Cell) =>
  v == null
    ? ""
    : v instanceof Date
      ? v.toISOString().slice(0, 10)
      : typeof v === "boolean"
        ? v
          ? "Evet"
          : "Hayır"
        : String(v).trim();

type Slot = "email" | "phone" | "telegram" | "linkedin" | "x";
/** Classify one contact cell. Anything unrecognised stays visible in `fields`. */
export function contactValue(
  value: string,
): { slot: Slot | "website"; value: string } | null {
  const email = value.match(/[^\s<>(),;:]+@[^\s<>(),;:]+\.[^\s<>(),;:]+/)?.[0];
  if (email && !/^https?:/i.test(value)) return { slot: "email", value: email };
  if (/^telegram\b/i.test(value)) {
    const user = value.replace(/^telegram\s*:?\s*/i, "");
    return /^@?\w+$/.test(user) ? { slot: "telegram", value: user } : null;
  }
  const url = /^(https?:\/\/|www\.)/i.test(value)
    ? value
    : /^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(value)
      ? "https://" + value
      : null;
  if (url && !/\s/.test(url)) {
    if (/(^|[/.])linkedin\.com\//i.test(url)) return { slot: "linkedin", value: url };
    if (/^(https?:\/\/)?(www\.)?(x|twitter)\.com\//i.test(url)) return { slot: "x", value: url };
    if (/^(https?:\/\/)?t\.me\//i.test(url)) return { slot: "telegram", value: url };
    return { slot: "website", value: url };
  }
  if (/^@\w+$/.test(value)) return { slot: "telegram", value };
  if (/^\+?[\d\s()-]{10,}$/.test(value)) return { slot: "phone", value };
  return null;
}

function buildContacts(get: (header: string) => string) {
  const person = get("İletişim Kişisi");
  const contacts: SheetContact[] = [];
  let website: string | null = null;
  const add = (raw: string, name: string, role: string | null) => {
    const found = contactValue(raw);
    if (!found) return;
    if (found.slot === "website") {
      website ??= found.value;
      return;
    }
    const slot = found.slot;
    let target = contacts.find((c) => !c[slot]);
    if (!target) {
      target = {
        name,
        role,
        email: null,
        phone: null,
        telegram: null,
        linkedin: null,
        x: null,
      };
      contacts.push(target);
    }
    target[slot] = found.value;
  };
  const role = get("Ünvan") || null;
  const main = person || "Genel iletişim";
  for (const h of ["İletişim", "E-posta", "Telefon", "Yedek İletişim"])
    add(get(h), contacts.length ? "Yedek iletişim" : main, contacts.length ? null : role);
  if (person && !contacts.length)
    contacts.push({
      name: person,
      role,
      email: null,
      phone: null,
      telegram: null,
      linkedin: null,
      x: null,
    });
  return { contacts, website };
}

/**
 * Every tab whose header row has the name column and "Durum" is a list, so a new tab added in
 * Drive shows up by itself. Other tabs (archive, messages, legends) are ignored.
 */
export function parseSource(source: SheetSource, tabs: SheetTab[]): SheetRecord[] {
  const kind = SOURCE_KIND[source];
  const records: SheetRecord[] = [];
  const used = new Map<string, number>();
  for (const { sheet, data } of tabs) {
    const headers = (data[0] ?? []).map(text);
    // The list ends at the first empty header; colour legends sit to the right of it.
    const end = headers.indexOf("");
    const columns = end === -1 ? headers : headers.slice(0, end);
    const folded = columns.map(fold);
    if (folded[0] !== NAME_HEADER[source] || !folded.includes("durum")) continue;
    data.slice(1).forEach((cells, i) => {
      const name = text(cells[0]);
      if (!name) return;
      const get = (header: string) => {
        const at = folded.indexOf(fold(header));
        return at === -1 ? "" : text(cells[at]);
      };
      const base = [source, fold(sheet), fold(name) || name].join("|");
      const seen = (used.get(base) ?? 0) + 1;
      used.set(base, seen);
      const status = get("Durum") || NOT_CONTACTED;
      const { contacts, website } = buildContacts(get);
      records.push({
        key: seen === 1 ? base : base + "|" + seen,
        kind,
        tab: sheet,
        row: i + 2,
        name,
        status,
        stage: stageFor(kind, status),
        category: CATEGORY_HEADERS.map(get).find(Boolean) ?? null,
        company: kind === "speaker" ? get("Kurum") || null : null,
        title: kind === "speaker" ? get("Title") || null : null,
        website,
        owner: get("İletişime Geçen") || null,
        fields: columns.map((h, j) => [h, text(cells[j])]),
        contacts,
      });
    });
  }
  return records;
}

export function channelOf(contact: SheetContact | undefined): Channel {
  if (contact?.email) return "email";
  if (contact?.linkedin) return "linkedin";
  if (contact?.telegram) return "telegram";
  if (contact?.x) return "x";
  if (contact?.phone) return "phone";
  return "other";
}
