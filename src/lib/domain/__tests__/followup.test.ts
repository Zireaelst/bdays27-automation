import { describe, expect, it } from "vitest";
import { computeNextFollowUpAt, followUpUrgency } from "../followup";

const base = { stage: "awaiting_reply", archived: false, lastContactAt: null, lastReplyAt: null, followUpIntervalDays: null, followUpSnoozedUntil: null };

describe("computeNextFollowUpAt", () => {
  it("is null when never contacted", () => expect(computeNextFollowUpAt({ ...base, stage: "target" }, 5)).toBeNull());
  it("adds interval to last outbound", () =>
    expect(computeNextFollowUpAt({ ...base, lastContactAt: "2027-01-01T00:00:00.000Z" }, 5)).toBe("2027-01-06T00:00:00.000Z"));
  it("is due at reply time when they replied last", () =>
    expect(computeNextFollowUpAt({ ...base, lastContactAt: "2027-01-01T00:00:00.000Z", lastReplyAt: "2027-01-02T00:00:00.000Z" }, 5)).toBe("2027-01-02T00:00:00.000Z"));
  it("respects snooze", () =>
    expect(computeNextFollowUpAt({ ...base, lastContactAt: "2027-01-01T00:00:00.000Z", followUpSnoozedUntil: "2027-01-20T00:00:00.000Z" }, 5)).toBe("2027-01-20T00:00:00.000Z"));
  it("is null for closed and won stages", () => {
    expect(computeNextFollowUpAt({ ...base, stage: "lost", lastContactAt: "2027-01-01T00:00:00.000Z" }, 5)).toBeNull();
    expect(computeNextFollowUpAt({ ...base, stage: "confirmed", lastContactAt: "2027-01-01T00:00:00.000Z" }, 5)).toBeNull();
  });
});

describe("followUpUrgency", () => {
  it("classifies overdue", () => expect(followUpUrgency("2020-01-01T00:00:00.000Z")).toBe("overdue"));
  it("none when null", () => expect(followUpUrgency(null)).toBe("none"));
});
