import { beforeEach, expect, it, vi } from "vitest";
import type { DB } from "@/lib/db";
import { createTestDb } from "@/lib/db/migrate";

const testDb = vi.hoisted(() => ({ current: undefined as unknown as DB }));
vi.mock("@/lib/db", async (orig) => ({
  ...(await orig<typeof import("@/lib/db")>()),
  db: new Proxy({} as DB, {
    get(_target, prop) {
      const value = Reflect.get(testDb.current, prop, testDb.current);
      return typeof value === "function" ? value.bind(testDb.current) : value;
    },
  }),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import { db } from "@/lib/db";
import { leads, meetings } from "@/lib/db/schema";
import { closeMeeting } from "./actions";

beforeEach(async () => {
  testDb.current = await createTestDb();
});

it("closes a planned meeting once and ignores a stale second submit", async () => {
  const [lead] = await db
    .insert(leads)
    .values({ kind: "sponsor", name: "Acme" })
    .returning();
  const [meeting] = await db
    .insert(meetings)
    .values({
      leadId: lead.id,
      title: "Intro",
      scheduledAt: "2027-01-01T09:00:00.000Z",
    })
    .returning();
  const submit = (status: string) => {
    const form = new FormData();
    form.set("id", String(meeting.id));
    form.set("status", status);
    return closeMeeting(form);
  };
  await submit("done");
  await submit("cancelled");
  expect((await db.select().from(meetings))[0].status).toBe("done");
});
