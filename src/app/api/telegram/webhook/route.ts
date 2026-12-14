import { z } from "zod";
import { db } from "@/lib/db";
import { secretMatches } from "@/lib/notify/auth";
import { handleCommand } from "@/lib/notify/commands";
import { handleCallback } from "@/lib/notify/followup-buttons";
import type { Reply } from "@/lib/notify/reply";
import { claimUpdate } from "@/lib/notify/seen";
import {
  answerCallback,
  clearButtons,
  sendTelegram,
  type SendResult,
} from "@/lib/notify/telegram";

const chat = z.object({ id: z.number() });
const updateSchema = z.object({
  update_id: z.number(),
  message: z.object({ text: z.string(), chat }).optional(),
  callback_query: z
    .object({
      id: z.string(),
      data: z.string(),
      message: z.object({ message_id: z.number(), chat }),
    })
    .optional(),
});

const ERROR_TEXT = "Komut çalıştırılırken hata oluştu.";

const logFailure = (result: SendResult) => {
  if (!result.ok && !result.skipped)
    console.error("telegram reply failed", result.error);
};

async function send(replies: Reply[]) {
  for (const reply of replies)
    logFailure(await sendTelegram(reply.text, reply.buttons));
}

export async function POST(request: Request) {
  if (
    !secretMatches(
      request.headers.get("x-telegram-bot-api-secret-token"),
      process.env.TELEGRAM_WEBHOOK_SECRET,
    )
  ) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }
  const parsed = updateSchema.safeParse(await request.json().catch(() => null));
  // Everything below answers 200: a non-2xx makes Telegram redeliver the same update.
  const ignored = () => Response.json({ ok: true, ignored: true });
  if (!parsed.success) return ignored();
  const { update_id, message, callback_query: callback } = parsed.data;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  const from = message?.chat.id ?? callback?.message.chat.id;
  if (!chatId || String(from) !== chatId || !(await claimUpdate(update_id, db)))
    return ignored();

  if (callback) {
    let result: { ok: boolean; text: string };
    try {
      result = await handleCallback(callback.data, db, new Date());
    } catch (e) {
      console.error("telegram button failed", e);
      result = { ok: false, text: ERROR_TEXT };
    }
    logFailure(
      await answerCallback(callback.id, result.ok ? "Kaydedildi" : result.text),
    );
    // Keep the buttons after an unexpected error so the tap can be retried.
    if (result.text !== ERROR_TEXT)
      logFailure(await clearButtons(callback.message.message_id));
    if (result.ok) await send([{ text: result.text }]);
  } else if (message) {
    let replies: Reply[];
    try {
      replies = await handleCommand(message.text);
    } catch (e) {
      console.error("telegram command failed", e);
      replies = [{ text: ERROR_TEXT }];
    }
    await send(replies);
  }
  return Response.json({ ok: true });
}
