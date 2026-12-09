import { eq } from "drizzle-orm";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

// core.ts imports the app-wide db singleton; keep it off disk.
vi.hoisted(() => {
  process.env.DATABASE_PATH = ":memory:";
});

import { createDb, type DB } from "@/lib/db";
import { activityLog, leads, touchpoints } from "@/lib/db/schema";
import { SETTING_KEYS } from "@/lib/domain/constants";
import { changeStage, recordTouchpoint, refreshLeadDerived, setSetting, snoozeFollowUp } from "../core";

let db: DB;
beforeEach(() => {
  db = createDb(":memory:");
  migrate(db, { migrationsFolder: path.resolve(__dirname, "../../../../drizzle") });
});

const addLead = (kind = "sponsor", stage = "target") => db.insert(leads).values({ kind, name: "Acme", stage }).returning().get().id;
const getLead = (id: number) => db.select().from(leads).where(eq(leads.id, id)).get()!;
const getTouchpoint = (id: number) => db.select().from(touchpoints).where(eq(touchpoints.id, id)).get()!;
const actions = () => db.select().from(activityLog).all().map((a) => a.action);
const out = (leadId: number, occurredAt: string) => recordTouchpoint({ leadId, channel: "email", direction: "outbound", occurredAt }, db);
const inbound = (leadId: number, occurredAt: string) => recordTouchpoint({ leadId, channel: "email", direction: "inbound", occurredAt }, db);

const D1 = "2026-03-01T10:00:00.000Z";
const D2 = "2026-03-02T10:00:00.000Z";
const D3 = "2026-03-03T10:00:00.000Z";
const D6 = "2026-03-06T10:00:00.000Z"; // D1 + 5 days

describe("recordTouchpoint", () => {
  it.each([
    ["sponsor", "target"],
    ["sponsor", "first_contact"],
    ["speaker", "invited"],
    ["partner", "target"],
  ])("outbound moves a %s from %s to awaiting_reply", (kind, stage) => {
    const id = addLead(kind, stage);
    out(id, D1);
    expect(getLead(id).stage).toBe("awaiting_reply");
    expect(actions()).toEqual(["stage_changed", "contacted"]);
  });

  it("does not move a lead that is further along", () => {
    const id = addLead("sponsor", "negotiation");
    out(id, D1);
    expect(getLead(id).stage).toBe("negotiation");
  });

  it("respects autoAdvance: false", () => {
    const id = addLead();
    recordTouchpoint({ leadId: id, channel: "email", direction: "outbound", occurredAt: D1, autoAdvance: false }, db);
    expect(getLead(id)).toMatchObject({ stage: "target", lastContactAt: D1, nextFollowUpAt: D6 });
  });

  it("inbound does not advance the stage", () => {
    const id = addLead();
    inbound(id, D1);
    expect(getLead(id).stage).toBe("target");
  });

  it("inbound marks pending outbound touchpoints as replied", () => {
    const id = addLead();
    const a = out(id, D1);
    const b = out(id, D2);
    const reply = inbound(id, D3);
    expect(getTouchpoint(a.id).replyStatus).toBe("replied");
    expect(getTouchpoint(b.id).replyStatus).toBe("replied");
    expect(getTouchpoint(reply.id).replyStatus).toBe("n/a");
    expect(getLead(id)).toMatchObject({ lastContactAt: D2, lastReplyAt: D3, nextFollowUpAt: D3 });
    expect(actions()).toContain("reply_received");
  });

  it("inbound leaves other leads and manual no_reply alone", () => {
    const id = addLead();
    const other = out(addLead(), D1);
    const ignored = out(id, D1);
    db.update(touchpoints).set({ replyStatus: "no_reply" }).where(eq(touchpoints.id, ignored.id)).run();
    inbound(id, D2);
    expect(getTouchpoint(other.id).replyStatus).toBe("pending");
    expect(getTouchpoint(ignored.id).replyStatus).toBe("no_reply");
  });

  // BUG: every pending outbound is marked replied, including ones sent AFTER the reply
  // (happens when an older reply is logged late).
  it.fails("a back-dated reply does not mark later outbound messages as replied", () => {
    const id = addLead();
    out(id, D1);
    const later = out(id, D3);
    inbound(id, D2);
    expect(getTouchpoint(later.id).replyStatus).toBe("pending");
  });
});

describe("refreshLeadDerived", () => {
  it("uses the latest touchpoint per direction regardless of insert order", () => {
    const id = addLead("sponsor", "meeting");
    out(id, D2);
    out(id, D1);
    expect(getLead(id)).toMatchObject({ lastContactAt: D2, lastReplyAt: null });
  });

  it("clears derived fields once touchpoints are gone", () => {
    const id = addLead();
    out(id, D1);
    db.delete(touchpoints).run();
    expect(refreshLeadDerived(id, db)).toMatchObject({ lastContactAt: null, lastReplyAt: null, nextFollowUpAt: null });
    expect(getLead(id).nextFollowUpAt).toBeNull();
  });

  it("uses the default interval setting, overridden per lead", () => {
    setSetting(SETTING_KEYS.defaultFollowUpDays, "2", db);
    const id = addLead();
    out(id, D1);
    expect(getLead(id).nextFollowUpAt).toBe(D3);
    db.update(leads).set({ followUpIntervalDays: 1 }).where(eq(leads.id, id)).run();
    refreshLeadDerived(id, db);
    expect(getLead(id).nextFollowUpAt).toBe(D2);
  });

  it("returns undefined for a missing lead", () => {
    expect(refreshLeadDerived(999, db)).toBeUndefined();
  });
});

describe("changeStage", () => {
  it("rejects a stage that is invalid for the kind", () => {
    const id = addLead("speaker");
    expect(() => changeStage(id, "proposal_sent", db)).toThrow(/invalid for speaker/);
    expect(getLead(id).stage).toBe("target");
    expect(actions()).toEqual([]);
  });

  it("throws for a missing lead", () => {
    expect(() => changeStage(999, "meeting", db)).toThrow(/not found/);
  });

  it("logs a change once and ignores a no-op", () => {
    const id = addLead();
    changeStage(id, "meeting", db);
    changeStage(id, "meeting", db);
    expect(actions()).toEqual(["stage_changed"]);
  });

  it("clears the follow-up when the lead is closed", () => {
    const id = addLead();
    out(id, D1);
    changeStage(id, "lost", db);
    expect(getLead(id).nextFollowUpAt).toBeNull();
  });
});

describe("snoozeFollowUp", () => {
  const SNOOZE = "2026-03-20T10:00:00.000Z";

  it("pushes the next follow-up and logs it", () => {
    const id = addLead();
    out(id, D1);
    snoozeFollowUp(id, SNOOZE, db);
    expect(getLead(id)).toMatchObject({ followUpSnoozedUntil: SNOOZE, nextFollowUpAt: SNOOZE });
    expect(actions()).toContain("follow_up_snoozed");
  });

  it("never pulls a follow-up earlier", () => {
    const id = addLead();
    out(id, D1);
    snoozeFollowUp(id, D2, db);
    expect(getLead(id).nextFollowUpAt).toBe(D6);
  });

  // BUG: the snooze is never cleared, so a reply received while snoozed stays hidden until
  // the snooze ends, although followup.ts documents a reply as "due immediately".
  it.fails("a reply received while snoozed is due immediately", () => {
    const id = addLead();
    out(id, D1);
    snoozeFollowUp(id, SNOOZE, db);
    inbound(id, D2);
    expect(getLead(id).nextFollowUpAt).toBe(D2);
  });
});
