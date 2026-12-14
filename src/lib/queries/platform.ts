// Queries for CSV export and the import page.
import { asc, desc, eq } from "drizzle-orm";
import type { DB } from "@/lib/db";
import {
  activityLog,
  contacts,
  leads,
  meetings,
  sponsorships,
  tasks,
  teamMembers,
  touchpoints,
} from "@/lib/db/schema";
import {
  CHANNEL_LABELS,
  LEAD_KIND_LABELS,
  PRIORITY_LABELS,
  SPONSOR_TYPE_LABELS,
  type SponsorType,
  STAGE_LABELS,
  WORK_STATUS_LABELS,
  type Channel,
  type LeadKind,
  type Priority,
  type Stage,
  type WorkStatus,
} from "@/lib/domain/constants";

export const EXPORT_ENTITIES = [
  "leads",
  "touchpoints",
  "tasks",
  "meetings",
  "sponsorships",
] as const;
export type ExportEntity = (typeof EXPORT_ENTITIES)[number];
export const EXPORT_LABELS: Record<ExportEntity, string> = {
  leads: "Kayıtlar",
  touchpoints: "Temaslar",
  tasks: "Görevler",
  meetings: "Meet'ler",
  sponsorships: "Sponsorluklar",
};

type Cell = string | number | null | undefined;
type Table = { headers: string[]; rows: Cell[][] };

/** Build a table from [header, getter] pairs so the two cannot get out of step. */
function table<T>(items: T[], columns: [string, (item: T) => Cell][]): Table {
  return {
    headers: columns.map(([h]) => h),
    rows: items.map((item) => columns.map(([, get]) => get(item))),
  };
}

async function lookups(db: DB) {
  const members = new Map(
    (await db.select().from(teamMembers)).map((m) => [m.id, m.name]),
  );
  const leadById = new Map(
    (await db.select().from(leads)).map((l) => [l.id, l]),
  );
  return {
    member: (id: number | null) => (id ? members.get(id) : null),
    lead: (id: number | null) => (id ? leadById.get(id) : undefined),
  };
}

const kindLabel = (k: string | undefined) =>
  k ? (LEAD_KIND_LABELS[k as LeadKind] ?? k) : null;
const stageLabel = (s: string | undefined) =>
  s ? (STAGE_LABELS[s as Stage] ?? s) : null;
const channelLabel = (c: string | undefined) =>
  c ? (CHANNEL_LABELS[c as Channel] ?? c) : null;

async function exportLeads(db: DB): Promise<Table> {
  const { member } = await lookups(db);
  // Primary contact first, so the first one seen per lead wins.
  const primary = new Map<number, typeof contacts.$inferSelect>();
  for (const c of await db
    .select()
    .from(contacts)
    .orderBy(desc(contacts.isPrimary), asc(contacts.id))) {
    if (!primary.has(c.leadId)) primary.set(c.leadId, c);
  }
  const deals = new Map(
    (await db.select().from(sponsorships)).map((s) => [s.leadId, s]),
  );
  const last = new Map<number, typeof touchpoints.$inferSelect>();
  const lastOut = new Map<number, typeof touchpoints.$inferSelect>();
  for (const t of await db
    .select()
    .from(touchpoints)
    .orderBy(desc(touchpoints.occurredAt))) {
    if (!last.has(t.leadId)) last.set(t.leadId, t);
    if (t.direction === "outbound" && !lastOut.has(t.leadId))
      lastOut.set(t.leadId, t);
  }

  // Header names match the importer's field labels, so this file can be imported again.
  return table(
    await db.select().from(leads).orderBy(asc(leads.kind), asc(leads.name)),
    [
      ["Tür", (l) => kindLabel(l.kind)],
      ["Kayıt adı", (l) => l.name],
      ["Şirket", (l) => l.company],
      ["Unvan", (l) => l.title],
      ["Aşama", (l) => stageLabel(l.stage)],
      ["Öncelik", (l) => PRIORITY_LABELS[l.priority as Priority] ?? l.priority],
      [
        "Sponsor türü",
        (l) =>
          l.sponsorType
            ? (SPONSOR_TYPE_LABELS[l.sponsorType as SponsorType] ??
              l.sponsorType)
            : "",
      ],
      ["Sorumlu", (l) => member(l.ownerId)],
      ["Web sitesi", (l) => l.website],
      ["Ülke", (l) => l.country],
      ["Kaynak", (l) => l.source],
      ["Etiketler", (l) => l.tags.join(", ")],
      ["Konu", (l) => l.topic],
      ["Notlar", (l) => l.notes],
      ["İletişim kişisi", (l) => primary.get(l.id)?.name],
      ["Kişinin rolü", (l) => primary.get(l.id)?.role],
      ["E-posta", (l) => primary.get(l.id)?.email],
      ["Telefon", (l) => primary.get(l.id)?.phone],
      ["WhatsApp", (l) => primary.get(l.id)?.whatsapp],
      ["Telegram", (l) => primary.get(l.id)?.telegram],
      ["LinkedIn", (l) => primary.get(l.id)?.linkedin],
      ["X / Twitter", (l) => primary.get(l.id)?.x],
      ["Sponsorluk paketi", (l) => deals.get(l.id)?.tier],
      ["Teklif tutarı", (l) => deals.get(l.id)?.proposedAmount],
      ["Anlaşılan tutar", (l) => deals.get(l.id)?.agreedAmount],
      ["Para birimi", (l) => deals.get(l.id)?.currency],
      ["Ödeme durumu", (l) => deals.get(l.id)?.paymentStatus],
      ["Son temas tarihi", (l) => lastOut.get(l.id)?.occurredAt],
      ["Son temas kanalı", (l) => channelLabel(lastOut.get(l.id)?.channel)],
      ["Son hareket", (l) => last.get(l.id)?.occurredAt],
      [
        "Son hareket yönü",
        (l) =>
          last.has(l.id)
            ? last.get(l.id)!.direction === "inbound"
              ? "Gelen"
              : "Giden"
            : null,
      ],
      ["Son hareket özeti", (l) => last.get(l.id)?.summary],
      ["Sonraki follow-up", (l) => l.nextFollowUpAt],
      ["Arşiv", (l) => (l.archived ? "Evet" : "Hayır")],
    ],
  );
}

