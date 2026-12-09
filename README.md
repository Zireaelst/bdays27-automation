# BDays27 Outreach Paneli

Blockchain Days 2027 için sponsor, konuşmacı, partner ve medya outreach takip paneli: pipeline, temas geçmişi, follow-up'lar, sponsorluk ve bütçe, meet'ler, görevler, CSV içe/dışa aktarma.

**Tek kullanıcılıdır.** Ekip üyeleri giriş yapmaz; yalnızca kayıt ve görev atanan kişilerdir. Kapsam: [`SCOPE.md`](SCOPE.md) · geliştirme kuralları: [`docs/CONTRACT.md`](docs/CONTRACT.md).

Teknoloji: Next.js 16 (App Router) · React 19 · Tailwind 4 · SQLite + Drizzle.

## Kurulum

```bash
npm install
npm run db:reset   # veritabanını oluşturur ve DEMO veriyle doldurur
npm run dev        # http://localhost:3000
```

> ⚠️ `npm run db:reset` mevcut veritabanını **siler**. Gerçek veriyle çalışırken kullanmayın; şema güncellemek için `npm run db:migrate` yeterlidir.

Boş (demo verisiz) başlamak için `npm run db:reset` yerine `npm run db:migrate` çalıştırın.

## Ortam değişkenleri

`cp .env.example .env.local` ile başlayın. Hepsi opsiyoneldir; eksik olan özellik kapalı kalır.

| Değişken | Ne işe yarar | Boşsa |
|---|---|---|
| `APP_PASSWORD` | Panel giriş şifresi | Giriş istenmez (sadece lokal kullanım) |
| `SESSION_SECRET` | Oturum çerezini imzalar (`openssl rand -hex 32`) | Anahtar yalnızca şifreden türetilir; internete açıksanız mutlaka ayarlayın |
| `TELEGRAM_BOT_TOKEN` | Telegram bot token'ı | Telegram bildirimi kapalı |
| `TELEGRAM_CHAT_ID` | Bildirimlerin gideceği sohbet | Telegram bildirimi kapalı |
| `TELEGRAM_WEBHOOK_SECRET` | Telegram webhook doğrulaması | Webhook kapalı |
| `RESEND_API_KEY` | E-posta özeti için Resend anahtarı | E-posta özeti kapalı |
| `DIGEST_EMAIL_TO` | Özetin alıcısı | E-posta özeti kapalı |
| `DIGEST_EMAIL_FROM` | Özetin gönderen adresi | E-posta özeti kapalı |
| `CRON_SECRET` | `/api/cron/*` uçlarını korur | Cron uçları kapalı |
| `APP_URL` | Bildirimlerdeki linklerin kök adresi | Link eklenmez |
| `DATABASE_PATH` | SQLite dosya yolu | `data/app.db` |

`db:*` komutları `.env.local` dosyasını okumaz; farklı bir veritabanı için değişkeni komutun önüne yazın: `DATABASE_PATH=/yol/app.db npm run db:migrate`.

## Komutlar

| Komut | Açıklama |
|---|---|
| `npm run dev` | Geliştirme sunucusu |
| `npm run build` / `npm start` | Üretim derlemesi ve sunucusu |
| `npm run db:migrate` | Migration'ları uygular (veri korunur) |
| `npm run db:seed` | Tüm tabloları boşaltıp demo veri yükler |
| `npm run db:reset` | Veritabanını silip migrate + seed yapar |
| `npm run db:backup` | Veritabanını `data/backups/` altına yedekler (son 14 yedek kalır) |
| `npm run smoke` | Geçici bir veritabanında uçtan uca temel akış testi |
| `npm run db:generate` | Şema değişikliğinden migration üretir |
| `npm test` | Testler (Vitest) |
| `npm run typecheck` | TypeScript kontrolü |
| `npm run lint` | ESLint |

## Giriş

`APP_PASSWORD` ayarlıysa tüm sayfalar `/login` arkasındadır; oturum 30 gün sürer. Şifreyi değiştirmek açık oturumları kapatır. `/api/telegram/webhook` ve `/api/cron/*` oturum istemez, kendi gizli değerleriyle korunur.

## Google Sheet'ten veri aktarma

1. Sheet'te **Dosya → İndir → Virgülle ayrılmış değerler (.csv)**.
2. Panelde **Import / Export** sayfasına dosyayı yükleyin (veya metni yapıştırın).
3. Kolon eşlemesini kontrol edin. Türkçe ve İngilizce başlıklar (Firma, Mail, Durum, Sorumlu, Telefon…) otomatik tanınır; son kullanılan eşleme hatırlanır.
4. Aynı tür ve ada sahip kayıtlar için davranışı seçin: **atla**, **sadece boş alanları doldur** veya **üzerine yaz**.
5. **Kontrol et** ile hiçbir şey kaydetmeden sonucu görün, sonra **İçe aktar**.

Notlar:
- Tanınmayan aşama yeni kayıtta "Hedef" olur ve raporda belirtilir.
- "Sorumlu" ekipteki bir isimle eşleşmelidir; önce **Ekip** sayfasından ekleyin.
- Tarihler `05.03.2026` veya `2026-03-05` biçiminde olabilir.
- Dosya boyutu en fazla 800 KB.

Aynı sayfadan kayıtları, temasları, görevleri, meet'leri ve sponsorlukları CSV olarak indirebilirsiniz (Excel uyumlu, UTF-8).

## Yedekleme

```bash
npm run db:backup   # → data/backups/app-YYYYMMDD-HHMM.db
```

SQLite'ın online backup API'sini kullanır; uygulama çalışırken güvenle alınabilir. En yeni 14 yedek tutulur, eskiler silinir. Yedekler veritabanının yanındaki `backups/` klasörüne yazılır (`DATABASE_PATH` ayarlıysa onun yanına). Aynı diskte durdukları için ara sıra başka bir yere de kopyalayın.

Geri yükleme: uygulamayı durdurun, sonra

```bash
rm -f data/app.db-wal data/app.db-shm
cp data/backups/app-YYYYMMDD-HHMM.db data/app.db
```

## Yayına alma

Veriler tek bir SQLite dosyasında durur, bu yüzden **kalıcı diski olan** bir ortam gerekir.

**Şimdilik önerilen:** kendi bilgisayarınız, bir VPS veya volume bağlı Fly.io.

```bash
npm ci
npm run db:migrate
npm run build
APP_PASSWORD=... SESSION_SECRET=... npm start
```

- Fly.io: bir volume oluşturup (ör. `/data`) `DATABASE_PATH=/data/app.db` ayarlayın ve **tek makine** çalıştırın.
- İnternete açıyorsanız HTTPS kullanın, `APP_PASSWORD` ve `SESSION_SECRET` ayarlayın.
- Yedek: `npm run db:backup` (aşağıya bakın).

**Vercel şu an uygun değil:** dosya sistemi kalıcı olmadığı için SQLite verisi kaybolur. Vercel + Postgres (ör. Supabase) taşıması V2 planındadır.
