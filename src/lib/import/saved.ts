import { z } from "zod";
import { LEAD_KINDS } from "@/lib/domain/constants";
import { DEDUPE_MODES, IMPORT_FIELDS } from "./fields";

export const LAST_MAPPING_KEY = "import_last_mapping";

export const savedImportSchema = z.object({
  columns: z.record(z.string(), z.enum(IMPORT_FIELDS)),
  defaultKind: z.enum(LEAD_KINDS),
  mode: z.enum(DEDUPE_MODES),
});
export type SavedImport = z.infer<typeof savedImportSchema>;

/** Tolerates a missing or outdated setting. */
export function readSavedImport(raw: string | null): SavedImport | null {
  try {
    return savedImportSchema.safeParse(JSON.parse(raw ?? "null")).data ?? null;
  } catch {
    return null;
  }
}

/** Server Actions accept 1 MB by default; stay safely below it. */
export const MAX_CSV_BYTES = 800_000;
