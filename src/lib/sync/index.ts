import { db as defaultDb, type DB } from "@/lib/db";
import { getSetting, nowIso, setSetting } from "@/lib/services/core";
import { fetchWorkbook, SHEET_ENV, sheetId } from "./fetch";
import { applySource, SuspiciousDrop, type SyncCounts } from "./apply";
import { parseSource, type SheetSource } from "./parse";

export interface SyncState {
  at: string;
  /** Tab names in the order they have in Drive. */
  tabs: string[];
  sources: Partial<
    Record<SheetSource, { ok: boolean; at: string; counts?: SyncCounts; error?: string; drop?: boolean }>
  >;
}
const KEY = "drive_sync";
/** Opening the panel refreshes data older than this. */
export const STALE_MS = 5 * 60_000;

export const syncSources = () =>
  (Object.keys(SHEET_ENV) as SheetSource[]).filter((s) => sheetId(s));

export async function syncState(db: DB = defaultDb): Promise<SyncState | null> {
  try {
    return JSON.parse((await getSetting(KEY, db)) ?? "null");
  } catch {
    return null;
  }
}

/** Each sheet succeeds or fails on its own; a failed one leaves its records untouched. */
export async function syncFromDrive(
  { force = false, load = fetchWorkbook }: { force?: boolean; load?: typeof fetchWorkbook } = {},
  db: DB = defaultDb,
): Promise<SyncState> {
  const previous = await syncState(db);
  const state: SyncState = { at: nowIso(), tabs: previous?.tabs ?? [], sources: { ...previous?.sources } };
  const books = await Promise.allSettled(syncSources().map(async (s) => load(s)));
  for (const [i, source] of syncSources().entries()) {
    const book = books[i];
    try {
      if (book.status === "rejected") throw book.reason;
      const records = parseSource(source, book.value);
      const counts = await applySource(source, records, db, { force });
      if (source === "sponsors") state.tabs = [...new Set(records.map((r) => r.tab))];
      state.sources[source] = { ok: true, at: nowIso(), counts };
    } catch (e) {
      console.error("drive sync failed", source, e);
      state.sources[source] = {
        ...state.sources[source],
        ok: false,
        at: state.sources[source]?.at ?? "",
        error: e instanceof Error && e.message.length < 200 ? e.message : "Beklenmeyen hata.",
        drop: e instanceof SuspiciousDrop,
      };
    }
  }
  await setSetting(KEY, JSON.stringify(state), db);
  return state;
}
