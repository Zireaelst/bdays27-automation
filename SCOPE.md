# BDays27 Outreach Dashboard — Scope (V1)

Blockchain Days 2027 için sponsor / konuşmacı / partner / medya outreach takibi.
**Tek kullanıcılı** (owner): ekip üyeleri login olmaz, sadece görev atanan "assignee" kayıtlarıdır.

## Stack
- Next.js (App Router, TypeScript) + Postgres + Drizzle — lokalde gömülü PGlite (hesap gerektirmez), canlıda Supabase + Vercel
- Tek şifreli login (env: `APP_PASSWORD`)
- Sonra: Vercel + Supabase/Postgres'e taşınabilir olacak şekilde ORM katmanı

## Modüller
1. **Organizations / Contacts** — tür (Sponsor, Speaker, Partner, Media), iletişim (email, WA, TG, LinkedIn, X), etiket, öncelik, sorumlu
2. **Pipeline** — Kanban + tablo
   - Sponsor: Target → First Contact → Awaiting Reply → Meeting → Proposal Sent → Negotiation → Won / Lost
   - Speaker: Target → Invited → Awaiting Reply → Meeting → Confirmed → Content Received → Logistics → Finalized
3. **Touchpoints** — tarih, kanal (Email/WhatsApp/Telegram/LinkedIn/X/Phone/In-person), yön (out/in), kim, not, dönüş durumu
4. **Follow-up engine** — X gün dönüş yoksa "follow-up due"; TR/EN mail + kısa WA/TG şablonları, değişkenli, tek tık kopyala
5. **Sponsorship** — paket, teklif/kesin tutar, para birimi, ödeme durumu, deliverables (onlardan beklenen) + bizim göndereceklerimiz checklist
6. **Meetings** — tarih, link, katılımcılar, notlar, aksiyonlar
7. **Tasks** — ekip üyesine atanır, due date, durum; gecikenler vurgulanır
8. **Dashboard** — KPI: ulaşılan/hedef, dönüş oranı, onaylı bütçe vs hedef, bekleyen follow-up, bu hafta meet'ler, kişi bazında yük, "Bugün yapılacaklar"
9. **Notifications**
   - Panel içi (birincil)
   - Telegram bot → sadece owner'a: sabah özeti, geciken follow-up/task (env: `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`; yoksa sessizce kapalı)
   - Günlük e-posta özeti (env: SMTP/Resend; yoksa kapalı)
10. **Import/Export** — CSV upload + kolon eşleme ekranı (Google Sheet → CSV), CSV export
11. **Activity log** — her değişiklik kaydı

## V2 (kapsam dışı)
- Gmail API ile otomatik mail eşleme / dönüş algılama
- WA/TG mesajlarının otomatik loglanması
- Panelden mail gönderme
- Mevcut Google Sheet'e özel birebir import (Sheet gelince)

## Kabul kriterleri (sabah)
- `npm install && npm run dev` ile çalışır, seed verisiyle dolu gelir
- `npm run build`, `npm run lint`, `npm test` geçer
- `NIGHT_REPORT.md`: ne yapıldı, ne kaldı, sabah yapılacak kurulum adımları (TG token, deploy)
