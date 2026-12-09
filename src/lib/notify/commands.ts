// Telegram bot commands. Returns HTML replies; sending is the caller's job.
import { desc, eq } from "drizzle-orm";
import { db as defaultDb, type DB } from "@/lib/db";
import { leads, teamMembers, touchpoints } from "@/lib/db/schema";
import { LEAD_KIND_LABELS, STAGE_LABELS, WORK_STATUS_LABELS, type LeadKind, type Stage, type WorkStatus } from "@/lib/domain/constants";
import { fmtDate } from "@/lib/format";
import { getFollowUpQueue, getOpenTasks, groupByAssignee, groupFollowUps } from "@/lib/queries/followups";
import { collectDigestData, daysLate } from "./data";
import { appLink, buildDailyDigest, clip, escapeHtml } from "./digest";
import { channelName } from "./labels";

export const HELP = [
  "<b>Komutlar</b>",
  "/bugun — bugünün özeti",
  "/gecikenler — geciken follow-up'lar",
  "/gorevler — açık görevler (kişi bazında)",
  "/ara &lt;isim&gt; — kayıt bilgisi ve son temas",
].join("\n");

const MAX_ROWS = 30;

function leadLink(id: number, name: string) {
  const href = appLink(process.env.APP_URL, `/leads/${id}`);
  const label = escapeHtml(clip(name));
  return href ? `<a href="${escapeHtml(href)}">${label}</a>` : `<b>${label}</b>`;
}

function overdue(now: Date, db: DB) {
  const items = groupFollowUps(getFollowUpQueue(now, db)).overdue;
  if (!items.length) return "Geciken follow-up yok 👍";
  const lines = items.slice(0, MAX_ROWS).map((i) => {
    const next = i.thread.ball === "ours" ? "cevap sırası bizde" : `öneri: ${channelName(i.suggestedChannel)}`;
    return `• ${leadLink(i.leadId, i.name)} — ${daysLate(i.dueAt, now)} gün, ${escapeHtml(next)}${i.ownerName ? ` (${escapeHtml(i.ownerName)})` : ""}`;
  });
  if (items.length > MAX_ROWS) lines.push(`… ve ${items.length - MAX_ROWS} tane daha`);
  return [`<b>Geciken follow-up'lar (${items.length})</b>`, ...lines].join("\n");
}

function openTasks(db: DB) {
  const tasks = getOpenTasks(db);
  if (!tasks.length) return "Açık görev yok 🎉";
  const out = [`<b>Açık görevler (${tasks.length})</b>`];
  for (const [assignee, list] of groupByAssignee(tasks)) {
    out.push(`\n<b>${escapeHtml(assignee)}</b>`);
    for (const t of list.slice(0, MAX_ROWS)) {
      const status = t.status === "todo" ? "" : ` · ${WORK_STATUS_LABELS[t.status as WorkStatus] ?? t.status}`;
      out.push(`• ${escapeHtml(clip(t.title))}${t.dueDate ? ` — ${fmtDate(t.dueDate)}` : ""}${escapeHtml(status)}`);
    }
    if (list.length > MAX_ROWS) out.push(`… ve ${list.length - MAX_ROWS} tane daha`);
  }
  return out.join("\n");
}

/** Case- and diacritic-insensitive, so "aydin" finds "Aydın". */
export const fold = (s: string) => s.toLocaleLowerCase("tr").replace(/ı/g, "i").normalize("NFD").replace(/\p{M}/gu, "");

function search(query: string, db: DB) {
  const q = fold(query);
  const matches = db
    .select()
    .from(leads)
    .where(eq(leads.archived, false))
    .all()
    .filter((l) => fold(`${l.name} ${l.company ?? ""}`).includes(q));
  if (!matches.length) return `"${escapeHtml(clip(query))}" için kayıt bulunamadı.`;
  const members = new Map(db.select().from(teamMembers).all().map((m) => [m.id, m.name]));
  const cards = matches.slice(0, 5).map((l) => {
    const last = db.select().from(touchpoints).where(eq(touchpoints.leadId, l.id)).orderBy(desc(touchpoints.occurredAt)).get();
    return [
      leadLink(l.id, l.name),
      escapeHtml(`${LEAD_KIND_LABELS[l.kind as LeadKind]} · ${STAGE_LABELS[l.stage as Stage]}${l.ownerId ? ` · ${members.get(l.ownerId)}` : ""}`),
      last
        ? escapeHtml(`Son temas: ${fmtDate(last.occurredAt)}, ${channelName(last.channel)}, ${last.direction === "inbound" ? "gelen" : "giden"}${last.summary ? ` — ${clip(last.summary)}` : ""}`)
        : "Henüz temas yok",
      ...(l.nextFollowUpAt ? [`Sonraki follow-up: ${fmtDate(l.nextFollowUpAt)}`] : []),
    ].join("\n");
  });
  if (matches.length > 5) cards.push(`… ${matches.length - 5} eşleşme daha, aramayı daraltın.`);
  return cards.join("\n\n");
}

export function handleCommand(message: string, { now = new Date(), db = defaultDb }: { now?: Date; db?: DB } = {}): string {
  const [head = "", ...rest] = message.trim().split(/\s+/);
  const command = head.toLowerCase().split("@")[0]; // "/bugun@MyBot" in groups
  const arg = rest.join(" ");
  switch (command) {
    case "/bugun":
      return buildDailyDigest(collectDigestData(now, db)).telegramHtml;
    case "/gecikenler":
      return overdue(now, db);
    case "/gorevler":
      return openTasks(db);
    case "/ara":
      return arg ? search(arg, db) : "Kullanım: /ara &lt;isim&gt;";
    default:
      return HELP;
  }
}
