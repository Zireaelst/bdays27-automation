// Consistent SQLite backups through the online backup API: safe while the app is writing.
import Database from "better-sqlite3";
import { format } from "date-fns";
import fs from "node:fs";
import path from "node:path";

export const KEEP_BACKUPS = 14;
const BACKUP_NAME = /^app-\d{8}-\d{4}\.db$/;

/** Writes <db dir>/backups/app-YYYYMMDD-HHMM.db and deletes all but the newest `keep`. */
export async function backupDatabase(source: string, { now = new Date(), keep = KEEP_BACKUPS } = {}) {
  const dir = path.join(path.dirname(source), "backups");
  const target = path.join(dir, `app-${format(now, "yyyyMMdd-HHmm")}.db`);
  const partial = `${target}.partial`;

  // fileMustExist: a wrong path must fail instead of "backing up" a new empty database.
  const db = new Database(source, { fileMustExist: true });
  try {
    fs.mkdirSync(dir, { recursive: true });
    await db.backup(partial);
    const copy = new Database(partial);
    try {
      copy.pragma("journal_mode = DELETE"); // a backup should be a single self-contained file
      const check = copy.pragma("quick_check", { simple: true });
      if (check !== "ok") throw new Error(`Backup failed integrity check: ${check}`);
    } finally {
      copy.close();
    }
    fs.renameSync(partial, target);
  } finally {
    db.close();
    fs.rmSync(partial, { force: true });
  }

  // Timestamped names sort chronologically. Other files in the folder are never touched.
  const removed = fs.readdirSync(dir).filter((f) => BACKUP_NAME.test(f)).sort().slice(0, -keep);
  for (const file of removed) fs.rmSync(path.join(dir, file));
  return { target, removed };
}
