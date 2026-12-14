import fs from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import { drizzle as drizzlePostgres } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

/**
 * Any Drizzle Postgres database or transaction with our schema. Production talks to
 * Supabase (postgres-js); local dev and tests run an embedded PGlite (Postgres in WASM).
 * Transactions (`tx`) satisfy this type too: pass `tx`, never the outer `db`, inside one.
 */
export type DB = PgDatabase<PgQueryResultHKT, typeof schema>;

/** Postgres server (Supabase). Uses the transaction pooler friendly settings. */
export function createPostgresDb(url: string): DB {
  const client = postgres(url, {
    prepare: false, // required by Supabase's transaction pooler (port 6543)
    max: Number(process.env.DATABASE_POOL_MAX ?? 3),
    idle_timeout: 20,
    connect_timeout: 15,
    onnotice: () => {},
  });
  return drizzlePostgres(client, { schema }) as unknown as DB;
}

/** Embedded Postgres. `dir` undefined → in-memory (tests). */
export function createPgliteDb(dir?: string): DB {
  if (dir)
    fs.mkdirSync(path.resolve(/* turbopackIgnore: true */ dir), {
      recursive: true,
    });
  return drizzlePglite(new PGlite(dir), { schema }) as unknown as DB;
}

/** DATABASE_URL set → Postgres server; otherwise a local PGlite directory. */
export function createDb(): DB {
  const url = process.env.DATABASE_URL;
  if (url) return createPostgresDb(url);
  return createPgliteDb(process.env.PGLITE_DIR ?? "data/pglite");
}

const globalForDb = globalThis as unknown as { __bdaysDb?: DB };

/** Process-wide singleton, created on first use (survives Next dev hot reloads). */
export const db: DB = new Proxy({} as DB, {
  get(_target, prop) {
    const real = (globalForDb.__bdaysDb ??= createDb());
    const value = Reflect.get(real as object, prop, real);
    return typeof value === "function" ? value.bind(real) : value;
  },
});

export { schema };
