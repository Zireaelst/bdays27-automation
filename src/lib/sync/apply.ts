// One-way sync: makes the database match the sheet. Drive always wins for the fields it owns;
// notes, tasks, meetings, sponsorship and touchpoints live only in the panel and are never touched.
import { and, asc, eq, inArray, isNull, sql } from "drizzle-orm";
import type { DB } from "@/lib/db";
import { contacts, leads, teamMembers, type Contact, type Lead } from "@/lib/db/schema";
import { fold } from "@/lib/import/normalize";
import {
  changeStage,
  logActivity,
  nowIso,
  recordTouchpoint,
  refreshLeadDerived,
} from "@/lib/services/core";
import {
  channelOf,
  NOT_CONTACTED,
  SOURCE_KIND,
  statusPhase,
  type SheetRecord,
  type SheetSource,
} from "./parse";

export interface SyncCounts {
  total: number;
  created: number;
  updated: number;
  removed: number;
}

/** The sheet lost most of its rows: more likely a broken file than a decision. */
export class SuspiciousDrop extends Error {}

/** The bulk research import the Drive sheets replaced. */
export const RETIRED_SOURCE = "ChatGPT sponsor araştırması (Aralık 2026)";

/**
 * Archives that import. It runs inside the first successful sync, right before companies that are
 * in Drive are taken back by name (with their notes), so the panel is never left empty.
 */
async function retireOldImport(tx: DB) {
  const retired = await tx
    .update(leads)
    .set({ archived: true, sponsorType: null, tags: [] })
    .where(
      and(eq(leads.source, RETIRED_SOURCE), isNull(leads.sheetKey), eq(leads.archived, false)),
    )
    .returning({ id: leads.id });
  for (const part of chunks(retired))
    await tx
      .update(contacts)
      .set({ fromSheet: true })
      .where(inArray(contacts.leadId, part.map((l) => l.id)));
}

const CHUNK = 200;
const chunks = <T>(list: T[]) =>
  Array.from({ length: Math.ceil(list.length / CHUNK) }, (_, i) =>
    list.slice(i * CHUNK, (i + 1) * CHUNK),
  );
const CONTACT_FIELDS = ["name", "role", "email", "phone", "telegram", "linkedin", "x"] as const;

