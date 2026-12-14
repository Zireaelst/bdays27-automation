import "../src/lib/notify/load-env";
// Demo data with fictitious organizations/people. `npm run db:reset` wipes and reseeds.
import { createDb, type DB } from "../src/lib/db";
import * as s from "../src/lib/db/schema";
import {
  SETTING_KEYS,
  type Channel,
  type LeadKind,
} from "../src/lib/domain/constants";
import {
  changeStage,
  recordTouchpoint,
  refreshLeadDerived,
  setSetting,
} from "../src/lib/services/core";

const onlyPresets = process.argv.includes("--only-presets");
if (
  !onlyPresets &&
  process.env.DATABASE_URL &&
  !process.argv.includes("--wipe")
) {
  console.error(
    "Refusing to wipe the remote Postgres database. Use --only-presets to add missing defaults, or --wipe to delete all data and load the demo.",
  );
  process.exit(1);
}
async function seedSettings(db: DB) {
  await setSetting(SETTING_KEYS.sponsorBudgetTarget, "250000", db);
  await setSetting(SETTING_KEYS.baseCurrency, "USD", db);
  await setSetting(SETTING_KEYS.defaultFollowUpDays, "5", db);
  await setSetting(SETTING_KEYS.sponsorTarget, "20", db);
  await setSetting(SETTING_KEYS.speakerTarget, "40", db);
  await setSetting(SETTING_KEYS.eventDate, "2027-05-15", db);
  await setSetting(
    SETTING_KEYS.fxRates,
    JSON.stringify({ USD: 1, USDT: 1, USDC: 1, EUR: 1.08, TRY: 0.029 }),
    db,
  );
}
async function seedMessages(db: DB) {
  await db.insert(s.templates).values([
    {
      name: "Sponsor follow-up (EN)",
      channel: "email",
      language: "en",
      leadKind: "sponsor",
      purpose: "follow_up",
      subject: "Following up — Blockchain Days 2027",
      body: "Hi {{name}},\n\nJust following up on my previous note about partnering with Blockchain Days 2027. Happy to share the deck again or jump on a quick call.\n\nBest,\n{{owner}}",
    },
    {
      name: "Sponsor takip (TR)",
      channel: "email",
      language: "tr",
      leadKind: "sponsor",
      purpose: "follow_up",
      subject: "Blockchain Days 2027 — takip",
      body: "Merhaba {{name}},\n\n{{days_since}} gün önce Blockchain Days 2027 sponsorluğu hakkında yazmıştım. Uygun olursanız kısa bir görüşme ayarlayabiliriz.\n\nSevgiler,\n{{owner}}",
    },
    {
      name: "Speaker follow-up (EN)",
      channel: "email",
      language: "en",
      leadKind: "speaker",
      purpose: "follow_up",
      subject: "Speaking at Blockchain Days 2027",
      body: "Hi {{name}},\n\nWe'd love to have you on stage at Blockchain Days 2027. Any chance you had a look at the invitation?\n\nThanks,\n{{owner}}",
    },
    {
      name: "Kısa hatırlatma (TR)",
      channel: "short",
      language: "tr",
      leadKind: null,
      purpose: "follow_up",
      body: "Selam {{name}} 👋 Blockchain Days 2027 ile ilgili mailime göz atabildin mi? Müsaitsen kısaca konuşalım.",
    },
    {
      name: "Quick nudge (EN)",
      channel: "short",
      language: "en",
      leadKind: null,
      purpose: "follow_up",
      body: "Hey {{name}} 👋 just bumping my email about Blockchain Days 2027 — open to a quick chat?",
    },
  ]);
}
async function seedTiers(db: DB) {
  // Sponsor tier checklist presets (applied when a sponsor is won).
  const tierPresets: Record<
    string,
    ["from_them" | "from_us", string, number | null][]
  > = {
    title: [
      ["from_them", "Vektörel logo + marka rehberi", 60],
      ["from_them", "Keynote konuşmacı bilgisi", 45],
      ["from_them", "Stand tasarımı onayı", 30],
      ["from_us", "Sözleşme", null],
      ["from_us", "Fatura", null],
      ["from_us", "Ana sahne branding mockup", 30],
      ["from_us", "10 VIP bilet", 14],
    ],
    platinum: [
      ["from_them", "Vektörel logo", 60],
      ["from_them", "Konuşmacı bilgisi", 45],
      ["from_them", "Stand tasarımı onayı", 30],
      ["from_us", "Sözleşme", null],
      ["from_us", "Fatura", null],
      ["from_us", "6 VIP bilet", 14],
    ],
    gold: [
      ["from_them", "Vektörel logo", 45],
      ["from_them", "Panel konuşmacısı bilgisi", 30],
      ["from_us", "Sözleşme", null],
      ["from_us", "Fatura", null],
      ["from_us", "4 bilet", 14],
    ],
    silver: [
      ["from_them", "Vektörel logo", 45],
      ["from_us", "Sözleşme", null],
      ["from_us", "Fatura", null],
      ["from_us", "2 bilet", 14],
    ],
    bronze: [
      ["from_them", "Vektörel logo", 45],
      ["from_us", "Fatura", null],
      ["from_us", "1 bilet", 14],
    ],
    community: [
      ["from_them", "Logo", 45],
      ["from_us", "Topluluk duyurusu", 21],
    ],
  };
  await db.insert(s.tierDeliverableTemplates).values(
    Object.entries(tierPresets).flatMap(([tier, items]) =>
      items.map(([direction, title, daysBeforeEvent], i) => ({
        tier,
        direction,
        title,
        daysBeforeEvent,
        sortOrder: i,
      })),
    ),
  );

  // Agenda + speaker logistics (event day from settings: 2027-05-15, times in UTC).
}
async function seedMissing(db: DB) {
  const added: string[] = [];
  for (const [table, label, seed] of [
    [s.settings, "default settings", seedSettings],
    [s.templates, "message templates", seedMessages],
    [s.tierDeliverableTemplates, "tier presets", seedTiers],
  ] as const) {
    if ((await db.select().from(table).limit(1)).length) continue;
    await seed(db);
    added.push(label);
  }
  return added.length
    ? "Added " + added.join(", ")
    : "All preset groups already contain rows. Nothing added.";
}
createDb()
  .transaction(async (db) => {
    if (onlyPresets) return seedMissing(db);
    const day = 86400000;
    const ago = (d: number) => new Date(Date.now() - d * day).toISOString();
    const ahead = (d: number) => new Date(Date.now() + d * day).toISOString();

    for (const t of [
      s.loginAttempts,
      s.notifications,
      s.activityLog,
      s.sessionSpeakers,
      s.sessions,
      s.speakerLogistics,
      s.tasks,
      s.meetings,
      s.deliverables,
      s.tierDeliverableTemplates,
      s.sponsorships,
      s.touchpoints,
      s.contacts,
      s.leads,
      s.templates,
      s.teamMembers,
      s.settings,
    ])
      await db.delete(t);

    const members = await db
      .insert(s.teamMembers)
      .values([
        { name: "Ben (Owner)", role: "Organizatör" },
        { name: "Ayşe", role: "Sponsorluk" },
        { name: "Mert", role: "Konuşmacılar" },
        { name: "Deniz", role: "Medya & Partner" },
      ])
      .returning();
    const [owner, ayse, mert, deniz] = members;

    await seedSettings(db);
    type SeedLead = {
      kind: LeadKind;
      name: string;
      company?: string;
      title?: string;
      owner: number;
      priority?: "low" | "medium" | "high";
      steps: [number, Channel, "outbound" | "inbound", string][];
      stage?: string;
      topic?: string;
      contact: {
        name: string;
        role?: string;
        email?: string;
        telegram?: string;
        whatsapp?: string;
      };
    };
    const L: SeedLead[] = [
      {
        kind: "sponsor",
        name: "Nebula Chain Labs",
        owner: ayse.id,
        priority: "high",
        stage: "negotiation",
        contact: {
          name: "Elif K.",
          role: "BD Lead",
          email: "elif@nebulachain.example",
          telegram: "@elifk",
        },
        steps: [
          [20, "email", "outbound", "Sponsorluk deck gönderildi"],
          [17, "email", "inbound", "Gold pakete ilgili"],
          [12, "telegram", "outbound", "Meet ayarlandı"],
          [3, "email", "outbound", "Revize teklif"],
        ],
      },
      {
        kind: "sponsor",
        name: "Polar Ledger",
        owner: ayse.id,
        priority: "high",
        stage: "proposal_sent",
        contact: {
          name: "John D.",
          role: "Marketing",
          email: "john@polarledger.example",
        },
        steps: [
          [14, "email", "outbound", "İlk mail"],
          [10, "email", "inbound", "Detay istedi"],
          [9, "email", "outbound", "Teklif gönderildi"],
        ],
      },
      {
        kind: "sponsor",
        name: "Kite Wallet",
        owner: owner.id,
        contact: {
          name: "Sara M.",
          role: "Partnerships",
          email: "sara@kitewallet.example",
        },
        steps: [[9, "email", "outbound", "İlk mail"]],
      },
      {
        kind: "sponsor",
        name: "Atlas Validators",
        owner: ayse.id,
        contact: { name: "Can T.", role: "CEO", whatsapp: "+90 555 000 0001" },
        steps: [
          [12, "linkedin", "outbound", "LinkedIn DM"],
          [6, "whatsapp", "outbound", "WA'dan tekrar ulaşıldı"],
        ],
      },
      {
        kind: "sponsor",
        name: "Orbit Exchange",
        owner: ayse.id,
        priority: "high",
        stage: "won",
        contact: {
          name: "Lena P.",
          role: "Head of Events",
          email: "lena@orbitx.example",
        },
        steps: [
          [40, "email", "outbound", "İlk mail"],
          [38, "email", "inbound", "Platinum"],
          [30, "in_person", "outbound", "Sözleşme imza"],
        ],
      },
      {
        kind: "sponsor",
        name: "Hash Harbor",
        owner: owner.id,
        priority: "low",
        contact: { name: "Info", email: "hello@hashharbor.example" },
        steps: [],
      },
      {
        kind: "sponsor",
        name: "Zeta Rollup",
        owner: ayse.id,
        stage: "lost",
        contact: { name: "Mia R.", email: "mia@zeta.example" },
        steps: [
          [30, "email", "outbound", "İlk mail"],
          [25, "email", "inbound", "Bu yıl bütçe yok"],
        ],
      },
      {
        kind: "sponsor",
        name: "Mosaic DAO",
        owner: owner.id,
        stage: "meeting",
        contact: { name: "Ali V.", telegram: "@aliv" },
        steps: [
          [8, "telegram", "outbound", "TG intro"],
          [7, "telegram", "inbound", "Meet isterim"],
        ],
      },
      {
        kind: "speaker",
        name: "Dr. Selin Aydın",
        company: "Fictional University",
        title: "Cryptography Researcher",
        owner: mert.id,
        priority: "high",
        stage: "confirmed",
        topic: "ZK proofs in practice",
        contact: { name: "Selin Aydın", email: "selin@uni.example" },
        steps: [
          [25, "email", "outbound", "Davet"],
          [22, "email", "inbound", "Kabul"],
        ],
      },
      {
        kind: "speaker",
        name: "Marco Bianchi",
        company: "Layer Two Co",
        title: "CTO",
        owner: mert.id,
        contact: {
          name: "Marco Bianchi",
          email: "marco@l2co.example",
          telegram: "@marcob",
        },
        steps: [
          [11, "email", "outbound", "Davet"],
          [4, "telegram", "outbound", "TG'den hatırlatma"],
        ],
      },
      {
        kind: "speaker",
        name: "Yuki Tanaka",
        company: "DeFi Research",
        title: "Analyst",
        owner: mert.id,
        contact: { name: "Yuki Tanaka", email: "yuki@defi.example" },
        steps: [[2, "email", "outbound", "Davet"]],
      },
      {
        kind: "speaker",
        name: "Emre Kaya",
        company: "Anadolu Blockchain",
        title: "Founder",
        owner: owner.id,
        stage: "content_received",
        topic: "Tokenization in Türkiye",
        contact: { name: "Emre Kaya", whatsapp: "+90 555 000 0002" },
        steps: [
          [30, "whatsapp", "outbound", "Davet"],
          [29, "whatsapp", "inbound", "Varım"],
        ],
      },
      {
        kind: "speaker",
        name: "Priya Shah",
        company: "Open Ledger Foundation",
        title: "Ecosystem Lead",
        owner: mert.id,
        stage: "target",
        contact: { name: "Priya Shah", email: "priya@olf.example" },
        steps: [],
      },
      {
        kind: "partner",
        name: "Istanbul Web3 Community",
        owner: deniz.id,
        stage: "agreed",
        contact: { name: "Topluluk ekibi", telegram: "@istweb3" },
        steps: [
          [15, "telegram", "outbound", "Partnerlik"],
          [14, "telegram", "inbound", "Varız"],
        ],
      },
      {
        kind: "media",
        name: "Chain Gazette",
        owner: deniz.id,
        contact: { name: "Editör", email: "editor@chaingazette.example" },
        steps: [[7, "email", "outbound", "Medya partnerliği"]],
      },
    ];

    const ids: Record<string, number> = {};
    for (const l of L) {
      const [lead] = await db
        .insert(s.leads)
        .values({
          kind: l.kind,
          name: l.name,
          company: l.company,
          title: l.title,
          ownerId: l.owner,
          priority: l.priority ?? "medium",
          topic: l.topic,
          source: "seed",
        })
        .returning();
      ids[l.name] = lead.id;
      await db
        .insert(s.contacts)
        .values({ leadId: lead.id, isPrimary: true, ...l.contact });
      for (const [i, [d, channel, direction, summary]] of l.steps.entries()) {
        await recordTouchpoint(
          {
            leadId: lead.id,
            channel,
            direction,
            occurredAt: ago(d),
            summary,
            byMemberId: direction === "outbound" ? l.owner : null,
            isFollowUp: direction === "outbound" && i > 0,
          },
          db,
        );
      }
      if (l.stage) await changeStage(lead.id, l.stage as never, db);
      await refreshLeadDerived(lead.id, db);
    }

    await db.insert(s.sponsorships).values([
      {
        leadId: ids["Nebula Chain Labs"],
        tier: "gold",
        proposedAmount: 40000,
        currency: "USD",
        contractStatus: "draft",
        expectations: "Booth + 1 panel slotu + logo sahnede",
      },
      {
        leadId: ids["Polar Ledger"],
        tier: "silver",
        proposedAmount: 20000,
        currency: "EUR",
        expectations: "Logo + 2 bilet",
      },
      {
        leadId: ids["Orbit Exchange"],
        tier: "platinum",
        proposedAmount: 75000,
        agreedAmount: 70000,
        currency: "USDT",
        paymentStatus: "partial",
        paidAmount: 35000,
        contractStatus: "signed",
        expectations: "Keynote, ana sahne branding",
      },
      {
        leadId: ids["Mosaic DAO"],
        tier: "community",
        proposedAmount: 8000,
        currency: "USDC",
      },
    ]);

    await db.insert(s.deliverables).values([
      {
        leadId: ids["Orbit Exchange"],
        direction: "from_them",
        title: "Vektörel logo",
        status: "done",
      },
      {
        leadId: ids["Orbit Exchange"],
        direction: "from_them",
        title: "Keynote konuşmacı bilgisi",
        status: "todo",
        dueDate: ahead(10),
      },
      {
        leadId: ids["Orbit Exchange"],
        direction: "from_us",
        title: "Kalan ödeme faturası",
        status: "todo",
        dueDate: ahead(3),
        ownerId: ayse.id,
      },
      {
        leadId: ids["Nebula Chain Labs"],
        direction: "from_us",
        title: "Sözleşme taslağı",
        status: "doing",
        dueDate: ahead(2),
        ownerId: owner.id,
      },
      {
        leadId: ids["Dr. Selin Aydın"],
        direction: "from_them",
        title: "Bio + fotoğraf",
        status: "todo",
        dueDate: ago(1),
      },
      {
        leadId: ids["Emre Kaya"],
        direction: "from_us",
        title: "Uçak & otel rezervasyonu",
        status: "todo",
        dueDate: ahead(20),
        ownerId: mert.id,
      },
    ]);

    await db.insert(s.meetings).values([
      {
        leadId: ids["Mosaic DAO"],
        title: "Mosaic DAO tanışma",
        scheduledAt: ahead(1),
        link: "https://meet.example/abc",
        attendees: "Ben, Ali V.",
      },
      {
        leadId: ids["Nebula Chain Labs"],
        title: "Nebula teklif görüşmesi",
        scheduledAt: ago(12),
        status: "done",
        outcome: "Gold için revize teklif istendi",
      },
      {
        leadId: ids["Polar Ledger"],
        title: "Polar takip",
        scheduledAt: ahead(4),
        link: "https://meet.example/xyz",
      },
    ]);

    await db.insert(s.tasks).values([
      {
        title: "Nebula'ya revize sözleşme gönder",
        leadId: ids["Nebula Chain Labs"],
        assigneeId: ayse.id,
        dueDate: ahead(1),
        priority: "high",
      },
      {
        title: "Selin Hoca'dan bio iste",
        leadId: ids["Dr. Selin Aydın"],
        assigneeId: mert.id,
        dueDate: ago(2),
        priority: "medium",
      },
      {
        title: "Medya kit hazırla",
        assigneeId: deniz.id,
        dueDate: ahead(5),
        status: "doing",
      },
      {
        title: "Sponsorluk deck v2",
        assigneeId: owner.id,
        dueDate: ago(1),
        priority: "high",
      },
      {
        title: "Venue ile ses sistemi teyidi",
        assigneeId: owner.id,
        status: "done",
        completedAt: ago(3),
      },
    ]);

    await seedMessages(db);
    await seedTiers(db);
    const at = (hhmm: string) => `2027-05-15T${hhmm}:00.000Z`;
    const sessions = await db
      .insert(s.sessions)
      .values([
        {
          title: "Açılış keynote",
          format: "keynote",
          stage: "Ana sahne",
          startsAt: at("07:00"),
          durationMin: 30,
          status: "confirmed",
          sponsorLeadId: ids["Orbit Exchange"],
        },
        {
          title: "ZK proofs in practice",
          format: "talk",
          stage: "Ana sahne",
          startsAt: at("07:40"),
          durationMin: 25,
          status: "confirmed",
        },
        {
          title: "Türkiye'de tokenizasyon",
          format: "talk",
          stage: "Sahne 2",
          startsAt: at("08:00"),
          durationMin: 25,
          status: "confirmed",
        },
        {
          title: "L2 ölçeklenme paneli",
          format: "panel",
          stage: "Ana sahne",
          startsAt: at("09:00"),
          durationMin: 45,
          status: "draft",
        },
        {
          title: "DeFi araştırma workshop'u",
          format: "workshop",
          stage: "Workshop odası",
          startsAt: null,
          durationMin: 60,
          status: "draft",
        },
      ])
      .returning();
    await db.insert(s.sessionSpeakers).values([
      { sessionId: sessions[1].id, leadId: ids["Dr. Selin Aydın"] },
      { sessionId: sessions[2].id, leadId: ids["Emre Kaya"] },
      { sessionId: sessions[3].id, leadId: ids["Marco Bianchi"] },
      {
        sessionId: sessions[3].id,
        leadId: ids["Emre Kaya"],
        role: "moderator",
      },
      { sessionId: sessions[4].id, leadId: ids["Yuki Tanaka"] },
    ]);
    await db.insert(s.speakerLogistics).values([
      {
        leadId: ids["Dr. Selin Aydın"],
        city: "Ankara",
        arrivalAt: "2027-05-14T15:00:00.000Z",
        departureAt: "2027-05-16T10:00:00.000Z",
        arrivalInfo: "TK2141",
        hotel: "Demo Otel Taksim",
        checkIn: "2027-05-14",
        checkOut: "2027-05-16",
        travelCoveredBy: "us",
        hotelCoveredBy: "us",
      },
      {
        leadId: ids["Emre Kaya"],
        city: "İstanbul",
        travelCoveredBy: "them",
        hotelCoveredBy: "them",
      },
      {
        leadId: ids["Marco Bianchi"],
        city: "Milano",
        travelCoveredBy: "shared",
        hotelCoveredBy: "us",
        needsAirportPickup: true,
        dietary: "Vejetaryen",
      },
    ]);

    return `seeded ${L.length} leads, ${members.length} members`;
  })
  .then((message) => {
    console.log(message);
    process.exit(0);
  })
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
