import readWorkbook from "read-excel-file/node";
import type { SheetSource, SheetTab } from "./parse";

/** Spreadsheet ids come from the environment: this repository is public. */
export const SHEET_ENV: Record<SheetSource, string> = {
  sponsors: "DRIVE_SPONSORS_SHEET",
  speakers: "DRIVE_SPEAKERS_SHEET",
  partners: "DRIVE_PARTNERS_SHEET",
};
/** Accepts a bare id or the full Google Sheets link. */
export function sheetId(source: SheetSource) {
  const raw = process.env[SHEET_ENV[source]]?.trim();
  return raw ? (raw.match(/\/d\/([\w-]+)/)?.[1] ?? raw) : null;
}
export const sheetUrl = (source: SheetSource) => {
  const id = sheetId(source);
  return id && `https://docs.google.com/spreadsheets/d/${id}/edit`;
};

export async function fetchWorkbook(source: SheetSource): Promise<SheetTab[]> {
  const response = await fetch(
    `https://docs.google.com/spreadsheets/d/${sheetId(source)}/export?format=xlsx`,
    { cache: "no-store", signal: AbortSignal.timeout(25_000) },
  );
  if (response.status === 429)
    throw new Error("Google kısa süreliğine sınırladı, birazdan tekrar denenecek.");
  // A sheet that is not readable by link answers with an HTML sign-in page.
  if (!response.ok || !response.headers.get("content-type")?.includes("spreadsheetml"))
    throw new Error("Tablo okunamadı. Drive'daki paylaşım ayarını kontrol edin.");
  return (await readWorkbook(Buffer.from(await response.arrayBuffer()))) as SheetTab[];
}
