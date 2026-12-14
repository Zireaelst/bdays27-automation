// npm run telegram:setup → verify the bot token (getMe) and register the webhook at APP_URL.
import "../src/lib/notify/load-env";

async function main() {
  const {
    TELEGRAM_BOT_TOKEN: token,
    TELEGRAM_WEBHOOK_SECRET: secret,
    TELEGRAM_CHAT_ID: chatId,
    APP_URL: appUrl,
  } = process.env;
  if (!token)
    throw new Error(
      "TELEGRAM_BOT_TOKEN tanımlı değil. docs/NOTIFICATIONS.md adım 1'e bakın.",
    );

  async function api(method: string, body?: unknown) {
    const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body ?? {}),
      signal: AbortSignal.timeout(15_000),
    });
    const json = (await res.json()) as {
      ok: boolean;
      result?: unknown;
      description?: string;
    };
    if (!json.ok)
      throw new Error(`${method} başarısız: ${json.description ?? res.status}`);
    return json.result;
  }

  console.log("getMe:", await api("getMe"));
  if (!chatId)
    console.warn(
      "Uyarı: TELEGRAM_CHAT_ID tanımlı değil; bot hiçbir komuta cevap vermez.",
    );

  if (!appUrl?.startsWith("https://")) {
    console.log(
      "Webhook atlandı: APP_URL herkese açık bir https adresi olmalı. Sabah özeti webhook olmadan da çalışır.",
    );
    return;
  }
  if (!secret || !/^[\w-]{1,256}$/.test(secret)) {
    throw new Error(
      "TELEGRAM_WEBHOOK_SECRET gerekli (yalnızca A-Z, a-z, 0-9, _ ve -). Örn: openssl rand -hex 32",
    );
  }
  const url = `${appUrl.replace(/\/+$/, "")}/api/telegram/webhook`;
  await api("setWebhook", {
    url,
    secret_token: secret,
    allowed_updates: ["message", "callback_query"],
  });
  console.log("Webhook ayarlandı:", url);
}

main()
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .then(() => process.exit(process.exitCode ?? 0));
