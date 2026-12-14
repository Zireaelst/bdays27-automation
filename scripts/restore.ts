import "../src/lib/notify/load-env";
import { readFileSync } from "node:fs";
import { restoreDatabase } from "../src/lib/backup";

async function main() {
  const file = process.argv[2];
  if (!file) throw new Error("Usage: npm run db:restore -- <file>");
  await restoreDatabase(JSON.parse(readFileSync(file, "utf8")));
  console.log("Restored", file);
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(
      "restore failed:",
      error instanceof Error ? error.message : error,
    );
    process.exit(1);
  });
