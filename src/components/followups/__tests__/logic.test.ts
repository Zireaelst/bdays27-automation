import { describe, expect, it } from "vitest";
import { contactChannels, deepLink, dueBucket, filterQueue, firstName, suggestChannel, summarizeThread, templateVars, unfilledPlaceholders, whatsappNumber, type ContactLite, type TouchpointLite } from "../logic";

const now = new Date("2027-01-20T12:00:00");
const tp = (day: string, direction: "outbound" | "inbound", channel = "email", isFollowUp = false): TouchpointLite => ({
  channel,
  direction,
  occurredAt: new Date(`2027-01-${day}T09:00:00`).toISOString(),
  replyStatus: direction === "inbound" ? "n/a" : "pending",
  isFollowUp,
});
const contact: ContactLite = { id: 1, name: "Elif Kara", email: "elif@x.example", phone: null, whatsapp: "+90 555 000 00 01", telegram: "@elifk", linkedin: null, x: null, isPrimary: true };

describe("summarizeThread", () => {
  it("counts only messages since their last reply", () => {
    const s = summarizeThread([tp("01", "outbound"), tp("02", "inbound"), tp("05", "outbound"), tp("10", "outbound", "email", true)], now);
    expect(s).toMatchObject({ unansweredEmails: 2, followUpsSent: 1, ball: "theirs", daysSinceOutbound: 10 });
  });
  it("puts the ball in our court when they replied last", () => {
    expect(summarizeThread([tp("01", "outbound"), tp("02", "inbound")], now).ball).toBe("ours");
  });
  it("handles an empty history", () => {
    expect(summarizeThread([], now)).toMatchObject({ lastOutbound: null, daysSinceOutbound: null, ball: "theirs" });
  });
});

describe("suggestChannel", () => {
  const twoEmails = summarizeThread([tp("01", "outbound"), tp("08", "outbound")], now);
  it("switches away from email after two unanswered emails", () => {
    expect(suggestChannel(twoEmails, contactChannels(contact))).toBe("whatsapp");
    expect(suggestChannel(twoEmails, ["email", "telegram"])).toBe("telegram");
  });
  it("stays on email when there is no alternative", () => expect(suggestChannel(twoEmails, ["email"])).toBe("email"));
  it("stays on the last channel after one email", () => expect(suggestChannel(summarizeThread([tp("01", "outbound")], now), contactChannels(contact))).toBe("email"));
  it("answers on the channel they replied on", () =>
    expect(suggestChannel(summarizeThread([tp("01", "outbound"), tp("02", "inbound", "telegram")], now), ["email"])).toBe("telegram"));
});

describe("template vars", () => {
  it("skips honorifics", () => expect(firstName("Dr. Selin Aydın")).toBe("Selin"));
  it("uses affiliation as company for speakers and strips owner notes", () => {
    const v = templateVars({ kind: "speaker", name: "Marco Bianchi", company: "L2 Co", topic: null, contactName: null, ownerName: "Ben (Owner)", daysSinceOutbound: 4 });
    expect(v).toMatchObject({ name: "Marco", company: "L2 Co", owner: "Ben", event: "Blockchain Days 2027", days_since: 4 });
  });
  it("uses the lead name as company for sponsors", () =>
    expect(templateVars({ kind: "sponsor", name: "Polar", company: null, topic: null, contactName: "John D.", ownerName: null, daysSinceOutbound: null }).company).toBe("Polar"));
  it("lists unfilled placeholders once", () => expect(unfilledPlaceholders("{{topic}} {{ topic }} {{x}}")).toEqual(["topic", "x"]));
});

describe("deepLink", () => {
  it("encodes mailto subject and body", () =>
    expect(deepLink("email", contact, { subject: "A & B", body: "hi\nthere" })).toBe("mailto:elif@x.example?subject=A%20%26%20B&body=hi%0Athere"));
  it("builds wa.me with digits only", () => expect(deepLink("whatsapp", contact, { body: "selam" })).toBe("https://wa.me/905550000001?text=selam"));
  it("builds t.me from handle or URL", () => {
    expect(deepLink("telegram", contact, { body: "" })).toBe("https://t.me/elifk");
    expect(deepLink("telegram", { ...contact, telegram: "https://t.me/elifk/" }, { body: "" })).toBe("https://t.me/elifk");
  });
  it("never emits a non-https link from free-text LinkedIn values", () =>
    expect(deepLink("linkedin", { ...contact, linkedin: "javascript:alert(1)" }, { body: "" })).toMatch(/^https:\/\/www\.linkedin\.com\/in\/javascript%3A/));
  it("is null when the contact lacks the channel", () => expect(deepLink("x", contact, { body: "" })).toBeNull());
  it("normalises Turkish and 00-prefixed numbers", () => {
    expect(whatsappNumber("0555 000 00 01")).toBe("905550000001");
    expect(whatsappNumber("0044 20 7946 0000")).toBe("442079460000");
  });
});

describe("dueBucket", () => {
  it("treats a bare date as the local day", () => {
    expect(dueBucket("2027-01-20", now)).toBe("today");
    expect(dueBucket("2027-01-19", now)).toBe("overdue");
    expect(dueBucket(null, now)).toBe("none");
  });
});

describe("filterQueue", () => {
  const items = [
    { kind: "sponsor", ownerId: 1, urgency: "overdue", suggestedChannel: "email" },
    { kind: "speaker", ownerId: null, urgency: "today", suggestedChannel: "telegram" },
  ];
  it("combines filters", () => {
    expect(filterQueue(items, {})).toHaveLength(2);
    expect(filterQueue(items, { owner: "none" })).toEqual([items[1]]);
    expect(filterQueue(items, { kind: "sponsor", channel: "telegram" })).toEqual([]);
  });
});
