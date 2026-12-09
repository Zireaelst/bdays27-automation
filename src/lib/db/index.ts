import Database from "better-sqlite3";
import { drizzle, type BetterSQLite3Database } from "drizzle-orm/better-sqlite3";
import fs from "node:fs";
import path from "node:path";
import * as schema from "./schema";

export type DB = BetterSQLite3Database<typeof schema>;

export function createDb(file = process.env.DATABASE_PATH ?? "data/app.db"): DB {
  if (file !== ":memory:") fs.mkdirSync(path.dirname(path.resolve(/* turbopackIgnore: true */ file)), { recursive: true });
  const sqlite = new Database(file);
  sqlite.pragma("journal_mode = WAL");
  sqlite.pragma("foreign_keys = ON");
  return drizzle(sqlite, { schema });
}

const globalForDb = globalThis as unknown as { __bdaysDb?: DB };

/** Process-wide singleton (survives Next dev hot reloads). */
export const db: DB = globalForDb.__bdaysDb ?? (globalForDb.__bdaysDb = createDb());

export { schema };
