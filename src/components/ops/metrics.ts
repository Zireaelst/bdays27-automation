import type { Lead, Task } from "@/lib/db/schema";
import { CLOSED_STAGES, type Stage } from "@/lib/domain/constants";

export const zone = "Europe/Istanbul";
const dayFormatter = new Intl.DateTimeFormat("sv-SE", {
  timeZone: zone,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
export function dayKey(value: Date | string) {
  if (typeof value === "string" && value.length === 10) return value;
  return dayFormatter.format(new Date(value));
}
export function shiftDay(day: string, days: number) {
  const date = new Date(day + "T12:00:00Z");
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}
export function weekStart(day: string) {
  return shiftDay(day, -((new Date(day + "T12:00:00Z").getUTCDay() + 6) % 7));
}
export function displayTime(iso: string) {
  return new Intl.DateTimeFormat("tr-TR", { timeZone: zone, dateStyle: "medium", timeStyle: "short" }).format(
    new Date(iso),
  );
}
export function isOverdue(date: string | null, today: string) {
  return Boolean(date && dayKey(date) < today);
}
export function converted(
  amount: number | null,
  currency: string,
  base: string,
  rates: Record<string, number>,
) {
  const rate = currency === base ? 1 : rates[currency];
  return amount != null && Number.isFinite(rate) && rate > 0 ? amount * rate : null;
}
export function replyRate(rows: Pick<Lead, "lastContactAt" | "lastReplyAt">[]) {
  const contacted = rows.filter((row) => row.lastContactAt);
  const replied = contacted.filter((row) => row.lastReplyAt).length;
  return {
    contacted: contacted.length,
    replied,
    percent: contacted.length ? Math.round((100 * replied) / contacted.length) : 0,
  };
}
export function workload(
  members: { id: number; name: string }[],
  leads: Pick<Lead, "ownerId" | "stage" | "nextFollowUpAt">[],
  tasks: Pick<Task, "assigneeId" | "dueDate" | "status">[],
  today: string,
) {
  const counts = new Map(
    members.map((member) => [member.id, { ...member, leads: 0, followUps: 0, tasks: 0, overdueTasks: 0 }]),
  );
  for (const lead of leads) {
    const owner = counts.get(lead.ownerId ?? 0);
    if (!owner || CLOSED_STAGES.includes(lead.stage as Stage)) continue;
    owner.leads++;
    if (isOverdue(lead.nextFollowUpAt, today)) owner.followUps++;
  }
  for (const task of tasks) {
    const owner = counts.get(task.assigneeId ?? 0);
    if (!owner || task.status === "done") continue;
    owner.tasks++;
    if (isOverdue(task.dueDate, today)) owner.overdueTasks++;
  }
  return [...counts.values()];
}
