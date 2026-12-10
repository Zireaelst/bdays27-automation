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
yazdim - Mesaj gönderdim: /yazdim isim kanal
donus - Dönüş geldi: /donus isim
ertele - Ertele: /ertele isim gün
gorev - Görev ata: /gorev üye metin
tamam - Görevi tamamla: /tamam no
sec - Listeden seç: /sec numara
yardim - Komut listesi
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

### Geciken görev uyarısı

`npm run digest` (ve `/api/cron/digest`) özetten sonra, son tarihi geçmiş açık görevler için kısa bir Telegram uyarısı da gönderir. Her görev **günde en fazla bir kez** uyarılır (`overdue_task:<görev no>:YYYY-MM-DD`); `--force` bu sınırı etkilemez. Komutu gün içinde tekrar çalıştırırsanız yalnızca henüz bildirilmemiş görevler gelir.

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

### Komutlar

| Komut | Ne yapar | Örnek |
|---|---|---|
| `/bugun` | Günlük özet | |
| `/gecikenler` | Geciken follow-up'lar, her biri düğmeli | |
| `/gorevler` | Açık görevler, numaralarıyla | |
| `/ara <isim>` | Kayıt bilgisi ve son temas | `/ara aydin` |
| `/yazdim <isim> <kanal>` | Giden mesaj kaydeder; daha önce yazılmışsa follow-up sayılır | `/yazdim kite wa` |
| `/donus <isim> [kanal]` | Gelen cevabı kaydeder; kanal yoksa son yazdığınız kanal | `/donus polar` |
| `/ertele <isim> <gün>` | Follow-up'ı 1–90 gün erteler | `/ertele atlas 7` |
| `/gorev <üye> <metin> [YYYY-MM-DD]` | Ekip üyesine görev açar | `/gorev mert bio iste 2027-01-15` |
| `/tamam <no>` | Görevi tamamlar | `/tamam 12` |
| `/sec <n>` | Son sorulan listeden seçer (10 dakika geçerli) | `/sec 2` |
| `/yardim` | Komut listesi | |

Kanallar: `mail` / `e-posta`, `wa` / `whatsapp`, `tg` / `telegram`, `li` / `linkedin`, `x`, `tel`.

**İsim eşleştirme:** büyük/küçük harf ve Türkçe karakter fark etmez; kayıt adı, şirket ve kişi adlarında aranır. Birden fazla kayıt uyarsa ya da isim yalnızca yazım hatasıyla eşleşiyorsa bot numaralı liste gönderir, hiçbir şey kaydetmeden `/sec` bekler.

**Düğmeler:** `/gecikenler` yanıtındaki "Yazdım (e-posta)", "Yazdım (WA)", "Dönüş geldi" ve "3 gün ertele" tek dokunuşla kayıt yapar. Kayıt sonradan değiştiyse eski düğme işlem yapmaz.

### Kurulum

Webhook'u daha önce kurduysanız düğmelerin çalışması için `npm run telegram:setup` komutunu **bir kez daha** çalıştırın (`callback_query` güncellemeleri artık gerekli).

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
