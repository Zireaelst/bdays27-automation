import { CHANNEL_LABELS, type Channel } from "@/lib/domain/constants";
type SummaryData = {
  lead: { lastReplyAt: string | null; nextFollowUpAt: string | null };
  touches: { direction: string; channel: string }[];
  items: { status: string }[];
};
const localDate = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Istanbul",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
function relative(iso: string, now: Date) {
  const diff =
    (Date.parse(localDate.format(new Date(iso))) -
      Date.parse(localDate.format(now))) /
    86400000;
  if (diff === 0) return "bugün";
  if (diff === 1) return "yarın";
  if (diff === -1) return "dün";
  return Math.abs(diff) + (diff > 0 ? " gün sonra" : " gün önce");
}
export function statusSummary(
  { lead, touches, items }: SummaryData,
  now: Date,
) {
  const counts = new Map<string, number>();
  let total = 0;
  for (const t of touches)
    if (t.direction === "outbound") {
      counts.set(t.channel, (counts.get(t.channel) ?? 0) + 1);
      total++;
    }
  const channels = [...counts]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([c, n]) => n + " " + (CHANNEL_LABELS[c as Channel] ?? c));
  const open = items.filter((i) => i.status !== "done").length;
  return [
    total
      ? total + " kez ulaşıldı (" + channels.join(", ") + ")"
      : "Henüz ulaşılmadı",
    lead.lastReplyAt
      ? "son dönüş " + relative(lead.lastReplyAt, now)
      : "dönüş yok",
    lead.nextFollowUpAt
      ? "sıradaki takip " + relative(lead.nextFollowUpAt, now)
      : "takip planlanmadı",
    open ? "bekleyen " + open + " teslimat" : "bekleyen teslimat yok",
  ].join(" · ");
}
