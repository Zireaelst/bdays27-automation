import "../src/lib/notify/load-env";
import { backupDatabase } from "../src/lib/backup";

backupDatabase()
  .then(({ target, removed }) => {
    console.log(`backup → ${target} (${removed.length} old removed)`);
    process.exit(0);
  })
  .catch((error) => {
    console.error(
      "backup failed:",
      error instanceof Error ? error.message : error,
    );
    process.exit(1);
  });
