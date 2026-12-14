import "../src/lib/notify/load-env";
import { createDb } from "../src/lib/db";
import { migrateDb } from "../src/lib/db/migrate";

const url = process.env.DATABASE_URL_DIRECT ?? process.env.DATABASE_URL;
if (url) process.env.DATABASE_URL = url;

migrateDb(createDb())
  .then(() => {
    console.log(
      "migrations applied →",
      url ? new URL(url).host : (process.env.PGLITE_DIR ?? "data/pglite"),
    );
    process.exit(0);
  })
  .catch((e) => {
    console.error("migration failed:", e instanceof Error ? e.message : e);
    process.exit(1);
  });
