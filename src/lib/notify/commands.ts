// Telegram bot commands. Returns HTML replies; sending is the caller's job.
import { desc, eq } from "drizzle-orm";
import { db as defaultDb, type DB } from "@/lib/db";
import { teamMembers, touchpoints } from "@/lib/db/schema";
import { LEAD_KIND_LABELS, STAGE_LABELS, WORK_STATUS_LABELS, type LeadKind, type Stage, type WorkStatus } from "@/lib/domain/constants";
import { fmtDate } from "@/lib/format";
import { getFollowUpQueue, getOpenTasks, groupByAssignee, groupFollowUps } from "@/lib/queries/followups";
import { collectDigestData, daysLate } from "./data";
import { buildDailyDigest, clip, escapeHtml } from "./digest";
import { followUpKeyboard } from "./followup-buttons";
import { channelName } from "./labels";
import { findMatches } from "./match";
import { parseCommand, type Command } from "./parse";
import { leadLink, type Reply } from "./reply";
import { choose, clearPending, leadCandidates, onLead, onTask } from "./resolve";
import { completeTask } from "./writes";

export const HELP = [
  "<b>Bakış</b>",
  "/bugun — bugünün özeti",
  "/gecikenler — geciken follow-up'lar (düğmelerle)",
  "/gorevler — açık görevler (kişi bazında)",
  "/ara &lt;isim&gt; — kayıt bilgisi ve son temas",
  "",
  "<b>Kayıt</b>",
  "/yazdim &lt;isim&gt; &lt;kanal&gt; — mesaj gönderdim",
  "/donus &lt;isim&gt; [kanal] — dönüş geldi",
  "/ertele &lt;isim&gt; &lt;gün&gt; — follow-up'ı ertele",
  "/gorev &lt;üye&gt; &lt;metin&gt; [YYYY-MM-DD] — görev ata",
  "/tamam &lt;görev no&gt; — görevi tamamla",
  "/sec &lt;numara&gt; — listeden seç",
  "/yardim — bu liste",
  "",
  "Kanallar: mail/e-posta, wa/whatsapp, tg/telegram, li/linkedin, x, tel",
].join("\n");

const MAX_ROWS = 30;
/** Each overdue item is its own message (that is what carries the buttons). */
const MAX_CARDS = 10;

function overdue(now: Date, db: DB): Reply[] {
  const items = groupFollowUps(getFollowUpQueue(now, db)).overdue;
  if (!items.length) return [{ text: "Geciken follow-up yok 👍" }];
  const cards = items.slice(0, MAX_CARDS).map((i) => {
    const next = i.thread.ball === "ours" ? "cevap sırası bizde" : `öneri: ${channelName(i.suggestedChannel)}`;
    return {
      text: `${leadLink(i.leadId, i.name)} — ${daysLate(i.dueAt, now)} gün gecikmiş, ${escapeHtml(next)}${i.ownerName ? ` (${escapeHtml(i.ownerName)})` : ""}`,
      buttons: followUpKeyboard(i.leadId, i.dueAt),
    };
  });
  const more = items.length > MAX_CARDS ? [{ text: `… ve ${items.length - MAX_CARDS} tane daha. Bunları bitirince /gecikenler yazın.` }] : [];
  return [{ text: `<b>Geciken follow-up'lar (${items.length})</b>` }, ...cards, ...more];
}

function openTasks(db: DB) {
  const tasks = getOpenTasks(db);
  if (!tasks.length) return "Açık görev yok 🎉";
  const out = [`<b>Açık görevler (${tasks.length})</b>`];
  for (const [assignee, list] of groupByAssignee(tasks)) {
    out.push(`\n<b>${escapeHtml(assignee)}</b>`);
    for (const t of list.slice(0, MAX_ROWS)) {
      const status = t.status === "todo" ? "" : ` · ${WORK_STATUS_LABELS[t.status as WorkStatus] ?? t.status}`;
      out.push(`#${t.id} ${escapeHtml(clip(t.title))}${t.dueDate ? ` — ${fmtDate(t.dueDate)}` : ""}${escapeHtml(status)}`);
    }
    if (list.length > MAX_ROWS) out.push(`… ve ${list.length - MAX_ROWS} tane daha`);
  }
  out.push("\nTamamlamak için: /tamam &lt;no&gt;");
  return out.join("\n");
}

function search(query: string, db: DB) {
  const matches = findMatches(query, leadCandidates(db)).matches.map((m) => m.lead);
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

function run(command: Command, now: Date, db: DB): Reply[] {
  const one = (text: string) => [{ text }];
  switch (command.type) {
    case "today":
      return one(buildDailyDigest(collectDigestData(now, db)).telegramHtml);
    case "overdue":
      return overdue(now, db);
    case "tasks":
      return one(openTasks(db));
    case "search":
      return one(search(command.query, db));
    case "sent":
      return one(onLead(command.name, { type: "sent", channel: command.channel }, db, now));
    case "reply":
      return one(onLead(command.name, { type: "reply", channel: command.channel }, db, now));
    case "snooze":
      return one(onLead(command.name, { type: "snooze", days: command.days }, db, now));
    case "task":
      return one(onTask(command.words, command.dueDate, db, now));
    case "done":
      return one(completeTask(command.taskId, db));
    case "choose":
      return one(choose(command.n, db, now));
    case "invalid":
      return one(`Kullanım: ${escapeHtml(command.usage)}\nTüm komutlar: /yardim`);
    case "help":
      return one(HELP);
  }
}

const WRITES: Command["type"][] = ["sent", "reply", "snooze", "task", "done"];

export function handleCommand(message: string, { now = new Date(), db = defaultDb }: { now?: Date; db?: DB } = {}): Reply[] {
  const command = parseCommand(message);
  // A new write supersedes an unanswered question, so a later /sec cannot act on a stale one.
  if (WRITES.includes(command.type)) clearPending(db);
  return run(command, now, db);
}
