// Turns typed names into records, asking "/sec <n>" when the match is not certain.
import { eq } from "drizzle-orm";
import { z } from "zod";
import type { DB } from "@/lib/db";
import { contacts, leads, teamMembers } from "@/lib/db/schema";
import { CHANNELS, LEAD_KIND_LABELS, type LeadKind } from "@/lib/domain/constants";
import { getSetting, setSetting } from "@/lib/services/core";
import { clip, escapeHtml } from "./digest";
import { findMatches, type Candidate } from "./match";
import { createTask, logReply, logSent, snoozeLead } from "./writes";

const PENDING_KEY = "telegram_pending_choice";
export const CHOICE_TTL_MS = 10 * 60 * 1000;
const MAX_OPTIONS = 8;

/** A write that is only missing which record it applies to. */
const actionSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("sent"), channel: z.enum(CHANNELS) }),
  z.object({ type: z.literal("reply"), channel: z.enum(CHANNELS).nullable() }),
  z.object({ type: z.literal("snooze"), days: z.number() }),
  z.object({ type: z.literal("task"), title: z.string(), dueDate: z.string().nullable() }),
]);
export type PendingAction = z.infer<typeof actionSchema>;

const pendingSchema = z.object({ expiresAt: z.number(), options: z.array(z.object({ id: z.number(), action: actionSchema })) });
type Option = z.infer<typeof pendingSchema>["options"][number];

export function execute({ id, action }: Option, db: DB, now: Date): string {
  switch (action.type) {
    case "sent":
      return logSent(id, action.channel, db, now);
    case "reply":
      return logReply(id, action.channel, db, now);
    case "snooze":
      return snoozeLead(id, action.days, db, now);
    case "task":
      return createTask(id, action.title, action.dueDate, db);
  }
}

export const clearPending = (db: DB) => setSetting(PENDING_KEY, "", db);

function ask(question: string, options: (Option & { label: string })[], db: DB, now: Date): string {
  const shown = options.slice(0, MAX_OPTIONS);
  setSetting(PENDING_KEY, JSON.stringify({ expiresAt: now.getTime() + CHOICE_TTL_MS, options: shown.map(({ id, action }) => ({ id, action })) }), db);
  return [
    question,
    ...shown.map((o, i) => `${i + 1}. ${escapeHtml(clip(o.label))}`),
    ...(options.length > shown.length ? [`… ${options.length - shown.length} eşleşme daha var; adı daha uzun yazın.`] : []),
    "\n10 dakika içinde /sec &lt;numara&gt; yazın.",
  ].join("\n");
}

export function choose(n: number, db: DB, now: Date): string {
  let pending: z.infer<typeof pendingSchema> | null = null;
  try {
    pending = pendingSchema.parse(JSON.parse(getSetting(PENDING_KEY, db) || "null"));
  } catch {
    // Empty or unreadable state means there is nothing to choose from.
  }
  if (!pending || now.getTime() > pending.expiresAt) return "Bekleyen bir seçim yok ya da süresi doldu. Komutu tekrar yazın.";
  const option = pending.options[n - 1];
  if (!option) return `1 ile ${pending.options.length} arasında bir numara seçin.`;
  clearPending(db);
  return execute(option, db, now);
}

export function leadCandidates(db: DB) {
  const people = db.select().from(contacts).all();
  return db
    .select()
    .from(leads)
    .where(eq(leads.archived, false))
    .all()
    .map((l) => ({
      id: l.id,
      lead: l,
      names: [l.name, l.company ?? "", ...people.filter((c) => c.leadId === l.id).map((c) => c.name)],
    }));
}

const notFound = (query: string) => `"${escapeHtml(clip(query))}" için kayıt bulunamadı.`;

export function onLead(query: string, action: PendingAction, db: DB, now: Date): string {
  const { matches, confident } = findMatches(query, leadCandidates(db));
  if (!matches.length) return notFound(query);
  if (confident) return execute({ id: matches[0].id, action }, db, now);
  return ask(
    matches.length > 1 ? "Birden fazla kayıt eşleşti:" : "Bunu mu demek istediniz?",
    matches.map((m) => ({ id: m.id, action, label: `${m.lead.name} (${LEAD_KIND_LABELS[m.lead.kind as LeadKind]})` })),
    db,
    now,
  );
}

/** "/gorev Ayşe Yılmaz deck hazırla": find how many leading words name the member. */
export function onTask(words: string[], dueDate: string | null, db: DB, now: Date): string {
  const members: (Candidate & { name: string })[] = db
    .select()
    .from(teamMembers)
    .where(eq(teamMembers.active, true))
    .all()
    .map((m) => ({ id: m.id, name: m.name, names: [m.name] }));

  // Longest prefix first; multi-word prefixes must match whole words so task text is not swallowed.
  for (let k = Math.min(3, words.length - 1); k >= 1; k--) {
    const { matches, score, confident } = findMatches(words.slice(0, k).join(" "), members);
    if (!matches.length || (k > 1 && score < 3)) continue;
    const action: PendingAction = { type: "task", title: words.slice(k).join(" "), dueDate };
    if (confident) return execute({ id: matches[0].id, action }, db, now);
    return ask("Görev kime atansın?", matches.map((m) => ({ id: m.id, action, label: m.name })), db, now);
  }
  return `"${escapeHtml(clip(words[0]))}" adında ekip üyesi yok. Üyeler: ${members.map((m) => escapeHtml(m.name)).join(", ")}`;
}
