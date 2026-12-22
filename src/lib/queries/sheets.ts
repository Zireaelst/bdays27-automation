import { and, eq, isNotNull, isNull, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { leads } from "@/lib/db/schema";
import type { LeadKind } from "@/lib/domain/constants";
import type { SheetRow } from "@/components/sheets/select";
import type { SyncInfo } from "@/components/sheets/sync-status";
import { STALE_MS, syncSources, syncState } from "@/lib/sync";

export type SheetKind = Exclude<LeadKind, "media">;

export async function getSheetRows(kind: LeadKind) {
  const rows = await db
    .select({
      id: leads.id,
      name: leads.name,
      tab: leads.sheetTab,
      row: leads.sheetRow,
      status: leads.sheetStatus,
      fields: leads.sheetFields,
      archived: leads.archived,
    })
    .from(leads)
    .where(
      and(
        eq(leads.kind, kind),
        eq(leads.archived, false),
        isNotNull(leads.sheetKey),
      ),
    );
  const [{ manual }] = await db
    .select({ manual: sql<number>`count(*)::int` })
    .from(leads)
    .where(
      and(
        eq(leads.kind, kind),
        eq(leads.archived, false),
        isNull(leads.sheetKey),
      ),
    );
  return {
    rows: rows as SheetRow[],
    manual,
    tabOrder: (await syncState())?.tabs ?? [],
  };
}

const LABELS = {
  sponsors: "Sponsorlar",
  speakers: "Konuşmacılar",
  partners: "Topluluklar",
};
/** Null when no sheet is configured: the sidebar then shows nothing. */
export async function syncInfo(): Promise<SyncInfo | null> {
  const sources = syncSources();
  if (!sources.length) return null;
  const state = await syncState();
  return {
    at: state?.at ?? null,
    stale: !state || Date.now() - Date.parse(state.at) > STALE_MS,
    errors: sources.flatMap((s) => {
      const r = state?.sources[s];
      return r && !r.ok
        ? [{ label: LABELS[s], message: r.error ?? "", drop: !!r.drop }]
        : [];
    }),
  };
}
