# BDays27 Outreach Paneli

Blockchain Days 2027 için sponsor, konuşmacı, partner ve medya outreach takip paneli. Kime ulaşıldı, hangi kanaldan, dönüş geldi mi, kime follow-up atılmalı, sponsorluk bütçesi ne durumda, kim bize ne borçlu, program ve konuşmacı lojistiği nerede: hepsi tek yerde.

**Tek kullanıcılıdır.** Ekip üyeleri giriş yapmaz, sadece görev atanan kişiler olarak kayıtlıdır. Kapsam: [`SCOPE.md`](SCOPE.md) · geliştirme kuralları: [`docs/CONTRACT.md`](docs/CONTRACT.md) · bildirim kurulumu: [`docs/NOTIFICATIONS.md`](docs/NOTIFICATIONS.md).

Teknoloji: Next.js 16 (App Router) · React 19 · Tailwind 4 · Postgres (Supabase) + Drizzle · Vercel · Vitest.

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

1. Paneli Vercel + Supabase'e alın ([Yayına alma](#yayına-alma-vercel--supabase-ücretsiz)). Canlı veritabanı **boş** başlar, demo veri yoktur.
2. Mesaj şablonlarını ve sponsor paket şablonlarını da istiyorsanız: `.env.local` içine `DATABASE_URL`'i yazıp bir kez `npm run db:seed -- --only-presets` çalıştırın.
3. **Ayarlar** sayfasında hedefleri, bütçeyi, kurları ve etkinlik tarihini girin. **Ekip** sayfasından ekip üyelerini ekleyin.
4. **Import / Export** sayfasından Google Sheet CSV'sini yükleyin (aşağıda).
5. Telegram botu için [`docs/NOTIFICATIONS.md`](docs/NOTIFICATIONS.md).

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

`DATABASE_URL` boşsa lokal geliştirme hiçbir hesap istemez: gömülü bir Postgres (PGlite) `data/pglite` klasörünü kullanır. `DATABASE_URL` ayarlıysa tüm komutlar o veritabanına bağlanır (dikkat: `db:seed` ve `db:reset` verileri siler).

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
| `DRIVE_*_SHEET` | Drive'daki listelerin linkleri (aşağıda) | O liste eşitlenmez |
| `DATABASE_URL` | Supabase Postgres bağlantısı ("Transaction pooler", port 6543) | Lokal PGlite (`data/pglite`) |
| `DATABASE_URL_DIRECT` | Migration için ayrı bağlantı (opsiyonel, "Session pooler") | `DATABASE_URL` kullanılır |

## Komutlar

| Komut | Açıklama |
|---|---|
| `npm run dev` | Geliştirme sunucusu |
| `npm run build` / `npm start` | Üretim derlemesi ve sunucusu |
| `npm run db:migrate` | Migration'ları uygular (veri korunur) |
| `npm run db:seed` | Tüm tabloları boşaltıp demo veri yükler |
| `npm run db:reset` | Veritabanını silip migrate + seed yapar |
| `npm run db:backup` | Tüm tabloları `data/backups/` altına JSON olarak yedekler (son 14 yedek kalır) |
| `npm run db:restore -- <dosya>` | JSON yedeği **boş** bir veritabanına geri yükler |
| `npm run smoke` | Geçici bir veritabanında uçtan uca temel akış testi |
| `npm run db:generate` | Şema değişikliğinden migration üretir |
| `npm test` | Testler (Vitest) |
| `npm run typecheck` | TypeScript kontrolü |
| `npm run lint` | ESLint |

## Giriş

`APP_PASSWORD` ayarlıysa tüm sayfalar `/login` arkasındadır; oturum 30 gün sürer. Aynı yerden 15 dakikada 5 hatalı şifre o adresi 15 dakika kilitler; her yerden toplam saatte 100 hatalı deneme girişi 1 saat kapatır. Vercel'de `APP_PASSWORD` yoksa panel hiç açılmaz. Sayfalar arama motorlarına kapalıdır (`X-Robots-Tag: noindex`). Şifreyi değiştirmek açık oturumları kapatır. `/api/telegram/webhook` ve `/api/cron/*` oturum istemez, kendi gizli değerleriyle korunur.

## Drive senkronu (tek yönlü)

Sponsor, konuşmacı ve topluluk listelerinin kaynağı Google Drive'dır. Panel tabloları okur, Drive'a hiçbir şey yazmaz.

