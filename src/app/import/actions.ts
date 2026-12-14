"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAuth } from "@/lib/auth/require";
import { db } from "@/lib/db";
import { LEAD_KINDS } from "@/lib/domain/constants";
import { parseCsv } from "@/lib/import/csv";
import { DEDUPE_MODES, IMPORT_FIELDS } from "@/lib/import/fields";
import { toSavedMapping } from "@/lib/import/guess";
import { runImport, type ImportReport } from "@/lib/import/run";
import { LAST_MAPPING_KEY, MAX_CSV_BYTES } from "@/lib/import/saved";
import { setSetting } from "@/lib/services/core";

const requestSchema = z.object({
  csvText: z.string().min(1).max(MAX_CSV_BYTES),
  mapping: z.array(z.enum(IMPORT_FIELDS)),
  defaultKind: z.enum(LEAD_KINDS),
  mode: z.enum(DEDUPE_MODES),
  fileName: z.string().max(200).optional(),
});
export type ImportRequest = z.input<typeof requestSchema>;
export type ImportResponse =
  { ok: true; report: ImportReport } | { ok: false; error: string };

async function handle(
  request: ImportRequest,
  dryRun: boolean,
): Promise<ImportResponse> {
  await requireAuth();
  const parsed = requestSchema.safeParse(request);
  if (!parsed.success)
    return { ok: false, error: "Geçersiz istek. Dosyayı yeniden yükleyin." };
  const { csvText, mapping, ...options } = parsed.data;

  const csv = parseCsv(csvText);
  if (!csv.rows.length) return { ok: false, error: "Dosyada veri satırı yok." };
  if (mapping.length !== csv.headers.length)
    return { ok: false, error: "Kolon eşlemesi dosyayla uyuşmuyor." };
  if (!mapping.includes("name"))
    return { ok: false, error: "Bir kolonu “Kayıt adı” olarak eşleyin." };

  try {
    const report = await runImport(
      { ...options, mapping, rows: csv.rows },
      db,
      { dryRun },
    );
    if (!dryRun) {
      await setSetting(
        LAST_MAPPING_KEY,
        JSON.stringify({
          columns: toSavedMapping(csv.headers, mapping),
          defaultKind: options.defaultKind,
          mode: options.mode,
        }),
        db,
      );
      revalidatePath("/", "layout");
    }
    return { ok: true, report };
  } catch (e) {
    console.error("[import] failed", e);
    return {
      ok: false,
      error: "İçe aktarma başarısız oldu; hiçbir değişiklik kaydedilmedi.",
    };
  }
}

export async function previewImport(request: ImportRequest) {
  return handle(request, true);
}

export async function commitImport(request: ImportRequest) {
  return handle(request, false);
}