export async function applySource(
  source: SheetSource,
  records: SheetRecord[],
  db: DB,
  { force = false } = {},
): Promise<SyncCounts> {
  if (!records.length) throw new Error("Tabloda okunabilen kayıt yok.");
  const kind = SOURCE_KIND[source];
  return db.transaction(async (tx) => {
    // Two open browser tabs may sync at once; the second waits and then finds nothing to do.
    await tx.execute(sql`select pg_advisory_xact_lock(270027)`);
    if (source === "sponsors") await retireOldImport(tx);
    const all = await tx.select().from(leads).where(eq(leads.kind, kind)).orderBy(asc(leads.id));
    const owned = new Map(all.filter((l) => l.sheetKey).map((l) => [l.sheetKey!, l]));
    const active = [...owned.values()].filter((l) => !l.archived);
    if (!force && active.length > 20 && records.length < active.length / 2)
      throw new SuspiciousDrop(
        `Drive'daki liste ${active.length} kayıttan ${records.length} kayda düştü. Güvenlik için uygulanmadı.`,
      );

    const incoming = new Set(records.map((r) => r.key));
    // A row that left one tab and showed up in another keeps its panel history, and so does a
    // record that was in the panel before the sheet took over.
    const orphans = new Map<string, Lead[]>();
    for (const lead of all)
      if (!lead.sheetKey || !incoming.has(lead.sheetKey)) {
        const k = fold(lead.name);
        orphans.set(k, [...(orphans.get(k) ?? []), lead]);
      }
    const members = new Map(
      (await tx.select().from(teamMembers)).map((m) => [fold(m.name), m.id]),
    );

    const matched = records.map((record) => {
      const lead = owned.get(record.key) ?? orphans.get(fold(record.name))?.shift();
      return { record, lead };
    });
    const people = new Map<number, Contact[]>();
    for (const c of await tx
      .select()
      .from(contacts)
      .where(
        and(
          eq(contacts.fromSheet, true),
          inArray(contacts.leadId, tx.select({ id: leads.id }).from(leads).where(eq(leads.kind, kind))),
        ),
      )
      .orderBy(asc(contacts.id)))
      people.set(c.leadId, [...(people.get(c.leadId) ?? []), c]);
    const withOther = new Set(
      (
        await tx
          .select({ id: contacts.leadId })
          .from(contacts)
          .where(and(eq(contacts.fromSheet, false), eq(contacts.isPrimary, true)))
      ).map((c) => c.id),
    );

    const now = nowIso();
    const counts: SyncCounts = { total: records.length, created: 0, updated: 0, removed: 0 };
    const owner = (r: SheetRecord) => (r.owner ? (members.get(fold(r.owner)) ?? null) : null);
    const patch = (r: SheetRecord) => ({
      name: r.name,
      company: r.company,
      title: r.title,
      ownerId: owner(r),
      tags: [...new Set([r.tab, r.category].filter((t): t is string => !!t))],
      archived: false,
      sheetKey: r.key,
      sheetTab: r.tab,
      sheetRow: r.row,
      sheetStatus: r.status,
      sheetFields: r.fields,
    });

    const kept = new Set(matched.map((m) => m.lead?.id));
    const gone = active.filter((l) => !kept.has(l.id));
    for (const part of chunks(gone))
      await tx
        .update(leads)
        .set({ archived: true, nextFollowUpAt: null, updatedAt: now })
        .where(inArray(leads.id, part.map((l) => l.id)));
    counts.removed = gone.length;

    // Updates: only rows that differ, written in one statement per chunk.
    const changed = matched.flatMap(({ record, lead }) => {
      if (!lead) return [];
      const next = { ...patch(record), website: record.website ?? lead.website };
      const differs = (Object.keys(next) as (keyof typeof next)[]).some(
        (k) => JSON.stringify(lead[k] ?? null) !== JSON.stringify(next[k] ?? null),
      );
      return differs ? [{ ...lead, ...next, updatedAt: now }] : [];
    });
    // Release keys first so a record can move into a key another one is leaving.
    const keyBefore = new Map(all.map((l) => [l.id, l.sheetKey]));
    const rekeyed = changed.filter((l) => keyBefore.get(l.id) !== l.sheetKey);
    for (const part of chunks(rekeyed))
      await tx.update(leads).set({ sheetKey: null }).where(inArray(leads.id, part.map((l) => l.id)));
    const set = Object.fromEntries(
      (
        [
          "name", "company", "title", "ownerId", "tags", "archived", "website", "sheetKey",
          "sheetTab", "sheetRow", "sheetStatus", "sheetFields", "updatedAt",
        ] as const
      ).map((k) => [k, sql.raw(`excluded."${leads[k].name}"`)]),
    );
    for (const part of chunks(changed))
      await tx.insert(leads).values(part).onConflictDoUpdate({ target: leads.id, set });

    const fresh = matched.filter((m) => !m.lead);
    const idByKey = new Map(changed.map((l) => [l.sheetKey!, l.id]));
    for (const part of chunks(fresh)) {
      const rows = await tx
        .insert(leads)
        .values(
          part.map(({ record: r }) => ({
            ...patch(r),
            kind,
            website: r.website,
            stage: "target",
            source: "Drive",
          })),
        )
        .returning({ id: leads.id, key: leads.sheetKey });
      for (const row of rows) idByKey.set(row.key!, row.id);
    }
    counts.created = fresh.length;
    counts.updated = changed.length;

    // Contacts managed by the sheet. Contacts added by hand in the panel stay as they are.
    const upserts: (typeof contacts.$inferInsert)[] = [];
    const inserts: (typeof contacts.$inferInsert)[] = [];
    const drops: number[] = [];
    for (const { record, lead } of matched) {
      const leadId = lead?.id ?? idByKey.get(record.key)!;
      const old = people.get(leadId) ?? [];
      record.contacts.forEach((c, i) => {
        const row = { ...c, leadId, fromSheet: true, isPrimary: i === 0 && !withOther.has(leadId) };
        const current = old[i];
        if (!current) inserts.push(row);
        else if (
          current.isPrimary !== row.isPrimary ||
          CONTACT_FIELDS.some((k) => current[k] !== row[k])
        )
          upserts.push({ ...current, ...row });
      });
      drops.push(...old.slice(record.contacts.length).map((c) => c.id));
    }
    for (const part of chunks(drops)) await tx.delete(contacts).where(inArray(contacts.id, part));
    const contactSet = Object.fromEntries(
      ([...CONTACT_FIELDS, "isPrimary"] as const).map((k) => [
        k,
        sql.raw(`excluded."${contacts[k].name}"`),
      ]),
    );
    for (const part of chunks(upserts))
      await tx
        .insert(contacts)
        .values(part)
        .onConflictDoUpdate({ target: contacts.id, set: contactSet });
    for (const part of chunks(inserts)) await tx.insert(contacts).values(part);

    // Status changes are rare and go through the shared services: they log, and they feed
    // follow-ups (first message → reminder after N days; answer → reminder cleared).
    for (const { record, lead } of matched) {
      const id = lead?.id ?? idByKey.get(record.key)!;
      const before = statusPhase(lead?.sheetStatus ?? NOT_CONTACTED);
      const after = statusPhase(record.status);
      const reminded = lead?.sheetStatus !== record.status && after === "sent";
      const answered =
        before === "sent" && (after === "talking" || after === "yes" || record.status === "Reddetti");
      if (reminded || answered)
        await recordTouchpoint(
          {
            leadId: id,
            channel: channelOf(record.contacts[0]),
            direction: answered ? "inbound" : "outbound",
            byMemberId: owner(record),
            summary: `Drive: ${record.status}`,
            isFollowUp: reminded && before === "sent",
            autoAdvance: false,
          },
          tx,
        );
      if ((lead?.stage ?? "target") !== record.stage)
        await changeStage(id, record.stage, tx, { fromSheet: true });
      else if (lead?.archived) await refreshLeadDerived(id, tx);
    }

    if (counts.created || counts.updated || counts.removed)
      await logActivity(
        { entityType: "import", action: "drive_synced", details: { source, ...counts } },
        tx,
      );
    return counts;
  });
}

