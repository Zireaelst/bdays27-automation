# Güncelleme — 12 Aralık 2026 (3. tur)

Eklenenler (296 test, build ve uçtan uca test script'i geçiyor, 20 sayfanın hepsi açılıyor):

| Sayfa | Ne yapar |
|---|---|
| `/program` | Etkinlik programı: sahne × saat ızgarası, gün sekmeleri, liste görünümü, "Planlanmamış" oturumlar, oturum ekleme/düzenleme (konuşmacı/moderatör, sponsorlu slot), çakışma uyarıları (aynı sahne, aynı konuşmacı, onaylanmamış konuşmacı, konuşmacısız oturum), CSV ve yazdırma görünümü (`?print=1`) |
| `/logistics` | Konuşmacı lojistiği: tarihe göre varışlar, otel listesi (gece sayısıyla), eksik bilgiler, bizim ödediğimiz gece sayısı ve honorarium toplamı |
| `/deliverables` | Tüm teslimatlar tek sayfada: "Onlardan beklenen" / "Bizim göndereceğimiz", kayda göre gruplu, gecikenler vurgulu, satır içinde düzenleme |
| `/sponsorships/packages` | Paket bazlı checklist şablonları (Title, Platinum, Gold...) |
| Otomatik checklist | Sponsor "Kazanıldı" aşamasına geçince paketine göre teslimatlar oluşur (etkinlik tarihine göre son tarihli). Kayıt sayfasındaki butonla elle de uygulanabilir, aynı madde iki kez eklenmez |
| Kayıt detayı (konuşmacı) | "Lojistik" ve "Oturumlar" panelleri |
| `/settings` → Demo veriyi temizle | Önce otomatik yedek alır, "SİL" yazarak onay ister. Şablonlar, paket şablonları ve ayarlar istenirse korunur |

Gerçek veriye geçerken: `/settings` sayfasından demo veriyi temizle, ardından `/team` sayfasından ekibi ekle ve `/import` sayfasından Sheet'i yükle.
Tarayıcıda tıklanarak denenmeyenler: teslimat düzenleme ve demo temizleme ekranı, bunlar testlerle doğrulandı. Program ve lojistik canlı olarak denendi.

---

# Gece raporu — 10 Aralık 2026

## Durum
Bu raporla birlikte `main` dalında **66 commit** var ve hepsi GitHub'a push edildi.
- **Kontroller:** typecheck, lint, **268 test**, production build ve uçtan uca test script'i (`npm run smoke`) geçiyor.
- **Şifresiz giriş testi:** Tüm sayfalar 200 dönüyor, olmayan sayfalar 404.
- **Şifreli giriş testi (`APP_PASSWORD` açıkken):** Giriş yapmamış kullanıcı `/login`'e yönlendiriliyor. Giriş yapınca tüm sayfalar, arama ve export 200 dönüyor.

## Hemen başlamak için
```bash
npm install
npm run db:reset   # şemayı kurar ve demo veriyi yükler (kurgusal şirketler)
npm run dev        # http://localhost:3000
```
Gerçek veriye geçmeden önce `npm run db:reset` yerine sadece `npm run db:migrate` çalıştır. Demo kayıtları import sayfasından değil, veritabanı sıfırlanarak siliniyor.

## Ne yapıldı
| Alan | Sayfa / Özellik |
|---|---|
| Dashboard | Göstergeler (ulaşılan/hedef, dönüş oranı, onaylı bütçe/hedef, pipeline değeri), aşama hunisi, kanal bazında haftalık temas grafiği, ekip iş yükü, aktivite akışı, etkinliğe kalan gün |
| Bugün | Geciken follow-up'lar, bugünkü meet'ler, geciken görevler (kişi bazında), geciken teslimatlar |
| Follow-up'lar | Aciliyete göre sıralı kuyruk, önerilen kanal (2 cevapsız mailden sonra WA/TG önerir), kişinin adıyla doldurulmuş şablon, kopyala, mailto/wa.me/t.me linkleri, "gönderildi", "dönüş geldi", erteleme |
| Kayıtlar | Arama ve filtreler, toplu işlemler (sorumlu, aşama, etiket, arşiv), kopya kayıt uyarısı |
| Kayıt detayı | Durum özeti, hızlı temas kaydı, zaman çizelgesi (temaslar ve değişiklik geçmişi), kişiler, sponsorluk paneli, iki yönlü teslimat checklist'i, meet'ler, görevler, follow-up ayarları |
| Pipeline | Sponsor, konuşmacı, partner ve medya için sürükle-bırak Kanban, aşama başına toplam teklif, tablo görünümü |
| Sponsorluk | Paket, teklif/kesin/ödenen tutar, kur dönüşümü, ödeme ve sözleşme durumu, bütçe ilerlemesi |
| Görevler / Meet'ler | Ekibe görev atama ve gecikenler, meet sonucu, meet sonrası görev oluşturma |
| Şablonlar | TR/EN e-posta ve kısa mesaj şablonları, canlı önizleme |
| Import / Export | Google Sheet'ten CSV import (kolon eşleme, TR/EN başlık tahmini, kopya kontrolü, deneme modu), 5 farklı CSV export |
| Telegram botu | Sabah özeti, geciken görev uyarısı, komutlar: `/bugun`, `/gecikenler`, `/gorevler`, `/ara`, `/yazdim`, `/donus`, `/ertele`, `/gorev`, `/tamam`, `/yardim`, gecikenlerde tek tık butonlar |
| E-posta özeti | Resend üzerinden günlük özet maili |
| Platform | Şifreli giriş, Cmd/Ctrl+K arama, mobil menü, menüde geciken iş sayaçları, `npm run db:backup` (son 14 yedeği tutar) |

## Senin yapman gerekenler
1. **Giriş şifresi:** `.env.local` dosyasına `APP_PASSWORD` ve `SESSION_SECRET` ekle. Şablon `.env.example` dosyasında. Şifre girilmezse panel herkese açık çalışır.
2. **Telegram botu:** Adımlar `docs/NOTIFICATIONS.md` dosyasında.
   - BotFather'dan token al.
   - `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, `TELEGRAM_WEBHOOK_SECRET` ve `APP_URL` değerlerini gir.
   - `npm run telegram:setup` çalıştır.
   - Webhook çalışması için panelin internetten erişilebilir olması gerekir (VPS veya tünel). Sadece sabah özeti için `npm run digest` komutunu cron/launchd ile çalıştırmak yeterli.
3. **Google Sheet:** Sheet'i CSV olarak indir, `/import` sayfasından yükle ve kolonları eşle. Önce deneme modunda çalıştır. Kolon adları tahmin edilemezse Sheet'i gönder, eşlemeyi ona göre ayarlarız.
4. **Ayarlar:** `/settings` sayfasında gir:
   - bütçe hedefi, sponsor ve konuşmacı hedefleri
   - etkinlik tarihi, kurlar
5. **Ekip:** `/team` sayfasından gerçek ekip üyelerini ekle. Demo kişiler `db:reset` ile gelen seed verisi.

## Bilinmesi gerekenler
- **Gerçek servislerle denenmedi:** Telegram ve Resend gönderimi sadece testlerle doğrulandı.
- **Kısmen tıklanarak denendi:** Toplu işlemlerden sadece "tümünü seç" ve "etiket ekle" tarayıcıda denendi, diğerleri testlerle doğrulandı.
- **CSV boyut sınırı:** CSV import 800 KB ile sınırlı.
- **Hosting:** SQLite dosyası Vercel'de kalıcı değil. Şimdilik kendi makinende veya VPS/Fly.io gibi kalıcı diski olan bir yerde çalıştır. Postgres'e geçiş V2 işi.
- **Giriş güvenliği:** Hatalı şifrede sadece 600 ms bekletme var, rate limit yok.

## V2 için öneriler
- Gmail API ile giden ve gelen maillerin otomatik eşlenmesi
- Postgres ve Vercel'e taşıma
- Senin Sheet'ine özel birebir import eşlemesi

## Çalışma düzeni
- **Ben (Opus):** temel, sözleşme, birleştirme, düzeltmeler
- **Codex ×2:** Kayıtlar/Pipeline, Dashboard/Operasyon
- **Claude Sonnet ×2:** Follow-up/Bildirimler, Platform/Import/Testler

Gece 03:00 civarında Codex'in kullanım limiti doldu. İkinci turdaki Codex işleri aynı worktree'lerde Sonnet ile tamamlandı.
Ayrıntılı işçi raporları worktree'lerde duruyor (`../workspaces/bdays27-automation/w*/data/`).
