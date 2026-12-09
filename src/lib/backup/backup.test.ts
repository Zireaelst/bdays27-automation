import Database from "better-sqlite3";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { backupDatabase } from ".";

let dir: string;
let source: string;
let live: Database.Database;
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "bdays27-backup-"));
  source = path.join(dir, "app.db");
  live = new Database(source);
  live.pragma("journal_mode = WAL");
  live.exec("create table t (v text); insert into t values ('in the WAL')");
});
afterEach(() => {
  live.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

const at = (day: number) => new Date(2026, 0, day, 9, 5);

describe("backupDatabase", () => {
  it("copies uncheckpointed data from a database that is still open", async () => {
    const { target } = await backupDatabase(source, { now: at(1) });
    expect(target).toBe(path.join(dir, "backups", "app-20260101-0905.db"));
    const copy = new Database(target, { readonly: true });
    expect(copy.prepare("select v from t").all()).toEqual([{ v: "in the WAL" }]);
    copy.close();
    expect(fs.readdirSync(path.join(dir, "backups"))).toEqual(["app-20260101-0905.db"]);
  });

  it("keeps the newest 14 and leaves other files alone", async () => {
    fs.mkdirSync(path.join(dir, "backups"));
    fs.writeFileSync(path.join(dir, "backups", "manual-copy.db"), "");
    for (let day = 1; day <= 16; day++) await backupDatabase(source, { now: at(day) });
    const files = fs.readdirSync(path.join(dir, "backups")).sort();
    expect(files).toHaveLength(15);
    expect(files[0]).toBe("app-20260103-0905.db");
    expect(files).toContain("manual-copy.db");
  });

  it("fails on a missing source without creating anything", async () => {
    const missing = path.join(dir, "nope", "app.db");
    await expect(backupDatabase(missing)).rejects.toThrow();
    expect(fs.existsSync(path.join(dir, "nope"))).toBe(false);
  });
});
