import { asc, eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import type { DB } from "@/lib/db";
import { createTestDb } from "@/lib/db/migrate";
import { activityLog, leads, touchpoints } from "@/lib/db/schema";
import { SETTING_KEYS } from "@/lib/domain/constants";
import { changeStage, recordTouchpoint, refreshLeadDerived, setSetting, snoozeFollowUp } from "../core";

let db: DB;
beforeEach(async () => {
  db = await createTestDb();
});

const addLead = async (kind = "sponsor", stage = "target") => (await db.insert(leads).values({ kind, name: "Acme", stage }).returning())[0].id;
const getLead = async (id: number) => (await db.select().from(leads).where(eq(leads.id, id)))[0];
const getTouchpoint = async (id: number) => (await db.select().from(touchpoints).where(eq(touchpoints.id, id)))[0];
const actions = async () => (await db.select().from(activityLog).orderBy(asc(activityLog.id))).map((a) => a.action);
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
  ])("outbound moves a %s from %s to awaiting_reply", async (kind, stage) => {
    const id = await addLead(kind, stage);
    await out(id, D1);
    expect((await getLead(id)).stage).toBe("awaiting_reply");
    expect(await actions()).toEqual(["stage_changed", "contacted"]);
  });

  it("does not move a lead that is further along", async () => {
    const id = await addLead("sponsor", "negotiation");
    await out(id, D1);
    expect((await getLead(id)).stage).toBe("negotiation");
  });

  it("respects autoAdvance: false", async () => {
    const id = await addLead();
    await recordTouchpoint({ leadId: id, channel: "email", direction: "outbound", occurredAt: D1, autoAdvance: false }, db);
    expect((await getLead(id))).toMatchObject({ stage: "target", lastContactAt: D1, nextFollowUpAt: D6 });
  });

  it("inbound does not advance the stage", async () => {
    const id = await addLead();
    await inbound(id, D1);
    expect((await getLead(id)).stage).toBe("target");
  });

  it("inbound marks pending outbound touchpoints as replied", async () => {
    const id = await addLead();
    const a = await out(id, D1);
    const b = await out(id, D2);
    const reply = await inbound(id, D3);
    expect((await getTouchpoint(a.id)).replyStatus).toBe("replied");
    expect((await getTouchpoint(b.id)).replyStatus).toBe("replied");
    expect((await getTouchpoint(reply.id)).replyStatus).toBe("n/a");
    expect((await getLead(id))).toMatchObject({ lastContactAt: D2, lastReplyAt: D3, nextFollowUpAt: D3 });
    expect(await actions()).toContain("reply_received");
  });

  it("inbound leaves other leads and manual no_reply alone", async () => {
    const id = await addLead();
    const other = await out(await addLead(), D1);
    const ignored = await out(id, D1);
    await db.update(touchpoints).set({ replyStatus: "no_reply" }).where(eq(touchpoints.id, ignored.id));
    await inbound(id, D2);
    expect((await getTouchpoint(other.id)).replyStatus).toBe("pending");
    expect((await getTouchpoint(ignored.id)).replyStatus).toBe("no_reply");
  });

  // BUG: every pending outbound is marked replied, including ones sent AFTER the reply
  // (happens when an older reply is logged late).
  it("a back-dated reply does not mark later outbound messages as replied", async () => {
    const id = await addLead();
    await out(id, D1);
    const later = await out(id, D3);
    await inbound(id, D2);
    expect((await getTouchpoint(later.id)).replyStatus).toBe("pending");
  });
});

describe("refreshLeadDerived", () => {
  it("uses the latest touchpoint per direction regardless of insert order", async () => {
    const id = await addLead("sponsor", "meeting");
    await out(id, D2);
    await out(id, D1);
    expect((await getLead(id))).toMatchObject({ lastContactAt: D2, lastReplyAt: null });
  });

  it("clears derived fields once touchpoints are gone", async () => {
    const id = await addLead();
    await out(id, D1);
    await db.delete(touchpoints);
    expect(await refreshLeadDerived(id, db)).toMatchObject({ lastContactAt: null, lastReplyAt: null, nextFollowUpAt: null });
    expect((await getLead(id)).nextFollowUpAt).toBeNull();
  });

  it("uses the default interval setting, overridden per lead", async () => {
    await setSetting(SETTING_KEYS.defaultFollowUpDays, "2", db);
    const id = await addLead();
    await out(id, D1);
    expect((await getLead(id)).nextFollowUpAt).toBe(D3);
    await db.update(leads).set({ followUpIntervalDays: 1 }).where(eq(leads.id, id));
    await refreshLeadDerived(id, db);
    expect((await getLead(id)).nextFollowUpAt).toBe(D2);
  });

  it("returns undefined for a missing lead", async () => {
    expect(await refreshLeadDerived(999, db)).toBeUndefined();
  });
});

describe("changeStage", () => {
  it("rejects a stage that is invalid for the kind", async () => {
    const id = await addLead("speaker");
    await expect(changeStage(id, "proposal_sent", db)).rejects.toThrow(/invalid for speaker/);
    expect((await getLead(id)).stage).toBe("target");
    expect(await actions()).toEqual([]);
  });

  it("throws for a missing lead", async () => {
    await expect(changeStage(999, "meeting", db)).rejects.toThrow(/not found/);
  });

  it("logs a change once and ignores a no-op", async () => {
    const id = await addLead();
    await changeStage(id, "meeting", db);
    await changeStage(id, "meeting", db);
    expect(await actions()).toEqual(["stage_changed"]);
  });

  it("clears the follow-up when the lead is closed", async () => {
    const id = await addLead();
    await out(id, D1);
    await changeStage(id, "lost", db);
    expect((await getLead(id)).nextFollowUpAt).toBeNull();
  });
});

describe("snoozeFollowUp", () => {
  const SNOOZE = "2026-03-20T10:00:00.000Z";

  it("pushes the next follow-up and logs it", async () => {
    const id = await addLead();
    await out(id, D1);
    await snoozeFollowUp(id, SNOOZE, db);
    expect((await getLead(id))).toMatchObject({ followUpSnoozedUntil: SNOOZE, nextFollowUpAt: SNOOZE });
    expect(await actions()).toContain("follow_up_snoozed");
  });

  it("never pulls a follow-up earlier", async () => {
    const id = await addLead();
    await out(id, D1);
    await snoozeFollowUp(id, D2, db);
    expect((await getLead(id)).nextFollowUpAt).toBe(D6);
  });

  // BUG: the snooze is never cleared, so a reply received while snoozed stays hidden until
  // the snooze ends, although followup.ts documents a reply as "due immediately".
  it("a reply received while snoozed is due immediately", async () => {
    const id = await addLead();
    await out(id, D1);
    await snoozeFollowUp(id, SNOOZE, db);
    await inbound(id, D2);
    expect((await getLead(id)).nextFollowUpAt).toBe(D2);
  });
});
