import { z } from "zod";
import { secretMatches } from "@/lib/notify/auth";
import { handleCommand } from "@/lib/notify/commands";
import { sendTelegram } from "@/lib/notify/telegram";

const updateSchema = z.object({
  message: z.object({ text: z.string(), chat: z.object({ id: z.number() }) }),
});

export async function POST(request: Request) {
  if (!secretMatches(request.headers.get("x-telegram-bot-api-secret-token"), process.env.TELEGRAM_WEBHOOK_SECRET)) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }
  const update = updateSchema.safeParse(await request.json().catch(() => null));
  // Everything below answers 200: a non-2xx makes Telegram redeliver the same update.
  const chatId = process.env.TELEGRAM_CHAT_ID;
  if (!update.success || !chatId || String(update.data.message.chat.id) !== chatId) {
    return Response.json({ ok: true, ignored: true });
  }
  let reply: string;
  try {
    reply = handleCommand(update.data.message.text);
  } catch (e) {
    console.error("telegram command failed", e);
    reply = "Komut çalıştırılırken hata oluştu.";
  }
  const result = await sendTelegram(reply);
  if (!result.ok && !result.skipped) console.error("telegram reply failed", result.error);
  return Response.json({ ok: true });
}
