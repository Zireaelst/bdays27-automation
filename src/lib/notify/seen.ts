// Telegram redelivers an update if our response is slow or lost; writes must not run twice.
import type { DB } from "@/lib/db";
import { eq } from "drizzle-orm";
import { settings } from "@/lib/db/schema";
import { setSetting } from "@/lib/services/core";

const KEY = "telegram_seen_updates";
const KEEP = 50;

/** Records the update and returns false if it had already been processed. */
export async function claimUpdate(updateId: number, db: DB): Promise<boolean> {
  return db.transaction(async (tx) => {
    await tx
      .insert(settings)
      .values({ key: KEY, value: "" })
      .onConflictDoNothing();
    const [row] = await tx
      .select()
      .from(settings)
      .where(eq(settings.key, KEY))
      .for("update");
    const seen = row.value.split(",").filter(Boolean);
    if (seen.includes(String(updateId))) return false;
    await setSetting(KEY, [...seen, updateId].slice(-KEEP).join(","), tx);
    return true;
  });
}
