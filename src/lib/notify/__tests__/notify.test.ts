import { createTestDb } from "@/lib/db/migrate";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { GET } from "@/app/api/cron/digest/route";
import { POST } from "@/app/api/telegram/webhook/route";
import { type DB } from "@/lib/db";
import * as s from "@/lib/db/schema";
import { recordTouchpoint } from "@/lib/services/core";
import { handleCommand } from "../commands";
import { sendEmail } from "../email";
import { followUpKeyboard } from "../followup-buttons";
import { claimUpdate } from "../seen";
import { sendDailyDigest } from "../send";
import { sendTelegram, splitMessage } from "../telegram";

vi.mock("@/lib/db", () => ({
  get db() {
    return db;
  },
}));

const fetchMock = vi.fn<typeof fetch>(
  async () => new Response("{}", { status: 200 }),
);
let db: DB;

beforeEach(async () => {
  db = await createTestDb();
  fetchMock.mockClear();
  vi.stubGlobal("fetch", fetchMock);
  // Isolate from whatever is configured in the developer's shell.
  for (const key of [
    "TELEGRAM_BOT_TOKEN",
    "TELEGRAM_CHAT_ID",
    "TELEGRAM_WEBHOOK_SECRET",
    "RESEND_API_KEY",
    "DIGEST_EMAIL_TO",
    "DIGEST_EMAIL_FROM",
    "CRON_SECRET",
    "APP_URL",
  ])
    vi.stubEnv(key, "");
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

const configureTelegram = () => {
  vi.stubEnv("TELEGRAM_BOT_TOKEN", "test-token");
  vi.stubEnv("TELEGRAM_CHAT_ID", "42");
};

it("claims a concurrent Telegram delivery only once", async () => {
  const results = await Promise.all([claimUpdate(42, db), claimUpdate(42, db)]);
  expect(results.filter(Boolean)).toHaveLength(1);
});
describe("senders", () => {
  it("skip without network calls when unconfigured", async () => {
    expect(await sendTelegram("x")).toMatchObject({ skipped: true });
    expect(
      await sendEmail({ subject: "s", html: "h", text: "t" }),
    ).toMatchObject({ skipped: true });
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("redacts the bot token from network errors", async () => {
    configureTelegram();
    fetchMock.mockRejectedValueOnce(
      new Error("failed https://api.telegram.org/bottest-token/sendMessage"),
    );
    const result = await sendTelegram("x");
    expect(JSON.stringify(result)).not.toContain("test-token");
  });
  it("splits long messages on line breaks", () => {
    expect(splitMessage("aaaa\nbbbb\ncccc", 9)).toEqual(["aaaa\nbbbb", "cccc"]);
  });
});

describe("sendDailyDigest", () => {
  const now = new Date("2027-01-20T08:30:00");
  it("sends once per day", async () => {
    configureTelegram();
    expect((await sendDailyDigest({ db, now }))[0].outcome).toBe("sent");
    expect((await sendDailyDigest({ db, now }))[0].outcome).toBe("duplicate");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(
      (await db.select().from(s.notifications)).map((n) => n.dedupeKey),
    ).toEqual(["daily_digest:2027-01-20:telegram"]);
  });
  it("allows a retry after a failure", async () => {
    configureTelegram();
    fetchMock.mockResolvedValueOnce(new Response("nope", { status: 500 }));
    expect((await sendDailyDigest({ db, now }))[0].outcome).toBe("failed");
    expect((await sendDailyDigest({ db, now }))[0].outcome).toBe("sent");
  });
  it("records nothing when channels are unconfigured", async () => {
    expect((await sendDailyDigest({ db, now })).map((r) => r.outcome)).toEqual([
      "skipped",
      "skipped",
    ]);
    expect(await db.select().from(s.notifications)).toEqual([]);
  });
});

describe("bot commands", () => {
  it("finds a lead ignoring Turkish diacritics and escapes output", async () => {
    await db
      .insert(s.leads)
      .values({ kind: "speaker", name: "Selin Aydın <x>" });
    const [{ text: reply }] = await handleCommand("/ara aydin", { db });
    expect(reply).toContain("Selin Aydın &lt;x&gt;");
    expect(reply).toContain("Henüz temas yok");
  });
  it("accepts the @botname suffix and falls back to help", async () => {
    expect((await handleCommand("/gorevler@my_bot", { db }))[0].text).toContain(
      "Açık görev yok",
    );
    expect((await handleCommand("merhaba", { db }))[0].text).toContain(
      "/yazdim",
    );
  });
});

describe("webhook route", () => {
  let updateId = 0;
  const call = (secret: string, chatId: number, id = ++updateId) =>
    POST(
      new Request("http://x/api/telegram/webhook", {
        method: "POST",
        headers: { "x-telegram-bot-api-secret-token": secret },
        body: JSON.stringify({
          update_id: id,
          message: { text: "/gecikenler", chat: { id: chatId } },
        }),
      }),
    );

  it("rejects a wrong or unconfigured secret", async () => {
    expect((await call("", 42)).status).toBe(401);
    vi.stubEnv("TELEGRAM_WEBHOOK_SECRET", "hook");
    expect((await call("wrong", 42)).status).toBe(401);
  });
  it("answers only the owner's chat", async () => {
    configureTelegram();
    vi.stubEnv("TELEGRAM_WEBHOOK_SECRET", "hook");
    expect((await call("hook", 99)).status).toBe(200);
    expect(fetchMock).not.toHaveBeenCalled();
    expect((await call("hook", 42, 500)).status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    // A redelivered update is not processed again.
    expect((await call("hook", 42, 500)).status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("runs a button tap, answers it and removes the keyboard", async () => {
    configureTelegram();
    vi.stubEnv("TELEGRAM_WEBHOOK_SECRET", "hook");
    const [lead] = await db
      .insert(s.leads)
      .values({ kind: "sponsor", name: "Tap" })
      .returning();
    await recordTouchpoint(
      {
        leadId: lead.id,
        channel: "email",
        direction: "outbound",
        occurredAt: "2020-01-01T00:00:00.000Z",
      },
      db,
    );
    const next = (await db.select().from(s.leads)).find(
      (l) => l.id === lead.id,
    )!.nextFollowUpAt!;
    const data = followUpKeyboard(lead.id, next)[0][1].callback_data;
    const tap = (id: number) =>
      POST(
        new Request("http://x/api/telegram/webhook", {
          method: "POST",
          headers: { "x-telegram-bot-api-secret-token": "hook" },
          body: JSON.stringify({
            update_id: id,
            callback_query: {
              id: "cb",
              data,
              message: { message_id: 7, chat: { id: 42 } },
            },
          }),
        }),
      );
    await tap(900);
    expect(
      fetchMock.mock.calls.map(([url]) => String(url).split("/").pop()),
    ).toEqual(["answerCallbackQuery", "editMessageReplyMarkup", "sendMessage"]);
    expect(
      (await db.select().from(s.touchpoints)).filter(
        (t) => t.leadId === lead.id,
      ),
    ).toHaveLength(2);
  });
});

describe("cron route", () => {
  const call = (authorization?: string) =>
    GET(
      new Request("http://x/api/cron/digest", {
        headers: authorization ? { authorization } : {},
      }),
    );
  it("requires the bearer secret", async () => {
    expect((await call("Bearer ")).status).toBe(401);
    vi.stubEnv("CRON_SECRET", "s3");
    expect((await call()).status).toBe(401);
    expect((await call("Bearer s3")).status).toBe(200);
  });
});
