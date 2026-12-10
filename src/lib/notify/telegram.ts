// Telegram Bot API over fetch. Disabled (never throws) when not configured.
import type { Button } from "./reply";

export type SendResult = { ok: true } | { ok: false; skipped: true; reason: string } | { ok: false; skipped: false; error: string };

const LIMIT = 4000; // Telegram caps messages at 4096 characters.

/** Split on line breaks: every line we generate has balanced HTML tags, so chunks stay valid. */
export function splitMessage(text: string, limit = LIMIT): string[] {
  const chunks: string[] = [];
  let current = "";
  for (const line of text.split("\n")) {
    if (current && current.length + line.length + 1 > limit) {
      chunks.push(current);
      current = "";
    }
    current = current ? `${current}\n${line}` : line.slice(0, limit);
  }
  if (current.trim()) chunks.push(current);
  return chunks;
}

/** One Bot API call. Never throws. */
async function callApi(token: string, method: string, body: unknown): Promise<SendResult> {
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) return { ok: false, skipped: false, error: `Telegram ${res.status}: ${(await res.text()).slice(0, 300)}` };
    return { ok: true };
  } catch (e) {
    // The request URL contains the bot token: keep it out of logs.
    return { ok: false, skipped: false, error: String(e).replaceAll(token, "***") };
  }
}

const notConfigured: SendResult = { ok: false, skipped: true, reason: "TELEGRAM_BOT_TOKEN / TELEGRAM_CHAT_ID tanımlı değil" };

/** Send HTML-formatted text to the owner's chat, optionally with an inline keyboard. */
export async function sendTelegram(text: string, buttons?: Button[][]): Promise<SendResult> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chatId) return notConfigured;
  const chunks = splitMessage(text);
  for (const [i, chunk] of chunks.entries()) {
    const result = await callApi(token, "sendMessage", {
      chat_id: chatId,
      text: chunk,
      parse_mode: "HTML",
      link_preview_options: { is_disabled: true },
      ...(buttons && i === chunks.length - 1 ? { reply_markup: { inline_keyboard: buttons } } : {}),
    });
    if (!result.ok) return result;
  }
  return { ok: true };
}

/** Stops the button's loading spinner and shows a short toast. */
export async function answerCallback(callbackQueryId: string, text: string): Promise<SendResult> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  return token ? callApi(token, "answerCallbackQuery", { callback_query_id: callbackQueryId, text }) : notConfigured;
}

/** Remove the inline keyboard from a message once it has been acted on. */
export async function clearButtons(messageId: number): Promise<SendResult> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  return token && chatId ? callApi(token, "editMessageReplyMarkup", { chat_id: chatId, message_id: messageId }) : notConfigured;
}