async function exportTouchpoints(db: DB): Promise<Table> {
  const { member, lead } = await lookups(db);
  return table(
    await db.select().from(touchpoints).orderBy(desc(touchpoints.occurredAt)),
    [
      ["Tarih", (t) => t.occurredAt],
      ["Kayıt adı", (t) => lead(t.leadId)?.name],
      ["Tür", (t) => kindLabel(lead(t.leadId)?.kind)],
      ["Kanal", (t) => channelLabel(t.channel)],
      ["Yön", (t) => (t.direction === "inbound" ? "Gelen" : "Giden")],
      ["Kim", (t) => member(t.byMemberId)],
      ["Konu", (t) => t.subject],
      ["Özet", (t) => t.summary],
      ["Dönüş durumu", (t) => t.replyStatus],
      ["Follow-up", (t) => (t.isFollowUp ? "Evet" : "Hayır")],
    ],
  );
}

async function exportTasks(db: DB): Promise<Table> {
  const { member, lead } = await lookups(db);
  return table(await db.select().from(tasks).orderBy(asc(tasks.dueDate)), [
    ["Görev", (t) => t.title],
    ["Açıklama", (t) => t.description],
    ["Kayıt adı", (t) => lead(t.leadId)?.name],
    ["Atanan", (t) => member(t.assigneeId)],
    ["Son tarih", (t) => t.dueDate],
    ["Durum", (t) => WORK_STATUS_LABELS[t.status as WorkStatus] ?? t.status],
    ["Öncelik", (t) => PRIORITY_LABELS[t.priority as Priority] ?? t.priority],
    ["Tamamlanma", (t) => t.completedAt],
  ]);
}

async function exportMeetings(db: DB): Promise<Table> {
  const { lead } = await lookups(db);
  return table(
    await db.select().from(meetings).orderBy(desc(meetings.scheduledAt)),
    [
      ["Tarih", (m) => m.scheduledAt],
      ["Başlık", (m) => m.title],
      ["Kayıt adı", (m) => lead(m.leadId)?.name],
      ["Süre (dk)", (m) => m.durationMin],
      ["Link", (m) => m.link],
      ["Yer", (m) => m.location],
      ["Katılımcılar", (m) => m.attendees],
      ["Durum", (m) => m.status],
      ["Notlar", (m) => m.notes],
      ["Sonuç", (m) => m.outcome],
    ],
  );
}

async function exportSponsorships(db: DB): Promise<Table> {
  const { member, lead } = await lookups(db);
  return table(
    await db.select().from(sponsorships).orderBy(asc(sponsorships.id)),
    [
      ["Kayıt adı", (s) => lead(s.leadId)?.name],
      ["Aşama", (s) => stageLabel(lead(s.leadId)?.stage)],
      ["Sorumlu", (s) => member(lead(s.leadId)?.ownerId ?? null)],
      ["Sponsorluk paketi", (s) => s.tier],
      ["Teklif tutarı", (s) => s.proposedAmount],
      ["Anlaşılan tutar", (s) => s.agreedAmount],
      ["Ödenen tutar", (s) => s.paidAmount],
      ["Para birimi", (s) => s.currency],
      ["Ödeme durumu", (s) => s.paymentStatus],
      ["Sözleşme durumu", (s) => s.contractStatus],
      ["Beklentiler", (s) => s.expectations],
      ["Notlar", (s) => s.notes],
    ],
  );
}

const EXPORTERS: Record<ExportEntity, (db: DB) => Promise<Table>> = {
  leads: exportLeads,
  touchpoints: exportTouchpoints,
  tasks: exportTasks,
  meetings: exportMeetings,
  sponsorships: exportSponsorships,
};

export const buildExport = (entity: ExportEntity, db: DB) =>
  EXPORTERS[entity](db);

export async function recentImports(db: DB, limit = 5) {
  return await db
    .select()
    .from(activityLog)
    .where(eq(activityLog.entityType, "import"))
    .orderBy(desc(activityLog.id))
    .limit(limit);
}
