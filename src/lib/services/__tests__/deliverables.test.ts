import { eq } from "drizzle-orm";
import { createTestDb } from "@/lib/db/migrate";
import { beforeEach, describe, expect, it } from "vitest";

import { type DB } from "@/lib/db";
import {
  activityLog,
  deliverables,
  leads,
  sponsorships,
  tierDeliverableTemplates,
} from "@/lib/db/schema";
import { changeStage, setSetting } from "../core";
import { applyTierTemplates, dueDateFor } from "../deliverables";

let db: DB;
beforeEach(async () => {
  db = await createTestDb();
  await setSetting("event_date", "2027-05-15", db);
  await db.insert(tierDeliverableTemplates).values([
    {
      tier: "gold",
      direction: "from_them",
      title: "Logo",
      daysBeforeEvent: 45,
      sortOrder: 0,
    },
    {
      tier: "gold",
      direction: "from_us",
      title: "Teşekkür",
      daysBeforeEvent: null,
      sortOrder: 1,
    },
    {
      tier: "silver",
      direction: "from_them",
      title: "Logo",
      daysBeforeEvent: 30,
      sortOrder: 0,
    },
  ]);
});

const sponsor = async (
  tier: string | null,
  stage = "negotiation",
  kind = "sponsor",
) => {
  const id = (
    await db.insert(leads).values({ kind, name: "Acme", stage }).returning()
  )[0].id;
  if (tier) await db.insert(sponsorships).values({ leadId: id, tier });
  return id;
};
const items = async (leadId: number) =>
  await db
    .select()
    .from(deliverables)
    .where(eq(deliverables.leadId, leadId))
    .orderBy(deliverables.id);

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
  it("creates items for the tier with computed due dates", async () => {
    const id = await sponsor("gold");
    expect(await applyTierTemplates(id, db)).toBe(2);
    expect((await items(id)).map((i) => [i.title, i.dueDate])).toEqual([
      ["Logo", "2027-03-31"],
      ["Teşekkür", null],
    ]);
  });
  it("is idempotent and only adds missing templates", async () => {
    const id = await sponsor("gold");
    await applyTierTemplates(id, db);
    expect(await applyTierTemplates(id, db)).toBe(0);
    await db.insert(tierDeliverableTemplates).values({
      tier: "gold",
      direction: "from_us",
      title: "Yeni",
      daysBeforeEvent: 7,
      sortOrder: 2,
    });
    expect(await applyTierTemplates(id, db)).toBe(1);
    expect(await items(id)).toHaveLength(3);
  });
  it("does nothing without a tier or lead", async () => {
    expect(await applyTierTemplates(await sponsor(null), db)).toBe(0);
    expect(await applyTierTemplates(999, db)).toBe(0);
  });
});

describe("changeStage hook", () => {
  it("applies the tier checklist when a sponsor is won and logs it", async () => {
    const id = await sponsor("silver");
    await changeStage(id, "won", db);
    expect(await items(id)).toHaveLength(1);
    expect(
      (await db.select().from(activityLog)).map((a) => a.action),
    ).toContain("deliverables_generated");
  });
  it("does not apply for other stages", async () => {
    const id = await sponsor("silver");
    await changeStage(id, "proposal_sent", db);
    expect(await items(id)).toHaveLength(0);
  });
});
