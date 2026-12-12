# BDays27 Outreach Paneli

Blockchain Days 2027 için sponsor, konuşmacı, partner ve medya outreach takip paneli. Kime ulaşıldı, hangi kanaldan, dönüş geldi mi, kime follow-up atılmalı, sponsorluk bütçesi ne durumda, kim bize ne borçlu, program ve konuşmacı lojistiği nerede: hepsi tek yerde.

**Tek kullanıcılıdır.** Ekip üyeleri giriş yapmaz, sadece görev atanan kişiler olarak kayıtlıdır. Kapsam: [`SCOPE.md`](SCOPE.md) · geliştirme kuralları: [`docs/CONTRACT.md`](docs/CONTRACT.md) · bildirim kurulumu: [`docs/NOTIFICATIONS.md`](docs/NOTIFICATIONS.md).

Teknoloji: Next.js 16 (App Router) · React 19 · Tailwind 4 · SQLite + Drizzle · Vitest.

> Ekran görüntülerindeki şirket ve kişiler `npm run db:reset` ile yüklenen **kurgusal demo verisidir**.

![Dashboard](docs/screenshots/dashboard.png)

## Özellikler

| Bölüm | Sayfa | Ne yapar |
|---|---|---|
| Dashboard | `/` | Onaylı bütçe/hedef, ulaşılan sponsor, onaylı konuşmacı, dönüş oranı, pipeline değeri, aşama hunisi, kanal bazında haftalık temas grafiği, ekip iş yükü, son hareketler, etkinliğe kalan gün |
| Bugün | `/today` | Geciken follow-up'lar, bugünkü/yarınki meet'ler, geciken görevler (kişi bazında), geciken teslimatlar |
| Follow-up'lar | `/followups` | Aciliyete göre kuyruk, önerilen kanal (2 cevapsız mailden sonra WA/TG/LinkedIn), kişinin adıyla doldurulmuş şablon, kopyala, mailto/wa.me/t.me linkleri, "gönderildi", "dönüş geldi", erteleme |
| Pipeline | `/pipeline/[tür]` | Sponsor, konuşmacı, partner, medya için sürükle-bırak Kanban, aşama başına toplam teklif, tablo görünümü |
| Kayıtlar | `/leads` | Arama, filtreler, toplu işlemler (sorumlu, aşama, etiket, arşiv), kopya kayıt uyarısı |
| Kayıt detayı | `/leads/[id]` | Durum özeti, hızlı temas kaydı, zaman çizelgesi, kişiler, sponsorluk paneli, iki yönlü teslimat checklist'i, meet'ler, görevler, konuşmacı lojistiği ve oturumları |
| Sponsorluk | `/sponsorships` | Paket, teklif/kesin/ödenen tutar, kur dönüşümü, ödeme ve sözleşme durumu, bütçe ilerlemesi |
| Paket şablonları | `/sponsorships/packages` | Pakete göre checklist. Sponsor "Kazanıldı" olunca teslimatlar etkinlik tarihine göre son tarihleriyle otomatik oluşur |
| Program | `/program` | Sahne × saat ızgarası, gün sekmeleri, konuşmacı/moderatör atama, sponsorlu slot, çakışma uyarıları, CSV ve yazdırma görünümü |
| Konuşmacı lojistiği | `/logistics` | Varışlar, otel listesi, eksik bilgiler, bizim ödediğimiz gece sayısı, honorarium toplamı |
| Teslimatlar | `/deliverables` | "Onlardan beklenen" / "Bizim göndereceğimiz", kayda göre gruplu, gecikenler vurgulu |
| Görevler / Meet'ler | `/tasks`, `/meetings` | Ekibe görev atama, gecikenler, meet sonucu, meet sonrası görev oluşturma |
| Şablonlar | `/templates` | TR/EN e-posta ve kısa mesaj şablonları, `{{name}}` gibi değişkenler, canlı önizleme |
| Import / Export | `/import` | Google Sheet CSV'si için kolon eşleme, kopya kontrolü, deneme modu, 5 farklı CSV export |
| Ekip / Ayarlar | `/team`, `/settings` | Ekip üyeleri, hedefler, kurlar, etkinlik tarihi, entegrasyon durumu, yedekli "Demo veriyi temizle" |
| Telegram botu | arka plan | Sabah özeti, geciken görev uyarısı, panele girmeden kayıt düşme komutları (aşağıda) |

Genel: şifreli giriş, Cmd/Ctrl+K arama, mobil menü, menüde geciken iş sayaçları, açık/koyu tema.

## Ekran görüntüleri

| | |
|---|---|
| **Bugün** ![Bugün](docs/screenshots/today.png) | **Follow-up kuyruğu** ![Follow-up'lar](docs/screenshots/followups.png) |
| **Sponsor pipeline** ![Pipeline](docs/screenshots/pipeline.png) | **Sponsorluk & bütçe** ![Sponsorluk](docs/screenshots/sponsorships.png) |
| **Etkinlik programı** ![Program](docs/screenshots/program.png) | **Konuşmacı lojistiği** ![Lojistik](docs/screenshots/logistics.png) |
| **Teslimatlar** ![Teslimatlar](docs/screenshots/deliverables.png) | **Import / Export** ![Import](docs/screenshots/import.png) |

<details>
<summary><b>Kayıt detayı</b> (sponsor) ve <b>mobil görünüm</b></summary>

![Kayıt detayı](docs/screenshots/lead.png)

<img src="docs/screenshots/mobile.png" alt="Mobil görünüm" width="390">

</details>

## Gerçek veriye geçiş

1. `cp .env.example .env.local`. `APP_PASSWORD` ve `SESSION_SECRET` değerlerini girin.
2. `npm run db:migrate && npm run build && npm start`
3. **Ayarlar → Demo veriyi temizle**. Önce otomatik yedek alır; şablonlar ve paket şablonları istenirse korunur.
4. **Ayarlar** sayfasında hedefleri, bütçeyi, kurları ve etkinlik tarihini girin. **Ekip** sayfasından ekip üyelerini ekleyin.
5. **Import / Export** sayfasından Google Sheet CSV'sini yükleyin (aşağıda).
6. Telegram botu için [`docs/NOTIFICATIONS.md`](docs/NOTIFICATIONS.md).

## Telegram komutları

Bot sadece `TELEGRAM_CHAT_ID` ile tanımlı sohbete cevap verir.

| Komut | Ne yapar |
|---|---|
| `/bugun` | Günün özeti |
| `/gecikenler` | Geciken follow-up'lar, her birinde "Yazdım (e-posta)", "Yazdım (WA)", "Dönüş geldi" ve "3 gün ertele" butonları |
| `/gorevler` | Açık görevler, kişi bazında |
| `/ara <isim>` | Kaydın özeti ve son teması |
| `/yazdim <isim> <kanal>` | Giden temas kaydı (mail, wa, tg, li, x, tel) |
| `/donus <isim> [kanal]` | Dönüş geldi |
| `/ertele <isim> <gün>` | Follow-up'ı ertele |
| `/gorev <kişi> <metin> [YYYY-AA-GG]` | Ekipten birine görev ata |
| `/tamam <görev-no>` | Görevi tamamla |
| `/sec <n>` | İsim birden fazla kayıtla eşleşince numaralı seçenekten birini seçer (10 dk geçerli) |
| `/yardim` | Komut listesi |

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
