// Applies an import. A dry run executes the very same writes inside a transaction and rolls
// it back, so the preview cannot drift from what a commit will do.
import { eq } from "drizzle-orm";
import type { DB } from "@/lib/db";
import { contacts, leads, sponsorships, teamMembers, touchpoints, type Lead } from "@/lib/db/schema";
import type { LeadKind } from "@/lib/domain/constants";
import { changeStage, logActivity, recordTouchpoint, refreshLeadDerived } from "@/lib/services/core";
import type { DedupeMode, ImportField } from "./fields";
import { mergePatch } from "./merge";
import { fold, nameKey } from "./normalize";
import { parseRow, type ImportRecord } from "./row";

export type RowAction = "create" | "update" | "skip" | "error";

export interface RowReport {
  /** Line number in the spreadsheet (header = 1). */
  line: number;
  name: string;
  kind: LeadKind | null;
  action: RowAction;
  messages: string[];
}

export interface ImportReport {
  rows: RowReport[];
  counts: Record<RowAction, number>;
}

export interface ImportInput {
  rows: string[][];
  mapping: ImportField[];
  defaultKind: LeadKind;
  mode: DedupeMode;
  fileName?: string;
}

class Rollback extends Error {}

export function runImport(input: ImportInput, db: DB, { dryRun }: { dryRun: boolean }): ImportReport {
  let report: ImportReport | undefined;
  try {
    // better-sqlite3 is synchronous on one connection: every query below joins this transaction.
    db.transaction(() => {
      report = apply(input, db);
      if (dryRun) throw new Rollback();
      logActivity({ entityType: "import", action: "imported", details: { ...report.counts, fileName: input.fileName ?? null, mode: input.mode } }, db);
    });
  } catch (e) {
    if (!(e instanceof Rollback)) throw e;
  }
  return report!;
}

function apply({ rows, mapping, defaultKind, mode }: ImportInput, db: DB): ImportReport {
  const members = db.select().from(teamMembers).all();
  const key = (kind: string, name: string) => `${kind}:${nameKey(name)}`;
  const existing = new Map(db.select().from(leads).all().map((l) => [key(l.kind, l.name), l.id]));
  const seenInFile = new Set<string>();

  const reports = rows.map((cells, i): RowReport => {
    const line = i + 2;
    const parsed = parseRow(cells, { mapping, defaultKind, members });
    if (!parsed.ok) return { line, name: parsed.name, kind: null, action: "error", messages: [parsed.error] };

    const { record, warnings } = parsed;
    const base = { line, name: record.name, kind: record.kind };
    const k = key(record.kind, record.name);
    const messages = seenInFile.has(k) ? ["Dosyada tekrar eden kayıt", ...warnings] : warnings;
    seenInFile.add(k);

    const id = existing.get(k);
    if (id === undefined) {
      existing.set(k, createLead(record, db));
      return { ...base, action: "create", messages };
    }
    if (mode === "skip") return { ...base, action: "skip", messages: ["Zaten kayıtlı", ...messages] };
    const changed = updateLead(id, record, mode, db);
    return { ...base, action: changed ? "update" : "skip", messages: changed ? messages : ["Değişiklik yok", ...messages] };
  });

  const counts: Record<RowAction, number> = { create: 0, update: 0, skip: 0, error: 0 };
  for (const r of reports) counts[r.action]++;
  return { rows: reports, counts };
}

function createLead(record: ImportRecord, db: DB) {
  const lead = db
    .insert(leads)
    .values({ ...record.lead, kind: record.kind, name: record.name, stage: record.stage ?? "target" })
    .returning()
    .get();
  logActivity({ leadId: lead.id, entityType: "lead", entityId: lead.id, action: "created", details: { via: "import" } }, db);
  const contactId = record.contact ? upsertContact(lead, record, "fill", db).id : null;
  if (record.sponsorship) upsertSponsorship(lead.id, record, "fill", db);
  if (record.lastContact) addTouchpoint(lead.id, contactId, record, db);
  refreshLeadDerived(lead.id, db);
  return lead.id;
}

