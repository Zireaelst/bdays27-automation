// Mutations triggered from Telegram. Each returns an HTML confirmation.
import { asc, desc, eq } from "drizzle-orm";
import { primaryContact } from "@/components/followups/logic";
import type { DB } from "@/lib/db";
import { contacts, leads, tasks, teamMembers, touchpoints } from "@/lib/db/schema";
import type { Channel } from "@/lib/domain/constants";
import { fmtDate } from "@/lib/format";
import { logActivity, nowIso, recordTouchpoint, snoozeFollowUp } from "@/lib/services/core";
import { clip, escapeHtml } from "./digest";
import { channelName } from "./labels";
import { leadLink } from "./reply";

const SOURCE = "Telegram'dan kaydedildi";

function findLead(leadId: number, db: DB) {
  const lead = db.select().from(leads).where(eq(leads.id, leadId)).get();
  return lead && !lead.archived ? lead : null;
}

const lastOutbound = (leadId: number, db: DB) =>
  db
    .select()
    .from(touchpoints)
    .where(eq(touchpoints.leadId, leadId))
    .orderBy(desc(touchpoints.occurredAt))
    .all()
    .find((t) => t.direction === "outbound");

const contactId = (leadId: number, db: DB) =>
  primaryContact(db.select().from(contacts).where(eq(contacts.leadId, leadId)).orderBy(asc(contacts.id)).all())?.id ?? null;

const nextLine = (leadId: number, db: DB) => {
  const next = findLead(leadId, db)?.nextFollowUpAt;
  return next ? `\nSonraki follow-up: ${fmtDate(next)}` : "";
};

const GONE = "Kayıt bulunamadı (silinmiş ya da arşivlenmiş olabilir).";

/** `now` only sets the touchpoint time; tests pass it, the bot uses the clock. */
export function logSent(leadId: number, channel: Channel, db: DB, now?: Date): string {
  return db.transaction(() => {
    const lead = findLead(leadId, db);
    if (!lead) return GONE;
    const isFollowUp = !!lastOutbound(leadId, db);
    recordTouchpoint(
      { leadId, channel, direction: "outbound", isFollowUp, contactId: contactId(leadId, db), byMemberId: lead.ownerId, summary: SOURCE, occurredAt: now?.toISOString() },
      db,
    );
    return `✅ ${leadLink(leadId, lead.name)}: ${isFollowUp ? "follow-up" : "ilk mesaj"} kaydedildi (${escapeHtml(channelName(channel))}).${nextLine(leadId, db)}`;
  });
}

/** Without a channel, assume they answered where we last wrote. */
export function logReply(leadId: number, channel: Channel | null, db: DB, now?: Date): string {
  return db.transaction(() => {
    const lead = findLead(leadId, db);
    if (!lead) return GONE;
    const used = channel ?? (lastOutbound(leadId, db)?.channel as Channel | undefined) ?? "email";
    recordTouchpoint({ leadId, channel: used, direction: "inbound", contactId: contactId(leadId, db), summary: SOURCE, occurredAt: now?.toISOString() }, db);
    return `📥 ${leadLink(leadId, lead.name)}: dönüş kaydedildi (${escapeHtml(channelName(used))}). Cevap sırası bizde.`;
  });
}

export function snoozeLead(leadId: number, days: number, db: DB, now = new Date()): string {
  return db.transaction(() => {
    const lead = findLead(leadId, db);
    if (!lead) return GONE;
    if (!lead.nextFollowUpAt) return `${leadLink(leadId, lead.name)} için planlı follow-up yok, ertelenecek bir şey bulunmuyor.`;
    const until = new Date(now.getFullYear(), now.getMonth(), now.getDate() + days, 9);
    const updated = snoozeFollowUp(leadId, until.toISOString(), db);
    // A follow-up already scheduled later than the snooze keeps its date.
    return `⏰ ${leadLink(leadId, lead.name)}: ${days} gün ertelendi. Sonraki follow-up: ${fmtDate(updated?.nextFollowUpAt)}`;
  });
}

export function createTask(memberId: number, title: string, dueDate: string | null, db: DB): string {
  return db.transaction(() => {
    const member = db.select().from(teamMembers).where(eq(teamMembers.id, memberId)).get();
    if (!member?.active) return "Ekip üyesi bulunamadı.";
    const task = db.insert(tasks).values({ title: title.slice(0, 300), assigneeId: member.id, dueDate }).returning().get();
    logActivity({ entityType: "task", entityId: task.id, action: "created", details: { title: task.title, source: "telegram" } }, db);
    return `📝 Görev #${task.id} oluşturuldu → <b>${escapeHtml(member.name)}</b>: ${escapeHtml(clip(task.title))}${dueDate ? ` (son tarih ${fmtDate(`${dueDate}T00:00:00`)})` : ""}`;
  });
}

export function completeTask(taskId: number, db: DB): string {
  return db.transaction(() => {
    const task = db.select().from(tasks).where(eq(tasks.id, taskId)).get();
    if (!task) return `#${taskId} numaralı görev yok. Numaralar için /gorevler.`;
    const title = escapeHtml(clip(task.title));
    if (task.status === "done") return `Görev #${taskId} zaten tamamlanmış: ${title}`;
    db.update(tasks).set({ status: "done", completedAt: nowIso() }).where(eq(tasks.id, taskId)).run();
    logActivity({ leadId: task.leadId, entityType: "task", entityId: taskId, action: "status_changed", details: { title: task.title, from: task.status, to: "done", source: "telegram" } }, db);
    return `✅ Görev #${taskId} tamamlandı: ${title}`;
  });
}
