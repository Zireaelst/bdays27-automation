import { format } from "date-fns";
import { getTableColumns, getTableName, sql } from "drizzle-orm";
import type { PgTable } from "drizzle-orm/pg-core";
import fs from "node:fs";
import path from "node:path";
import { db as defaultDb, schema as s, type DB } from "@/lib/db";

export const KEEP_BACKUPS = 14;
const BACKUP_NAME = /^backup-\d{8}-\d{4}\.json$/;

// Parents precede their children. The file uses SQL table names and Drizzle field names.
const tables: PgTable[] = [
  s.teamMembers,
  s.leads,
  s.contacts,
  s.touchpoints,
  s.sponsorships,
  s.tierDeliverableTemplates,
  s.deliverables,
  s.sessions,
  s.sessionSpeakers,
  s.speakerLogistics,
  s.meetings,
  s.tasks,
  s.templates,
  s.activityLog,
  s.notifications,
  s.settings,
  s.loginAttempts,
];
type Dump = Record<string, Record<string, unknown>[]>;

/** Read one consistent snapshot without touching the filesystem. */
export async function dumpDatabase(db: DB = defaultDb): Promise<Dump> {
  return db.transaction(
    async (tx) => {
      const dump: Dump = {};
      for (const table of tables)
        dump[getTableName(table)] = await tx.select().from(table);
      return dump;
    },
    { isolationLevel: "repeatable read", accessMode: "read only" },
  );
}

export async function backupDatabase(
  db: DB = defaultDb,
  { dir = "data/backups", now = new Date(), keep = KEEP_BACKUPS } = {},
) {
  const root = path.resolve(/* turbopackIgnore: true */ dir);
  const target = path.join(root, `backup-${format(now, "yyyyMMdd-HHmm")}.json`);
  const partial = `${target}.${process.pid}.partial`;
  const data = JSON.stringify(await dumpDatabase(db));
  fs.mkdirSync(root, { recursive: true });
  try {
    fs.writeFileSync(partial, data, { mode: 0o600 });
    fs.renameSync(partial, target);
  } finally {
    fs.rmSync(partial, { force: true });
  }
  const removed = fs
    .readdirSync(root)
    .filter((f) => BACKUP_NAME.test(f))
    .sort()
    .slice(0, -keep);
  for (const file of removed) fs.rmSync(path.join(root, file));
  return { target, removed };
}

function validateDump(data: unknown): asserts data is Dump {
  if (
    !data ||
    typeof data !== "object" ||
    Object.keys(data).length !== tables.length
  )
    throw new Error("Invalid backup table list");
  for (const table of tables) {
    const name = getTableName(table);
    const rows = (data as Dump)[name];
    const fields = Object.keys(getTableColumns(table));
    if (
      !Array.isArray(rows) ||
      rows.some(
        (row) =>
          !row ||
          typeof row !== "object" ||
          Object.keys(row).length !== fields.length ||
          fields.some((key) => !Object.hasOwn(row, key)),
      )
    )
      throw new Error("Invalid backup for " + name);
  }
}

/** Restore a dump into an already migrated, empty database. */
export async function restoreDatabase(data: unknown, db: DB = defaultDb) {
  validateDump(data);
  await db.transaction(async (tx) => {
    // Exclude concurrent writers between the emptiness check and the last insert.
    await tx.execute(
      sql`lock table ${sql.join(tables, sql`, `)} in share row exclusive mode`,
    );
    for (const table of tables) {
      if ((await tx.select().from(table).limit(1)).length)
        throw new Error(
          "Database must be empty. Found rows in " + getTableName(table),
        );
    }
    for (const table of tables) {
      const rows = data[getTableName(table)];
      for (let i = 0; i < rows.length; i += 500)
        await tx.insert(table).values(rows.slice(i, i + 500));
    }
    // Sequence changes aren't rolled back by Postgres. Only apply after all inserts succeed.
    for (const table of tables) {
      const { id } = getTableColumns(table);
      if (id)
        await tx.execute(
          sql`select setval(pg_get_serial_sequence(${getTableName(table)}, 'id'), coalesce(max(${id}),1), max(${id}) is not null) from ${table}`,
        );
    }
  });
}
