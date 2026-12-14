import { getTableName } from "drizzle-orm";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createPgliteDb, schema as s, type DB } from "@/lib/db";
import { createTestDb } from "@/lib/db/migrate";
import { backupDatabase, dumpDatabase, restoreDatabase } from ".";

let dir: string;
let db: DB;
beforeEach(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "bdays27-backup-"));
  db = await createTestDb();
});
afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));
const at = (day: number) => new Date(2026, 0, day, 9, 5);

describe("backupDatabase", () => {
  it("snapshots every table while open and restores foreign keys, JSON and sequences", async () => {
    await db.insert(s.teamMembers).values({ id: 11, name: "Ayşe" });
    await db.insert(s.leads).values({
      id: 27,
      name: "Demo",
      kind: "sponsor",
      ownerId: 11,
      tags: ["a", "b"],
    });
    await db
      .insert(s.tierDeliverableTemplates)
      .values({ id: 5, tier: "gold", title: "Logo", direction: "from_us" });
    await db.insert(s.deliverables).values({
      leadId: 27,
      templateId: 5,
      title: "Logo",
      direction: "from_us",
    });
    const { target } = await backupDatabase(db, { dir, now: at(1) });
    expect(target).toBe(path.join(dir, "backup-20260101-0905.json"));
    const dump = JSON.parse(fs.readFileSync(target, "utf8"));
    expect(Object.keys(dump).sort()).toEqual(
      Object.values(s)
        .map((t) => getTableName(t))
        .sort(),
    );
    const copy = await createTestDb();
    await restoreDatabase(dump, copy);
    expect(await dumpDatabase(copy)).toEqual(dump);
    const [lead] = await copy
      .insert(s.leads)
      .values({ name: "Second", kind: "speaker" })
      .returning();
    expect(lead.id).toBe(28);
  });
  it("keeps the newest 14 and leaves other files alone", async () => {
    fs.writeFileSync(path.join(dir, "manual-copy.json"), "");
    for (let day = 1; day <= 16; day++)
      await backupDatabase(db, { dir, now: at(day) });
    const files = fs.readdirSync(dir).sort();
    expect(files).toHaveLength(15);
    expect(files[0]).toBe("backup-20260103-0905.json");
    expect(files).toContain("manual-copy.json");
  });
  it("fails on an unmigrated source without writing anything", async () => {
    await expect(backupDatabase(createPgliteDb(), { dir })).rejects.toThrow();
    expect(fs.readdirSync(dir)).toEqual([]);
  });
  it("rejects an incomplete dump or a nonempty database", async () => {
    const data = await dumpDatabase(db);
    await expect(restoreDatabase({}, db)).rejects.toThrow(/Invalid backup/);
    await db.insert(s.settings).values({ key: "existing", value: "keep" });
    await expect(restoreDatabase(data, db)).rejects.toThrow(/empty/);
    expect(await db.select().from(s.settings)).toEqual([
      { key: "existing", value: "keep" },
    ]);
  });
  it("rolls back earlier inserts if a child references a missing parent", async () => {
    await db.insert(s.teamMembers).values({ name: "Original" });
    await db.insert(s.leads).values({ kind: "speaker", name: "Broken" });
    const data = await dumpDatabase(db);
    data.leads[0].ownerId = 777;
    const copy = await createTestDb();
    await expect(restoreDatabase(data, copy)).rejects.toThrow();
    expect(await copy.select().from(s.teamMembers)).toEqual([]);
  });
});
