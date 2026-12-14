import { createTestDb } from "@/lib/db/migrate";
import type { PgTable } from "drizzle-orm/pg-core";
import { beforeEach, describe, expect, it } from "vitest";

import { type DB } from "@/lib/db";
import * as s from "@/lib/db/schema";
import { clearAllData } from "../reset";

let db: DB;
beforeEach(async () => {
  db = await createTestDb();
  const [m] = await db.insert(s.teamMembers).values({ name: "A" }).returning();
  const [l] = await db
    .insert(s.leads)
    .values({ kind: "sponsor", name: "X", ownerId: m.id })
    .returning();
  await db.insert(s.contacts).values({ leadId: l.id, name: "C" });
  await db.insert(s.sponsorships).values({ leadId: l.id, tier: "gold" });
  await db
    .insert(s.deliverables)
    .values({ leadId: l.id, direction: "from_us", title: "d" });
  await db.insert(s.touchpoints).values({
    leadId: l.id,
    channel: "email",
    direction: "outbound",
    occurredAt: "2027-01-01",
  });
  await db.insert(s.tasks).values({ title: "t", assigneeId: m.id });
  await db
    .insert(s.meetings)
    .values({ leadId: l.id, title: "m", scheduledAt: "2027-01-01" });
  const [ses] = await db.insert(s.sessions).values({ title: "s" }).returning();
  await db
    .insert(s.sessionSpeakers)
    .values({ sessionId: ses.id, leadId: l.id });
  await db.insert(s.speakerLogistics).values({ leadId: l.id });
  await db
    .insert(s.activityLog)
    .values({ entityType: "lead", action: "created" });
  await db
    .insert(s.notifications)
    .values({ channel: "in_app", kind: "k", dedupeKey: "1" });
  await db
    .insert(s.templates)
    .values({ name: "t", channel: "email", language: "tr", body: "b" });
  await db
    .insert(s.tierDeliverableTemplates)
    .values({ tier: "gold", direction: "from_us", title: "p" });
  await db
    .insert(s.settings)
    .values({ key: "event_date", value: "2027-05-15" });
});

const count = async (t: PgTable) => (await db.select().from(t)).length;

describe("clearAllData", () => {
  it("deletes working data and keeps what was asked", async () => {
    await clearAllData(db, {
      keepTemplates: true,
      keepTierPresets: true,
      keepSettings: true,
    });
    for (const t of [
      s.leads,
      s.contacts,
      s.sponsorships,
      s.deliverables,
      s.touchpoints,
      s.tasks,
      s.meetings,
      s.sessions,
      s.sessionSpeakers,
      s.speakerLogistics,
      s.activityLog,
      s.notifications,
      s.teamMembers,
    ])
      expect(await count(t)).toBe(0);
    expect([
      await count(s.templates),
      await count(s.tierDeliverableTemplates),
      await count(s.settings),
    ]).toEqual([1, 1, 1]);
  });
  it("can wipe templates, presets and settings too", async () => {
    await clearAllData(db, {
      keepTemplates: false,
      keepTierPresets: false,
      keepSettings: false,
    });
    expect([
      await count(s.templates),
      await count(s.tierDeliverableTemplates),
      await count(s.settings),
    ]).toEqual([0, 0, 0]);
  });
});
