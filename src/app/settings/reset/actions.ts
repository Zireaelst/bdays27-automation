"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAuth } from "@/lib/auth/require";
import { backupDatabase } from "@/lib/backup";
import { db } from "@/lib/db";
import { logActivity } from "@/lib/services/core";
import { clearAllData } from "@/lib/services/reset";

const flag = z
  .union([z.literal("on"), z.undefined()])
  .transform((v) => v === "on");
const schema = z.object({
  confirm: z
    .string()
    .refine(
      (v) => v.trim().toLocaleUpperCase("tr") === "SİL",
      "Onay için “SİL” yazın.",
    ),
  keepTemplates: flag,
  keepTierPresets: flag,
  keepSettings: flag,
  backupDownloaded: flag,
});

export type ResetResult = { error: string | null; backup?: string };

/** Backs up the database, then wipes all working data. The backup is mandatory: if it fails nothing is deleted. */
export async function clearDemoData(form: FormData): Promise<ResetResult> {
  await requireAuth();
  const parsed = schema.safeParse(Object.fromEntries(form), {
    error: z.locales.tr().localeError,
  });
  if (!parsed.success)
    return { error: parsed.error.issues.map((i) => i.message).join(" ") };
  const { keepTemplates, keepTierPresets, keepSettings, backupDownloaded } =
    parsed.data;
  const opts = { keepTemplates, keepTierPresets, keepSettings };
  let backup: string | undefined;
  try {
    if (process.env.VERCEL) {
      // Read-only filesystem: the user downloads /api/backup first and confirms it.
      if (!backupDownloaded)
        return {
          error: "Önce yedeği indirip “Yedeği indirdim” kutusunu işaretleyin.",
        };
    } else {
      backup = (await backupDatabase(db)).target;
    }
  } catch (e) {
    return {
      error: `Yedek alınamadı, hiçbir şey silinmedi: ${e instanceof Error ? e.message : e}`,
    };
  }
  await clearAllData(db, opts);
  // The log was just wiped, so this is the first entry of the clean database.
  await logActivity({
    entityType: "settings",
    action: "data_cleared",
    details: { ...opts, backup: backup ?? "downloaded" },
  });
  for (const p of [
    "/",
    "/leads",
    "/deliverables",
    "/sponsorships",
    "/tasks",
    "/meetings",
    "/team",
    "/today",
    "/followups",
    "/settings",
    "/program",
    "/logistics",
  ])
    revalidatePath(p);
  revalidatePath("/leads/[id]", "page");
  return { error: null, backup };
}
