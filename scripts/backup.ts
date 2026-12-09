// npm run db:backup → data/backups/app-YYYYMMDD-HHMM.db (keeps the last 14)
import "../src/lib/notify/load-env"; // honour DATABASE_PATH from .env.local, like the app does
import { backupDatabase } from "../src/lib/backup";

backupDatabase(process.env.DATABASE_PATH ?? "data/app.db")
  .then(({ target, removed }) => console.log(`backup → ${target}${removed.length ? ` (${removed.length} old removed)` : ""}`))
  .catch((e) => {
    console.error("backup failed:", e instanceof Error ? e.message : e);
    process.exitCode = 1;
  });
