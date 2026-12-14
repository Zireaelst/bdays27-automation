// Mutations triggered from Telegram. Each returns an HTML confirmation.
import { asc, desc, eq } from "drizzle-orm";
import { primaryContact } from "@/components/followups/logic";
import type { DB } from "@/lib/db";
import {
  contacts,
  leads,
  tasks,
  teamMembers,
  touchpoints,
} from "@/lib/db/schema";
import type { Channel } from "@/lib/domain/constants";
import { fmtDate } from "@/lib/format";
import {
  logActivity,
  nowIso,
  recordTouchpoint,
  snoozeFollowUp,
} from "@/lib/services/core";
import { clip, escapeHtml } from "./digest";
import { channelName } from "./labels";
import { leadLink } from "./reply";

const SOURCE = "Telegram'dan kaydedildi";

async function findLead(leadId: number, db: DB) {
  const [lead] = await db
    .select()
    .from(leads)
    .where(eq(leads.id, leadId))
    .limit(1);
  return lead && !lead.archived ? lead : null;
}

const lastOutbound = async (leadId: number, db: DB) =>
  (
    await db
      .select()
      .from(touchpoints)
      .where(eq(touchpoints.leadId, leadId))
      .orderBy(desc(touchpoints.occurredAt))
  ).find((t) => t.direction === "outbound");

const contactId = async (leadId: number, db: DB) =>
  primaryContact(
    await db
      .select()
      .from(contacts)
      .where(eq(contacts.leadId, leadId))
      .orderBy(asc(contacts.id)),
  )?.id ?? null;

const nextLine = async (leadId: number, db: DB) => {
  const next = (await findLead(leadId, db))?.nextFollowUpAt;
  return next ? `\nSonraki follow-up: ${fmtDate(next)}` : "";
};

const GONE = "Kayıt bulunamadı (silinmiş ya da arşivlenmiş olabilir).";

/** `now` only sets the touchpoint time; tests pass it, the bot uses the clock. */
export async function logSent(
  leadId: number,
  channel: Channel,
  db: DB,
  now?: Date,
): Promise<string> {
  return await db.transaction(async (tx) => {
    const lead = await findLead(leadId, tx);
    if (!lead) return GONE;
    const isFollowUp = !!(await lastOutbound(leadId, tx));
    await recordTouchpoint(
      {
        leadId,
        channel,
        direction: "outbound",
        isFollowUp,
        contactId: await contactId(leadId, tx),
        byMemberId: lead.ownerId,
        summary: SOURCE,
        occurredAt: now?.toISOString(),
      },
      tx,
    );
    return `✅ ${leadLink(leadId, lead.name)}: ${isFollowUp ? "follow-up" : "ilk mesaj"} kaydedildi (${escapeHtml(channelName(channel))}).${await nextLine(leadId, tx)}`;
  });
}

/** Without a channel, assume they answered where we last wrote. */
export async function logReply(
  leadId: number,
  channel: Channel | null,
  db: DB,
  now?: Date,
): Promise<string> {
  return await db.transaction(async (tx) => {
    const lead = await findLead(leadId, tx);
    if (!lead) return GONE;
    const used =
      channel ??
      ((await lastOutbound(leadId, tx))?.channel as Channel | undefined) ??
      "email";
    await recordTouchpoint(
      {
        leadId,
        channel: used,
        direction: "inbound",
        contactId: await contactId(leadId, tx),
        summary: SOURCE,
        occurredAt: now?.toISOString(),
      },
      tx,
    );
    return `📥 ${leadLink(leadId, lead.name)}: dönüş kaydedildi (${escapeHtml(channelName(used))}). Cevap sırası bizde.`;
  });
}

export async function snoozeLead(
  leadId: number,
  days: number,
  db: DB,
  now = new Date(),
): Promise<string> {
  return await db.transaction(async (tx) => {
    const lead = await findLead(leadId, tx);
    if (!lead) return GONE;
    if (!lead.nextFollowUpAt)
      return `${leadLink(leadId, lead.name)} için planlı follow-up yok, ertelenecek bir şey bulunmuyor.`;
    const until = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() + days,
      9,
    );
    const updated = await snoozeFollowUp(leadId, until.toISOString(), tx);
    // A follow-up already scheduled later than the snooze keeps its date.
    return `⏰ ${leadLink(leadId, lead.name)}: ${days} gün ertelendi. Sonraki follow-up: ${fmtDate(updated?.nextFollowUpAt)}`;
  });
}

export async function createTask(
  memberId: number,
  title: string,
  dueDate: string | null,
  db: DB,
): Promise<string> {
  return await db.transaction(async (tx) => {
    const [member] = await tx
      .select()
      .from(teamMembers)
      .where(eq(teamMembers.id, memberId))
      .limit(1);
    if (!member?.active) return "Ekip üyesi bulunamadı.";
    const [task] = await tx
      .insert(tasks)
      .values({ title: title.slice(0, 300), assigneeId: member.id, dueDate })
      .returning();
    await logActivity(
      {
        entityType: "task",
        entityId: task.id,
        action: "created",
        details: { title: task.title, source: "telegram" },
      },
      tx,
    );
    return `📝 Görev #${task.id} oluşturuldu → <b>${escapeHtml(member.name)}</b>: ${escapeHtml(clip(task.title))}${dueDate ? ` (son tarih ${fmtDate(`${dueDate}T00:00:00`)})` : ""}`;
  });
}

export async function completeTask(taskId: number, db: DB): Promise<string> {
  return await db.transaction(async (tx) => {
    const [task] = await tx
      .select()
      .from(tasks)
      .where(eq(tasks.id, taskId))
      .limit(1);
    if (!task)
      return `#${taskId} numaralı görev yok. Numaralar için /gorevler.`;
    const title = escapeHtml(clip(task.title));
    if (task.status === "done")
      return `Görev #${taskId} zaten tamamlanmış: ${title}`;
    await tx
      .update(tasks)
      .set({ status: "done", completedAt: nowIso() })
      .where(eq(tasks.id, taskId));
    await logActivity(
      {
        leadId: task.leadId,
        entityType: "task",
        entityId: taskId,
        action: "status_changed",
        details: {
          title: task.title,
          from: task.status,
          to: "done",
          source: "telegram",
        },
      },
      tx,
    );
    return `✅ Görev #${taskId} tamamlandı: ${title}`;
  });
}
