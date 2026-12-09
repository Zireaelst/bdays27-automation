import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { beforeAll, expect, it, vi } from "vitest";

vi.hoisted(() => {
  process.env.DATABASE_PATH = ":memory:";
});
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import { db } from "@/lib/db";
import { leads, meetings } from "@/lib/db/schema";
import { closeMeeting } from "./actions";

beforeAll(() => migrate(db, { migrationsFolder: "drizzle" }));

it("closes a planned meeting once and ignores a stale second submit", async () => {
  const lead = db.insert(leads).values({ kind: "sponsor", name: "Acme" }).returning().get();
  const meeting = db.insert(meetings).values({ leadId: lead.id, title: "Intro", scheduledAt: "2027-01-01T09:00:00.000Z" }).returning().get();
  const submit = (status: string) => {
    const form = new FormData();
    form.set("id", String(meeting.id));
    form.set("status", status);
    return closeMeeting(form);
  };
  await submit("done");
  await submit("cancelled");
  expect(db.select().from(meetings).get()!.status).toBe("done");
});
