import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import type { SQLiteTable } from "drizzle-orm/sqlite-core";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.hoisted(() => {
  process.env.DATABASE_PATH = ":memory:";
});

import { createDb, type DB } from "@/lib/db";
import * as s from "@/lib/db/schema";
import { clearAllData } from "../reset";

let db: DB;
beforeEach(() => {
  db = createDb(":memory:");
  migrate(db, { migrationsFolder: path.resolve(__dirname, "../../../../drizzle") });
  const m = db.insert(s.teamMembers).values({ name: "A" }).returning().get();
  const l = db.insert(s.leads).values({ kind: "sponsor", name: "X", ownerId: m.id }).returning().get();
  db.insert(s.contacts).values({ leadId: l.id, name: "C" }).run();
  db.insert(s.sponsorships).values({ leadId: l.id, tier: "gold" }).run();
  db.insert(s.deliverables).values({ leadId: l.id, direction: "from_us", title: "d" }).run();
  db.insert(s.touchpoints).values({ leadId: l.id, channel: "email", direction: "outbound", occurredAt: "2027-01-01" }).run();
  db.insert(s.tasks).values({ title: "t", assigneeId: m.id }).run();
  db.insert(s.meetings).values({ leadId: l.id, title: "m", scheduledAt: "2027-01-01" }).run();
  const ses = db.insert(s.sessions).values({ title: "s" }).returning().get();
  db.insert(s.sessionSpeakers).values({ sessionId: ses.id, leadId: l.id }).run();
  db.insert(s.speakerLogistics).values({ leadId: l.id }).run();
  db.insert(s.activityLog).values({ entityType: "lead", action: "created" }).run();
  db.insert(s.notifications).values({ channel: "in_app", kind: "k", dedupeKey: "1" }).run();
  db.insert(s.templates).values({ name: "t", channel: "email", language: "tr", body: "b" }).run();
  db.insert(s.tierDeliverableTemplates).values({ tier: "gold", direction: "from_us", title: "p" }).run();
  db.insert(s.settings).values({ key: "event_date", value: "2027-05-15" }).run();
});

const count = (t: SQLiteTable) => db.select().from(t).all().length;

describe("clearAllData", () => {
  it("deletes working data and keeps what was asked", () => {
    clearAllData(db, { keepTemplates: true, keepTierPresets: true, keepSettings: true });
    for (const t of [s.leads, s.contacts, s.sponsorships, s.deliverables, s.touchpoints, s.tasks, s.meetings, s.sessions, s.sessionSpeakers, s.speakerLogistics, s.activityLog, s.notifications, s.teamMembers]) expect(count(t)).toBe(0);
    expect([count(s.templates), count(s.tierDeliverableTemplates), count(s.settings)]).toEqual([1, 1, 1]);
  });
  it("can wipe templates, presets and settings too", () => {
    clearAllData(db, { keepTemplates: false, keepTierPresets: false, keepSettings: false });
    expect([count(s.templates), count(s.tierDeliverableTemplates), count(s.settings)]).toEqual([0, 0, 0]);
  });
});
