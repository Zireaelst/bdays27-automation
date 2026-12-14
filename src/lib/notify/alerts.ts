// Short Telegram alert for overdue tasks, at most once per task per day.
import { format } from "date-fns";
import { inArray } from "drizzle-orm";
import { db as defaultDb, type DB } from "@/lib/db";
import { notifications } from "@/lib/db/schema";
import { getDueTasks, type TaskItem } from "@/lib/queries/followups";
import { daysLate } from "./data";
import { clip, escapeHtml } from "./digest";
import { sendTelegram } from "./telegram";
import type { ChannelOutcome } from "./send";

const MAX_LINES = 20;

export function buildTaskAlert(tasks: TaskItem[], now: Date): string {
  const lines = tasks
    .slice(0, MAX_LINES)
    .map(
      (t) =>
        `#${t.id} ${escapeHtml(clip(t.title))} — ${escapeHtml(t.assigneeName ?? "Atanmamış")}, ${daysLate(t.dueDate, now)} gün gecikmiş`,
    );
  if (tasks.length > MAX_LINES)
    lines.push(`… ve ${tasks.length - MAX_LINES} tane daha (/gorevler)`);
  return [
    `⚠️ <b>Geciken görevler (${tasks.length})</b>`,
    ...lines,
    "Tamamlamak için: /tamam &lt;no&gt;",
  ].join("\n");
}

export const overdueTasks = async (now: Date, db: DB) =>
  (await getDueTasks(now, db)).filter((t) => t.overdue);

export async function sendOverdueTaskAlert({
  now = new Date(),
  db = defaultDb,
}: { now?: Date; db?: DB } = {}): Promise<{
  outcome: ChannelOutcome | "none";
  count: number;
  detail?: string;
}> {
  const day = format(now, "yyyy-MM-dd");
  // Claim one key per task before sending, so concurrent runs do not both alert.
  const claimed: { task: TaskItem; notificationId: number }[] = [];
  for (const task of await overdueTasks(now, db)) {
    const [row] = await db
      .insert(notifications)
      .values({
        channel: "telegram",
        kind: "overdue_task",
        dedupeKey: `overdue_task:${task.id}:${day}`,
      })
      .onConflictDoNothing()
      .returning();
    if (row) claimed.push({ task, notificationId: row.id });
  }
  const count = claimed.length;
  if (!count) return { outcome: "none", count };

  const result = await sendTelegram(
    buildTaskAlert(
      claimed.map((c) => c.task),
      now,
    ),
  );
  if (result.ok) return { outcome: "sent", count };
  // Release the claims so a later run can retry.
  await db.delete(notifications).where(
    inArray(
      notifications.id,
      claimed.map((c) => c.notificationId),
    ),
  );
  return result.skipped
    ? { outcome: "skipped", count, detail: result.reason }
    : { outcome: "failed", count, detail: result.error };
}
