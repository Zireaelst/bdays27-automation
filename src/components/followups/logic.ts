// Pure follow-up helpers. No DB imports: safe for client components and unit tests.
import { CHANNELS, type Channel, type LeadKind, type TemplateChannel } from "@/lib/domain/constants";
import { daysSince, followUpUrgency, type FollowUpUrgency } from "@/lib/domain/followup";

export const EVENT_NAME = "Blockchain Days 2027";

export interface TouchpointLite {
  channel: string;
  direction: string;
  occurredAt: string;
  replyStatus: string;
  isFollowUp: boolean;
}

export interface ContactLite {
  id: number;
  name: string;
  email: string | null;
  phone: string | null;
  whatsapp: string | null;
  telegram: string | null;
  linkedin: string | null;
  x: string | null;
  isPrimary: boolean;
}

/** "ours" = they replied last and we owe an answer; "theirs" = we are waiting on them. */
export type Ball = "ours" | "theirs";

export interface ThreadSummary {
  lastOutbound: TouchpointLite | null;
  lastInbound: TouchpointLite | null;
  daysSinceOutbound: number | null;
  /** Follow-ups sent since their last reply. */
  followUpsSent: number;
  /** Outbound emails since their last reply. */
  unansweredEmails: number;
  ball: Ball;
}

export function summarizeThread(touchpoints: TouchpointLite[], now = new Date()): ThreadSummary {
  const sorted = [...touchpoints].sort((a, b) => b.occurredAt.localeCompare(a.occurredAt));
  const lastOutbound = sorted.find((t) => t.direction === "outbound") ?? null;
  const lastInbound = sorted.find((t) => t.direction === "inbound") ?? null;
  const unanswered = sorted.filter((t) => t.direction === "outbound" && (!lastInbound || t.occurredAt > lastInbound.occurredAt));
  return {
    lastOutbound,
    lastInbound,
    daysSinceOutbound: daysSince(lastOutbound?.occurredAt ?? null, now),
    followUpsSent: unanswered.filter((t) => t.isFollowUp).length,
    unansweredEmails: unanswered.filter((t) => t.channel === "email").length,
    ball: lastInbound && (!lastOutbound || lastInbound.occurredAt > lastOutbound.occurredAt) ? "ours" : "theirs",
  };
}

export function primaryContact<T extends ContactLite>(contacts: T[]): T | null {
  return contacts.find((c) => c.isPrimary) ?? contacts[0] ?? null;
}

/** Channels we can actually reach this contact on. */
export function contactChannels(c: ContactLite | null): Channel[] {
  if (!c) return [];
  const has: Partial<Record<Channel, string | null>> = {
    email: c.email,
    whatsapp: c.whatsapp,
    telegram: c.telegram,
    linkedin: c.linkedin,
    x: c.x,
    phone: c.phone,
  };
  return CHANNELS.filter((ch) => !!has[ch]?.trim());
}

const AFTER_EMAIL: Channel[] = ["whatsapp", "telegram", "linkedin"];

/**
 * Next channel to try:
 * 1. they replied last → answer where they replied
 * 2. 2+ unanswered emails → WhatsApp / Telegram / LinkedIn, if the contact has one
 * 3. otherwise stick with the last outbound channel, falling back to whatever the contact has
 */
export function suggestChannel(thread: ThreadSummary, available: Channel[]): Channel {
  if (thread.ball === "ours" && thread.lastInbound) return thread.lastInbound.channel as Channel;
  if (thread.unansweredEmails >= 2) {
    // Prefer an alternative we have not just tried.
    const alternatives = AFTER_EMAIL.filter((c) => available.includes(c));
    if (alternatives.length) return alternatives[0];
  }
  const last = thread.lastOutbound?.channel as Channel | undefined;
  if (last && last !== "in_person" && last !== "other") return last;
  return available[0] ?? last ?? "email";
}

export const templateChannelFor = (channel: Channel): TemplateChannel => (channel === "email" ? "email" : "short");

const HONORIFICS = /^(dr|prof|doç|doc|mr|mrs|ms|sn|av)\.?$/i;

export function firstName(fullName: string | null | undefined): string {
  const parts = (fullName ?? "").trim().split(/\s+/).filter(Boolean);
  while (parts.length > 1 && HONORIFICS.test(parts[0])) parts.shift();
  return parts[0] ?? "";
}

