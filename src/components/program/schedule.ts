import type { Session, Lead } from "@/lib/db/schema";
import { dayKey, shiftDay, zone } from "@/components/ops/metrics";

export type Speaker = Pick<Lead, "id" | "name" | "stage"> & { role: string };
export type AgendaSession = Session & {
  speakers: Speaker[];
  sponsor: string | null;
};
export const confirmedStages = [
  "confirmed",
  "content_received",
  "logistics",
  "finalized",
];
const clock = new Intl.DateTimeFormat("tr-TR", {
  timeZone: zone,
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
export const time = (iso: string) => clock.format(new Date(iso));
export const inputTime = (iso?: string | null) =>
  iso ? dayKey(iso) + "T" + time(iso) : "";
export const endTime = (s: AgendaSession) =>
  Date.parse(s.startsAt!) + s.durationMin * 60000;
export const dayLabel = (day: string) =>
  new Intl.DateTimeFormat("tr-TR", {
    timeZone: zone,
    dateStyle: "full",
  }).format(new Date(day + "T12:00:00Z"));

export function sessionDays(s: AgendaSession) {
  if (!s.startsAt) return [];
  const last = dayKey(new Date(endTime(s) - 1));
  const days: string[] = [];
  for (let d = dayKey(s.startsAt); d <= last; d = shiftDay(d, 1)) days.push(d);
  return days;
}

export function conflicts(sessions: AgendaSession[]) {
  const warnings: string[] = [];
  const active = sessions.filter((s) => s.status !== "cancelled");
  for (const s of active) {
    if (!s.speakers.length)
      warnings.push(s.title + " için konuşmacı atanmamış.");
    for (const speaker of s.speakers) {
      if (!confirmedStages.includes(speaker.stage))
        warnings.push(s.title + " · " + speaker.name + " henüz onaylanmadı.");
    }
  }
  const timed = active
    .filter((s) => s.startsAt)
    .sort((a, b) => Date.parse(a.startsAt!) - Date.parse(b.startsAt!));
  for (const [i, first] of timed.entries()) {
    for (let j = i + 1; j < timed.length; j++) {
      const second = timed[j];
      if (Date.parse(second.startsAt!) >= endTime(first)) break;
      const pair = first.title + " / " + second.title;
      if (first.stage && first.stage === second.stage)
        warnings.push(pair + " · Sahne çakışması: " + first.stage);
      for (const person of first.speakers) {
        if (second.speakers.some((s) => s.id === person.id))
          warnings.push(pair + " · Konuşmacı çakışması: " + person.name);
      }
    }
  }
  return warnings;
}
