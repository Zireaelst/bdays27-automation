// Telegram redelivers an update if our response is slow or lost; writes must not run twice.
import type { DB } from "@/lib/db";
import { getSetting, setSetting } from "@/lib/services/core";

const KEY = "telegram_seen_updates";
const KEEP = 50;

/** Records the update and returns false if it had already been processed. */
export function claimUpdate(updateId: number, db: DB): boolean {
  const seen = (getSetting(KEY, db) ?? "").split(",").filter(Boolean);
  if (seen.includes(String(updateId))) return false;
  setSetting(KEY, [...seen, updateId].slice(-KEEP).join(","), db);
  return true;
}
