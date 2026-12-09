// Pure message builder for the daily digest. No DB, no env: everything comes in as data.

export interface DigestData {
  now: Date;
  /** Public base URL of the app; links are omitted when empty. */
  appUrl?: string;
  overdueFollowUps: { leadId: number; name: string; daysLate: number; channel: string; ownerName: string | null; theyReplied: boolean }[];
  followUpsDueToday: number;
  meetingsToday: { leadId: number; leadName: string; title: string; time: string; link: string | null }[];
  overdueTasks: [assignee: string, tasks: { title: string; leadName: string | null; daysLate: number }[]][];
  dueDeliverables: { leadId: number; leadName: string; title: string; fromThem: boolean; daysLate: number }[];
  kpi: { sponsorsReached: number; sponsorTarget: number; speakersConfirmed: number; speakerTarget: number; agreedBudget: number; budgetTarget: number; currency: string };
}

export interface Digest {
  telegramHtml: string;
  emailSubject: string;
  emailHtml: string;
  text: string;
}

const MAX_ITEMS = 10;

export const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export const clip = (s: string, max = 120) => (s.length > max ? `${s.slice(0, max - 1)}…` : s);

export const appLink = (appUrl: string | undefined, path: string) => (appUrl ? `${appUrl.replace(/\/+$/, "")}${path}` : null);

/** A line is plain segments plus optional links, rendered to both HTML and text. */
type Segment = string | { label: string; href: string | null };
interface Section {
  title: string;
  lines: Segment[][];
}

const late = (days: number) => (days > 0 ? `${days} gün gecikmiş` : "bugün");

function limited<T>(items: T[], render: (item: T) => Segment[]): Segment[][] {
  const lines = items.slice(0, MAX_ITEMS).map(render);
  if (items.length > MAX_ITEMS) lines.push([`… ve ${items.length - MAX_ITEMS} tane daha`]);
  return lines;
}

function sections(d: DigestData): Section[] {
  const lead = (id: number, name: string): Segment => ({ label: clip(name), href: appLink(d.appUrl, `/leads/${id}`) });
  const out: Section[] = [];

  out.push({
    title: `Geciken follow-up'lar (${d.overdueFollowUps.length})`,
    lines: d.overdueFollowUps.length
      ? limited(d.overdueFollowUps, (f) => [
          "• ",
          lead(f.leadId, f.name),
          ` — ${late(f.daysLate)}, ${f.theyReplied ? "cevap sırası bizde" : `öneri: ${f.channel}`}${f.ownerName ? ` (${f.ownerName})` : ""}`,
        ])
      : [["Geciken yok 👍"]],
  });
  if (d.followUpsDueToday) out[0].lines.push([`Bugün vadesi gelen: ${d.followUpsDueToday}`]);

  out.push({
    title: `Bugünkü meet'ler (${d.meetingsToday.length})`,
    lines: d.meetingsToday.length
      ? limited(d.meetingsToday, (m) => [
          `• ${m.time} ${clip(m.title)} — `,
          lead(m.leadId, m.leadName),
          ...(m.link && /^https?:\/\//i.test(m.link) ? ([" · ", { label: "katıl", href: m.link }] as Segment[]) : []),
        ])
      : [["Bugün meet yok"]],
  });

  const taskCount = d.overdueTasks.reduce((n, [, t]) => n + t.length, 0);
  if (taskCount) {
    out.push({
      title: `Geciken görevler (${taskCount})`,
      lines: d.overdueTasks.flatMap(([assignee, list]) => [
        [`${assignee}:`],
        ...limited(list, (t) => [`• ${clip(t.title)}${t.leadName ? ` [${clip(t.leadName, 40)}]` : ""} — ${late(t.daysLate)}`]),
      ]),
    });
  }

  if (d.dueDeliverables.length) {
    out.push({
      title: `Teslimatlar (${d.dueDeliverables.length})`,
      lines: limited(d.dueDeliverables, (x) => [
        `• ${x.fromThem ? "Onlardan" : "Bizden"}: ${clip(x.title)} — `,
        lead(x.leadId, x.leadName),
        `, ${late(x.daysLate)}`,
      ]),
    });
  }
  return out;
}

export function kpiLine({ kpi }: Pick<DigestData, "kpi">): string {
  const n = (v: number) => Math.round(v).toLocaleString("tr-TR");
  const of = (value: number, target: number) => (target ? `${n(value)}/${n(target)}` : n(value));
  return `📊 Sponsor teması ${of(kpi.sponsorsReached, kpi.sponsorTarget)} · Onaylı konuşmacı ${of(kpi.speakersConfirmed, kpi.speakerTarget)} · Kesin bütçe ${of(kpi.agreedBudget, kpi.budgetTarget)} ${kpi.currency}`;
}

const toHtml = (line: Segment[]) =>
  line.map((s) => (typeof s === "string" ? escapeHtml(s) : s.href ? `<a href="${escapeHtml(s.href)}">${escapeHtml(s.label)}</a>` : escapeHtml(s.label))).join("");
const toText = (line: Segment[]) => line.map((s) => (typeof s === "string" ? s : s.label)).join("");

export function buildDailyDigest(data: DigestData): Digest {
  const date = data.now.toLocaleDateString("tr-TR", { day: "numeric", month: "long", weekday: "long" });
  const title = `BDays27 günlük özet — ${date}`;
  const blocks = sections(data);
  const kpi = kpiLine(data);
  const today = appLink(data.appUrl, "/today");

  const telegramHtml = [
    `<b>${escapeHtml(title)}</b>`,
    ...blocks.map((b) => `\n<b>${escapeHtml(b.title)}</b>\n${b.lines.map(toHtml).join("\n")}`),
    `\n${escapeHtml(kpi)}`,
    ...(today ? [`<a href="${escapeHtml(today)}">Bugün sayfasını aç</a>`] : []),
  ].join("\n");

  const text = [
    title,
    ...blocks.map((b) => `\n${b.title}\n${b.lines.map(toText).join("\n")}`),
    `\n${kpi}`,
    ...(today ? [today] : []),
  ].join("\n");

  const emailHtml = [
    `<div style="font-family:Arial,sans-serif;font-size:14px;line-height:1.5">`,
    `<h2 style="font-size:18px">${escapeHtml(title)}</h2>`,
    ...blocks.map((b) => `<h3 style="font-size:15px;margin-bottom:4px">${escapeHtml(b.title)}</h3>${b.lines.map((l) => `<div>${toHtml(l)}</div>`).join("")}`),
    `<p>${escapeHtml(kpi)}</p>`,
    ...(today ? [`<p><a href="${escapeHtml(today)}">Bugün sayfasını aç</a></p>`] : []),
    `</div>`,
  ].join("");

  const urgent = data.overdueFollowUps.length;
  const emailSubject = `BDays27: ${urgent ? `${urgent} geciken follow-up` : "geciken follow-up yok"}, ${data.meetingsToday.length} meet`;
  return { telegramHtml, emailSubject, emailHtml, text };
}
