# Bildirimler: Telegram botu ve e-posta özeti

Her şey isteğe bağlı: ilgili değişkenler yoksa o kanal sessizce kapalıdır. Değişkenleri proje kökündeki `.env.local` dosyasına yazın.

| Değişken | Ne için |
|---|---|
| `TELEGRAM_BOT_TOKEN` | BotFather'dan alınan token |
| `TELEGRAM_CHAT_ID` | Sizin sohbet kimliğiniz; bot yalnızca bu sohbete yazar ve cevap verir |
| `TELEGRAM_WEBHOOK_SECRET` | Bot komutları için; `openssl rand -hex 32` |
| `RESEND_API_KEY` | E-posta özeti ([resend.com](https://resend.com)) |
| `DIGEST_EMAIL_TO` / `DIGEST_EMAIL_FROM` | Alıcı (virgülle birden fazla) / Resend'de doğrulanmış gönderen |
| `CRON_SECRET` | `/api/cron/digest` için; `openssl rand -hex 32` |
| `APP_URL` | Mesajlardaki linkler ve webhook adresi (örn. `http://localhost:3000`) |

## 1. Bot oluşturma (BotFather)

1. Telegram'da [@BotFather](https://t.me/BotFather) ile sohbet açın, `/newbot` yazın.
2. Bir ad ve `bot` ile biten bir kullanıcı adı verin.
3. Verilen token'ı `TELEGRAM_BOT_TOKEN` olarak kaydedin.
4. İsteğe bağlı: `/setcommands` ile komut menüsü ekleyin:

```
bugun - Bugünün özeti
gecikenler - Geciken follow-up'lar
gorevler - Açık görevler
ara - Kayıt ara: /ara isim
```

## 2. Chat id'yi bulma

1. Kendi botunuza herhangi bir mesaj gönderin.
2. Tarayıcıda `https://api.telegram.org/bot<TOKEN>/getUpdates` adresini açın.
3. `"chat":{"id":123456789,...}` içindeki sayıyı `TELEGRAM_CHAT_ID` olarak kaydedin.

Bunu webhook kurmadan **önce** yapın: webhook açıkken `getUpdates` çalışmaz.

## 3. Sabah özetini deneme

```sh
npm run digest -- --dry-run   # yalnızca ekrana yazar
npm run digest                # gönderir (kanal başına günde bir kez)
npm run digest -- --force     # bugün gönderilmiş olsa da tekrar gönderir
```

Gönderimler `notifications` tablosunda `daily_digest:YYYY-MM-DD:<kanal>` anahtarıyla tutulur. Başarısız gönderim kaydedilmez, bir sonraki çalıştırmada tekrar denenir.

## 4. Her gün 08:30'da otomatik gönderim (macOS launchd)

`~/Library/LaunchAgents/com.bdays27.digest.plist` dosyasını oluşturun; iki yerdeki `/PROJE/YOLU` ifadesini projenin tam yoluyla değiştirin:

```xml
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>com.bdays27.digest</string>
  <key>ProgramArguments</key>
  <array>
    <string>/bin/zsh</string>
    <string>-lc</string>
    <string>npm run digest</string>
  </array>
  <key>WorkingDirectory</key><string>/PROJE/YOLU</string>
  <key>StartCalendarInterval</key>
  <dict>
    <key>Hour</key><integer>8</integer>
    <key>Minute</key><integer>30</integer>
  </dict>
  <key>StandardOutPath</key><string>/PROJE/YOLU/data/digest.log</string>
  <key>StandardErrorPath</key><string>/PROJE/YOLU/data/digest.log</string>
</dict>
</plist>
```

```sh
launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/com.bdays27.digest.plist
launchctl kickstart gui/$(id -u)/com.bdays27.digest   # hemen bir kez dene
launchctl bootout gui/$(id -u)/com.bdays27.digest     # kaldırmak için
```

- Mac 08:30'da uykudaysa iş uyanınca çalışır; tamamen kapalıysa o gün atlanır.
- Log'da `npm: command not found` görürseniz (nvm gibi kurulumlar), `npm run digest` yerine `which npm` çıktısındaki tam yolu kullanın ve `node`'un klasörünü `PATH`'e ekleyin.

> Not: Aynı yöntemle günlük yedek de zamanlanabilir. Ayrı bir plist (örn. `com.bdays27.backup`) oluşturup komutu `npm run db:backup` yapmanız yeterli. Ayrıntılar README'deki "Yedekleme" bölümünde.

## 5. Bot komutları (webhook)

Komutlar: `/bugun`, `/gecikenler`, `/gorevler`, `/ara <isim>`.

Telegram'ın uygulamaya ulaşabilmesi için **herkese açık bir https adresi** gerekir (deploy ya da `cloudflared tunnel --url http://localhost:3000` gibi bir tünel). Tünel tüm paneli internete açar: önce `APP_PASSWORD` ile girişi etkinleştirin.

```sh
npm run dev               # ya da npm run build && npm start
npm run telegram:setup    # getMe yazdırır, APP_URL/api/telegram/webhook adresini kaydeder
```

İstekler hem `X-Telegram-Bot-Api-Secret-Token` başlığıyla hem de chat id ile doğrulanır.

## 6. Alternatif: Vercel Cron

Deploy sonrası proje köküne `vercel.json`:

```json
{ "crons": [{ "path": "/api/cron/digest", "schedule": "30 5 * * *" }] }
```

- Saat UTC'dir: `05:30 UTC` = İstanbul 08:30. "Bugün" hesabı da sunucu saatine (UTC) göre yapılır.
- Ortam değişkenlerine `CRON_SECRET` ekleyin; Vercel `Authorization: Bearer $CRON_SECRET` başlığını kendisi gönderir.
- Vercel'de yerel SQLite dosyası kalıcı değildir: bu yol, veritabanı barındırılan bir servise (Postgres vb.) taşındıktan sonra kullanılmalıdır.

Başka bir zamanlayıcıdan tetiklemek için:

```sh
curl -H "Authorization: Bearer $CRON_SECRET" "$APP_URL/api/cron/digest"
```