/** Returns true when anything was written. */
function updateLead(id: number, record: ImportRecord, mode: "fill" | "overwrite", db: DB) {
  const lead = db.select().from(leads).where(eq(leads.id, id)).get()!;
  let changed = false;

  const patch = mergePatch(lead, record.lead, mode);
  if (Object.keys(patch).length) {
    db.update(leads).set({ ...patch, updatedAt: new Date().toISOString() }).where(eq(leads.id, id)).run();
    logActivity({ leadId: id, entityType: "lead", entityId: id, action: "updated", details: { via: "import", fields: Object.keys(patch) } }, db);
    changed = true;
  }
  // "target" is the untouched default, so "fill" may replace it.
  if (record.stage && record.stage !== lead.stage && (mode === "overwrite" || lead.stage === "target")) {
    changeStage(id, record.stage, db);
    changed = true;
  }
  let contactId: number | null = null;
  if (record.contact) {
    const result = upsertContact(lead, record, mode, db);
    contactId = result.id;
    changed ||= result.changed;
  }
  if (record.sponsorship) changed = upsertSponsorship(id, record, mode, db) || changed;
  if (record.lastContact && (mode === "overwrite" || !lead.lastContactAt)) changed = addTouchpoint(id, contactId, record, db) || changed;
  if (changed) refreshLeadDerived(id, db);
  return changed;
}

/**
 * Match by e-mail or name; a row with neither refers to the primary contact.
 * An unmatched person is added alongside existing contacts, never written over them.
 */
function upsertContact(lead: Lead, record: ImportRecord, mode: "fill" | "overwrite", db: DB) {
  const incoming = record.contact!;
  const all = db.select().from(contacts).where(eq(contacts.leadId, lead.id)).all();
  const match =
    incoming.email || incoming.name
      ? (all.find((c) => incoming.email && c.email?.toLowerCase() === incoming.email.toLowerCase()) ??
        all.find((c) => incoming.name && fold(c.name) === fold(incoming.name)))
      : (all.find((c) => c.isPrimary) ?? all[0]);

  if (match) {
    const patch = mergePatch(match, incoming, mode);
    const changed = Object.keys(patch).length > 0;
    if (changed) {
      db.update(contacts).set(patch).where(eq(contacts.id, match.id)).run();
      logActivity({ leadId: lead.id, entityType: "contact", entityId: match.id, action: "updated", details: { via: "import" } }, db);
    }
    return { id: match.id, changed };
  }

  const name = incoming.name ?? (record.kind === "speaker" ? record.name : (incoming.email ?? "İletişim"));
  const created = db
    .insert(contacts)
    .values({ ...incoming, name, leadId: lead.id, isPrimary: !all.some((c) => c.isPrimary) })
    .returning()
    .get();
  logActivity({ leadId: lead.id, entityType: "contact", entityId: created.id, action: "created", details: { via: "import" } }, db);
  return { id: created.id, changed: true };
}

function upsertSponsorship(leadId: number, record: ImportRecord, mode: "fill" | "overwrite", db: DB) {
  const incoming = record.sponsorship!;
  const current = db.select().from(sponsorships).where(eq(sponsorships.leadId, leadId)).get();
  if (!current) {
    const created = db.insert(sponsorships).values({ ...incoming, leadId }).returning().get();
    logActivity({ leadId, entityType: "sponsorship", entityId: created.id, action: "created", details: { via: "import" } }, db);
    return true;
  }
  const patch = mergePatch(current, incoming, mode);
  // Currency always has a value; it travels with an amount that is being filled in.
  if (mode === "fill" && patch.proposedAmount !== undefined && incoming.currency) patch.currency = incoming.currency;
  if (!Object.keys(patch).length) return false;
  db.update(sponsorships).set({ ...patch, updatedAt: new Date().toISOString() }).where(eq(sponsorships.id, current.id)).run();
  logActivity({ leadId, entityType: "sponsorship", entityId: current.id, action: "updated", details: { via: "import" } }, db);
  return true;
}

/** Skips a contact already logged for that day and channel, so re-importing is harmless. */
function addTouchpoint(leadId: number, contactId: number | null, record: ImportRecord, db: DB) {
  const { occurredAt, channel } = record.lastContact!;
  const duplicate = db
    .select()
    .from(touchpoints)
    .where(eq(touchpoints.leadId, leadId))
    .all()
    .some((t) => t.direction === "outbound" && t.channel === channel && t.occurredAt.slice(0, 10) === occurredAt.slice(0, 10));
  if (duplicate) return false;
  recordTouchpoint({ leadId, contactId, channel, direction: "outbound", occurredAt, summary: "CSV içe aktarma: son temas", autoAdvance: false }, db);
  return true;
}
