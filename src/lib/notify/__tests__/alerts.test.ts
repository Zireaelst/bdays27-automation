import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.hoisted(() => {
  process.env.DATABASE_PATH = ":memory:";
});

import { createDb, type DB } from "@/lib/db";
import * as s from "@/lib/db/schema";
import { sendOverdueTaskAlert } from "../alerts";

const now = new Date(2027, 0, 20, 8, 30);
const tomorrow = new Date(2027, 0, 21, 8, 30);
const fetchMock = vi.fn<typeof fetch>(async () => new Response("{}", { status: 200 }));
const sentText = () => JSON.parse(String(fetchMock.mock.lastCall![1]!.body)).text as string;
let db: DB;

beforeEach(() => {
  db = createDb(":memory:");
  migrate(db, { migrationsFolder: "drizzle" });
  db.insert(s.tasks).values([
    { title: "late <one>", dueDate: "2027-01-18" },
    { title: "due today", dueDate: "2027-01-20" },
    { title: "finished", dueDate: "2027-01-10", status: "done" },
  ]).run();
  fetchMock.mockClear();
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("TELEGRAM_BOT_TOKEN", "test-token");
  vi.stubEnv("TELEGRAM_CHAT_ID", "42");
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("sendOverdueTaskAlert", () => {
  it("alerts only overdue open tasks, once per day", async () => {
    expect(await sendOverdueTaskAlert({ db, now })).toMatchObject({ outcome: "sent", count: 1 });
    expect(sentText()).toContain("late &lt;one&gt;");
    expect(sentText()).not.toContain("due today");
    expect(await sendOverdueTaskAlert({ db, now })).toMatchObject({ outcome: "none" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("includes newly overdue tasks and repeats old ones the next day", async () => {
    await sendOverdueTaskAlert({ db, now });
    expect(await sendOverdueTaskAlert({ db, now: tomorrow })).toMatchObject({ outcome: "sent", count: 2 });
  });

  it("retries after a failed send", async () => {
    fetchMock.mockResolvedValueOnce(new Response("nope", { status: 500 }));
    expect((await sendOverdueTaskAlert({ db, now })).outcome).toBe("failed");
    expect((await sendOverdueTaskAlert({ db, now })).outcome).toBe("sent");
  });

  it("records nothing when Telegram is not configured", async () => {
    vi.stubEnv("TELEGRAM_BOT_TOKEN", "");
    expect((await sendOverdueTaskAlert({ db, now })).outcome).toBe("skipped");
    expect(db.select().from(s.notifications).all()).toEqual([]);
  });
});
