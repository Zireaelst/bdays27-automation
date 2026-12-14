import path from "node:path";
import { migrate as migratePglite } from "drizzle-orm/pglite/migrator";
import { migrate as migratePostgres } from "drizzle-orm/postgres-js/migrator";
import type { PgliteDatabase } from "drizzle-orm/pglite";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import { PGlite } from "@electric-sql/pglite";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import { type DB } from "./index";
import * as schema from "./schema";

export const MIGRATIONS_FOLDER = path.resolve(process.cwd(), "drizzle");

/** Apply drizzle/ migrations to either driver. */
export async function migrateDb(db: DB, migrationsFolder = MIGRATIONS_FOLDER) {
  const session = (
    db as unknown as { session: { constructor: { name: string } } }
  ).session;
  if (session.constructor.name.startsWith("PgliteSession")) {
    await migratePglite(db as unknown as PgliteDatabase, { migrationsFolder });
  } else {
    await migratePostgres(db as unknown as PostgresJsDatabase, {
      migrationsFolder,
    });
  }
}

let template: Promise<Blob> | undefined;

/** Fresh in-memory Postgres with every migration applied. For tests (cloned from a migrated snapshot). */
export async function createTestDb(): Promise<DB> {
  template ??= (async () => {
    const pg = new PGlite();
    await migrateDb(drizzlePglite(pg, { schema }) as unknown as DB);
    const dump = await pg.dumpDataDir("none");
    await pg.close();
    return dump;
  })();
  const pg = new PGlite({ loadDataDir: await template });
  return drizzlePglite(pg, { schema }) as unknown as DB;
}
