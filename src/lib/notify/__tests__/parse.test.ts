import { describe, expect, it } from "vitest";
import { parseChannel, parseCommand } from "../parse";

describe("parseChannel", () => {
  it.each([
    ["mail", "email"],
    ["E-posta", "email"],
    ["eposta", "email"],
    ["wa", "whatsapp"],
    ["WhatsApp", "whatsapp"],
    ["tg", "telegram"],
    ["li", "linkedin"],
    ["LinkedIn", "linkedin"],
    ["x", "x"],
    ["tel", "phone"],
  ])("%s → %s", (word, channel) => expect(parseChannel(word)).toBe(channel));
  it("rejects unknown words", () => expect(parseChannel("güvercin")).toBeNull());
});

describe("parseCommand", () => {
  it("takes the last word of /yazdim as the channel", () =>
    expect(parseCommand("/yazdim Nebula Chain Labs wa")).toEqual({ type: "sent", name: "Nebula Chain Labs", channel: "whatsapp" }));
  it("needs both a name and a known channel", () => {
    expect(parseCommand("/yazdim wa").type).toBe("invalid");
    expect(parseCommand("/yazdim Nebula").type).toBe("invalid");
  });
  it("makes the /donus channel optional", () => {
    expect(parseCommand("/donus Kite Wallet")).toEqual({ type: "reply", name: "Kite Wallet", channel: null });
    expect(parseCommand("/donus Kite tg")).toEqual({ type: "reply", name: "Kite", channel: "telegram" });
    // A single word is always the name, even if it looks like a channel.
    expect(parseCommand("/donus x")).toEqual({ type: "reply", name: "x", channel: null });
  });
  it("validates snooze days", () => {
    expect(parseCommand("/ertele Kite Wallet 7")).toEqual({ type: "snooze", name: "Kite Wallet", days: 7 });
    for (const bad of ["/ertele Kite", "/ertele Kite 0", "/ertele Kite 91", "/ertele 7"]) expect(parseCommand(bad).type).toBe("invalid");
  });
  it("splits off an optional task date", () => {
    expect(parseCommand("/gorev Mert bio iste 2027-01-15")).toEqual({ type: "task", words: ["Mert", "bio", "iste"], dueDate: "2027-01-15" });
    expect(parseCommand("/gorev Mert bio iste")).toEqual({ type: "task", words: ["Mert", "bio", "iste"], dueDate: null });
  });
  it("rejects impossible dates and empty task text", () => {
    expect(parseCommand("/gorev Mert bio 2027-02-30").type).toBe("invalid");
    expect(parseCommand("/gorev Mert 2027-01-15").type).toBe("invalid");
  });
  it("parses numeric commands", () => {
    expect(parseCommand("/tamam #12")).toEqual({ type: "done", taskId: 12 });
    expect(parseCommand("/sec 2")).toEqual({ type: "choose", n: 2 });
    expect(parseCommand("/tamam abc").type).toBe("invalid");
  });
  it("accepts Turkish spellings and the bot suffix", () => {
    expect(parseCommand("/görevler@my_bot")).toEqual({ type: "tasks" });
    expect(parseCommand("/yazdım Kite mail").type).toBe("sent");
    expect(parseCommand("/dönüş Kite").type).toBe("reply");
    expect(parseCommand("/seç 1").type).toBe("choose");
  });
  it("falls back to help", () => {
    for (const text of ["/yardim", "/start", "merhaba", "/bilinmeyen"]) expect(parseCommand(text)).toEqual({ type: "help" });
  });
});