- **Ne zaman:** Panel açıldığında veri 5 dakikadan eskiyse, soldaki **Eşitle** düğmesine basınca ve her sabahki özetten önce.
- **Kurulum:** `DRIVE_SPONSORS_SHEET`, `DRIVE_SPEAKERS_SHEET`, `DRIVE_PARTNERS_SHEET` değişkenlerine tablo linkini yazın. Tablo linkle görüntülenebilir olmalı.
- **Kategoriler:** İlk sütunu `Kurum` (konuşmacıda `Konuşmacı`, toplulukta `Topluluk`) olan ve `Durum` sütunu bulunan her sayfa bir kategoridir. Drive'a eklenen yeni sayfa panelde kendiliğinden çıkar. Diğer sayfalar (Arşiv gibi) okunmaz.
- **Durum:** Yazıldı ve Hatırlatıldı temas olarak kaydedilir ve takip tarihi oluşturur. Sonrasında Görüşülüyor, Onaylandı veya Reddetti yazılırsa dönüş geldi sayılır.
- **Pipeline sayfası:** Kayıtlar Durum sütununa göre dizilir: Yazıldı, Haber bekleniyor (Hatırlatıldı, Beklemede), Görüşülüyor, Kesinleşti (Onaylandı), İptal (Reddetti). Yazılacaklar üstte kategori sayılarıyla durur, Yazılmayacak görünmez.
- **Panelde kalanlar:** Panel notu, görev, toplantı, temas ve sponsorluk tutarı. Drive'dan gelen alanlar panelde değiştirilemez.
- **Silinen satır:** Kayıt arşive alınır, geçmişi korunur. Satır geri gelirse kayıt da geri gelir.
- **Koruma:** Tablo okunamazsa veya liste yarıdan fazla azalırsa hiçbir şey değişmez, panelde uyarı çıkar.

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
npm run db:backup                 # → data/backups/backup-YYYYMMDD-HHMM.json
npm run db:restore -- data/backups/backup-YYYYMMDD-HHMM.json
```

Yedek, `DATABASE_URL` hangi veritabanını gösteriyorsa onun tüm tablolarını tek bir JSON dosyasına yazar; en yeni 14 yedek tutulur. Supabase'in ücretsiz planı indirilebilir yedek vermez, bu yüzden canlı veritabanının yedeğini ara sıra kendi bilgisayarınızdan alın: `.env.local` içine `DATABASE_URL`'i yazıp `npm run db:backup`. Geri yükleme yalnızca boş bir veritabanına yapılır (önce `npm run db:migrate`).

## Yayına alma (Vercel + Supabase, ücretsiz)

1. **Supabase:** [supabase.com](https://supabase.com) → *New project*. Bölge: **Central EU (Frankfurt)**. Güçlü bir veritabanı şifresi belirleyin.
2. Proje sayfasında **Connect** → *Connection string* → **Transaction pooler** adresini kopyalayın, `[YOUR-PASSWORD]` yerine şifreyi yazın. Bu sizin `DATABASE_URL` değeriniz.
3. **Vercel:** [vercel.com](https://vercel.com) → *Add New → Project* → bu GitHub reposunu seçin. *Environment Variables* bölümüne en az şunları girin:
   - `DATABASE_URL` (2. adım)
   - `APP_PASSWORD`: en az 20 karakterlik rastgele bir şifre
   - `SESSION_SECRET` ve `CRON_SECRET`: her biri için `openssl rand -hex 32`
   - `APP_URL`: Vercel'in verdiği adres, ör. `https://bdays27-xxx.vercel.app`
   - Telegram ve e-posta değişkenleri (opsiyonel, yukarıdaki tablo)
4. **Deploy.** Derleme sırasında migration'lar otomatik uygulanır (`vercel-build`), tablolar boş başlar.
5. Telegram kullanıyorsanız kendi bilgisayarınızda `.env.local` içine aynı değerleri yazıp `npm run telegram:setup` çalıştırın (webhook'u `APP_URL`'e bağlar).

Notlar:
- Günlük özet her sabah 08:30 (İstanbul) Vercel Cron ile gider (`vercel.json`). Bu istek veritabanına da dokunduğu için Supabase'in "7 gün kullanılmayan projeyi duraklat" kuralı devreye girmez.
- Supabase'in REST API'si bu uygulamada kullanılmıyor; tüm tablolarda RLS açık ve politika yok, yani o API üzerinden veriye erişilemez.
- Vercel'in ücretsiz (Hobby) planı resmi olarak ticari olmayan kullanım içindir.
- Vercel dışında çalıştırmak da mümkün: `DATABASE_URL` ayarlayıp `npm run db:migrate && npm run build && npm start`.
