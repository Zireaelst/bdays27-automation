// Telegram Bot API over fetch. Disabled (never throws) when not configured.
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

/** Send HTML-formatted text to the owner's chat. */
export async function sendTelegram(text: string): Promise<SendResult> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chatId) return { ok: false, skipped: true, reason: "TELEGRAM_BOT_TOKEN / TELEGRAM_CHAT_ID tanımlı değil" };
  try {
    for (const chunk of splitMessage(text)) {
      const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chat_id: chatId, text: chunk, parse_mode: "HTML", link_preview_options: { is_disabled: true } }),
        signal: AbortSignal.timeout(15_000),
      });
      if (!res.ok) return { ok: false, skipped: false, error: `Telegram ${res.status}: ${(await res.text()).slice(0, 300)}` };
    }
    return { ok: true };
  } catch (e) {
    // The request URL contains the bot token: keep it out of logs.
    return { ok: false, skipped: false, error: String(e).replaceAll(token, "***") };
  }
}
