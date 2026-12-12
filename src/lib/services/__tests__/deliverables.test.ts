import { eq } from "drizzle-orm";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.hoisted(() => {
  process.env.DATABASE_PATH = ":memory:";
});

import { createDb, type DB } from "@/lib/db";
import { activityLog, deliverables, leads, sponsorships, tierDeliverableTemplates } from "@/lib/db/schema";
import { changeStage, setSetting } from "../core";
import { applyTierTemplates, dueDateFor } from "../deliverables";

let db: DB;
beforeEach(() => {
  db = createDb(":memory:");
  migrate(db, { migrationsFolder: path.resolve(__dirname, "../../../../drizzle") });
  setSetting("event_date", "2027-05-15", db);
  db.insert(tierDeliverableTemplates).values([
    { tier: "gold", direction: "from_them", title: "Logo", daysBeforeEvent: 45, sortOrder: 0 },
    { tier: "gold", direction: "from_us", title: "Teşekkür", daysBeforeEvent: null, sortOrder: 1 },
    { tier: "silver", direction: "from_them", title: "Logo", daysBeforeEvent: 30, sortOrder: 0 },
  ]).run();
});

const sponsor = (tier: string | null, stage = "negotiation", kind = "sponsor") => {
  const id = db.insert(leads).values({ kind, name: "Acme", stage }).returning().get().id;
  if (tier) db.insert(sponsorships).values({ leadId: id, tier }).run();
  return id;
};
const items = (leadId: number) => db.select().from(deliverables).where(eq(deliverables.leadId, leadId)).all();

describe("dueDateFor", () => {
  it("subtracts days from the event date", () => {
    expect(dueDateFor("2027-05-15", 45)).toBe("2027-03-31");
    expect(dueDateFor("2027-03-01", 1)).toBe("2027-02-28");
    expect(dueDateFor("2027-05-15", 0)).toBe("2027-05-15");
  });
  it("returns null without days or a valid event date", () => {
    expect(dueDateFor("2027-05-15", null)).toBeNull();
    expect(dueDateFor(null, 5)).toBeNull();
    expect(dueDateFor("soon", 5)).toBeNull();
  });
});

describe("applyTierTemplates", () => {
  it("creates items for the tier with computed due dates", () => {
    const id = sponsor("gold");
    expect(applyTierTemplates(id, db)).toBe(2);
    expect(items(id).map((i) => [i.title, i.dueDate])).toEqual([["Logo", "2027-03-31"], ["Teşekkür", null]]);
  });
  it("is idempotent and only adds missing templates", () => {
    const id = sponsor("gold");
    applyTierTemplates(id, db);
    expect(applyTierTemplates(id, db)).toBe(0);
    db.insert(tierDeliverableTemplates).values({ tier: "gold", direction: "from_us", title: "Yeni", daysBeforeEvent: 7, sortOrder: 2 }).run();
    expect(applyTierTemplates(id, db)).toBe(1);
    expect(items(id)).toHaveLength(3);
  });
  it("does nothing without a tier or lead", () => {
    expect(applyTierTemplates(sponsor(null), db)).toBe(0);
    expect(applyTierTemplates(999, db)).toBe(0);
  });
});

describe("changeStage hook", () => {
  it("applies the tier checklist when a sponsor is won and logs it", () => {
    const id = sponsor("silver");
    changeStage(id, "won", db);
    expect(items(id)).toHaveLength(1);
    expect(db.select().from(activityLog).all().map((a) => a.action)).toContain("deliverables_generated");
  });
  it("does not apply for other stages", () => {
    const id = sponsor("silver");
    changeStage(id, "proposal_sent", db);
    expect(items(id)).toHaveLength(0);
  });
});