export interface TemplateVarSource {
  kind: LeadKind | string;
  name: string;
  company: string | null;
  topic: string | null;
  contactName: string | null;
  ownerName: string | null;
  daysSinceOutbound: number | null;
}

export function templateVars(s: TemplateVarSource) {
  return {
    name: firstName(s.contactName ?? (s.kind === "speaker" ? s.name : null)),
    // A speaker lead's name is a person, so their affiliation is the company.
    company: s.kind === "speaker" ? s.company : s.name,
    owner: (s.ownerName ?? "").replace(/\s*\(.*?\)\s*/g, " ").trim(),
    event: EVENT_NAME,
    topic: s.topic,
    days_since: s.daysSinceOutbound,
  };
}

export function unfilledPlaceholders(text: string): string[] {
  return [...new Set([...text.matchAll(/\{\{\s*(\w+)\s*\}\}/g)].map((m) => m[1]))];
}

export function whatsappNumber(raw: string): string | null {
  let digits = raw.replace(/\D/g, "");
  if (digits.startsWith("00")) digits = digits.slice(2);
  // Turkish local format 05xx xxx xx xx
  else if (digits.length === 11 && digits.startsWith("05")) digits = `9${digits}`;
  return digits.length >= 8 ? digits : null;
}

const handle = (raw: string, hosts: RegExp) =>
  raw.trim().replace(/^https?:\/\//i, "").replace(hosts, "").replace(/^@/, "").replace(/[/?#].*$/, "");

/** URL that opens a message to this contact, or null if the channel has no usable address. */
export function deepLink(channel: Channel, contact: ContactLite | null, message: { subject?: string; body: string }): string | null {
  if (!contact) return null;
  switch (channel) {
    case "email": {
      const email = contact.email?.trim();
      if (!email) return null;
      const q = [message.subject ? `subject=${encodeURIComponent(message.subject)}` : null, `body=${encodeURIComponent(message.body)}`].filter(Boolean).join("&");
      return `mailto:${encodeURIComponent(email).replace(/%40/g, "@")}?${q}`;
    }
    case "whatsapp": {
      const n = contact.whatsapp ? whatsappNumber(contact.whatsapp) : null;
      return n ? `https://wa.me/${n}?text=${encodeURIComponent(message.body)}` : null;
    }
    case "telegram": {
      const u = contact.telegram ? handle(contact.telegram, /^(www\.)?(t|telegram)\.me\//i) : "";
      return /^\w{3,}$/.test(u) ? `https://t.me/${u}` : null;
    }
    case "linkedin": {
      const raw = contact.linkedin?.trim();
      if (!raw) return null;
      const path = raw.replace(/^https?:\/\//i, "");
      if (/^([a-z]+\.)?linkedin\.com\//i.test(path)) return `https://${path}`;
      return `https://www.linkedin.com/in/${encodeURIComponent(raw.replace(/^@/, ""))}`;
    }
    case "x": {
      const u = contact.x ? handle(contact.x, /^(www\.)?(x|twitter)\.com\//i) : "";
      return /^\w+$/.test(u) ? `https://x.com/${u}` : null;
    }
    case "phone": {
      const p = contact.phone?.replace(/[^\d+]/g, "");
      return p ? `tel:${p}` : null;
    }
    default:
      return null;
  }
}

/** Parse a stored due value; bare dates mean local midnight, not UTC. */
export function parseDue(value: string): Date {
  return new Date(/^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T00:00:00` : value);
}

export function dueBucket(value: string | null, now = new Date()): FollowUpUrgency {
  return value ? followUpUrgency(parseDue(value).toISOString(), now) : "none";
}

export const URGENCY_LABELS: Record<Exclude<FollowUpUrgency, "none">, string> = {
  overdue: "Gecikmiş",
  today: "Bugün",
  soon: "Yakında",
  later: "İleride",
};

export interface QueueFilters {
  kind?: string;
  owner?: string;
  urgency?: string;
  channel?: string;
}

export function filterQueue<T extends { kind: string; ownerId: number | null; urgency: string; suggestedChannel: string }>(items: T[], f: QueueFilters): T[] {
  return items.filter(
    (i) =>
      (!f.kind || i.kind === f.kind) &&
      (!f.owner || (f.owner === "none" ? i.ownerId == null : String(i.ownerId) === f.owner)) &&
      (!f.urgency || i.urgency === f.urgency) &&
      (!f.channel || i.suggestedChannel === f.channel),
  );
}
