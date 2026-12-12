// Route map. Each route is owned by one workstream (see docs/CONTRACT.md).
export const NAV = [
  { href: "/", label: "Dashboard", group: "Genel" },
  { href: "/today", label: "Bugün", group: "Genel" },
  { href: "/followups", label: "Follow-up'lar", group: "Genel" },
  { href: "/pipeline/sponsor", label: "Sponsor pipeline", group: "Pipeline" },
  { href: "/pipeline/speaker", label: "Konuşmacı pipeline", group: "Pipeline" },
  { href: "/leads", label: "Tüm kayıtlar", group: "Pipeline" },
  { href: "/sponsorships", label: "Sponsorluk & bütçe", group: "Pipeline" },
  { href: "/program", label: "Program", group: "Etkinlik" },
  { href: "/logistics", label: "Konuşmacı lojistiği", group: "Etkinlik" },
  { href: "/deliverables", label: "Teslimatlar", group: "Etkinlik" },
  { href: "/tasks", label: "Görevler", group: "Takip" },
  { href: "/meetings", label: "Meet'ler", group: "Takip" },
  { href: "/templates", label: "Şablonlar", group: "Araçlar" },
  { href: "/import", label: "Import / Export", group: "Araçlar" },
  { href: "/team", label: "Ekip", group: "Ayarlar" },
  { href: "/settings", label: "Ayarlar", group: "Ayarlar" },
] as const;
