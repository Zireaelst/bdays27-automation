import { sql } from "drizzle-orm";
import {
  boolean,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  uniqueIndex,
} from "drizzle-orm/pg-core";

// Timestamps are stored as ISO-8601 strings (UTC): lexical order == time order, and the
// application compares them as strings everywhere.
const isoNow = sql`to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')`;
const id = () => integer("id").primaryKey().generatedByDefaultAsIdentity();
const createdAt = () => text("created_at").notNull().default(isoNow);
const updatedAt = () => text("updated_at").notNull().default(isoNow);

/** Team members: assignees only, they never log in. */
export const teamMembers = pgTable("team_members", {
  id: id(),
  name: text("name").notNull(),
  role: text("role"),
  email: text("email"),
  telegram: text("telegram"),
  phone: text("phone"),
  active: boolean("active").notNull().default(true),
  createdAt: createdAt(),
});

/**
 * A lead is anyone we pursue: a sponsor company, a speaker (person), a partner or media outlet.
 * Derived fields (lastContactAt, lastReplyAt, nextFollowUpAt) are maintained by
 * src/lib/services/* — never write them directly from UI code.
 */
export const leads = pgTable(
  "leads",
  {
    id: id(),
    kind: text("kind").notNull(), // LeadKind
    name: text("name").notNull(), // company name for sponsors, person name for speakers
    company: text("company"), // speaker's company / affiliation
    title: text("title"), // speaker's job title
    stage: text("stage").notNull().default("target"), // Stage (valid for kind)
    priority: text("priority").notNull().default("medium"), // Priority
    sponsorType: text("sponsor_type"), // SponsorType: what they give (cash, product, media...)
    ownerId: integer("owner_id").references(() => teamMembers.id, {
      onDelete: "set null",
    }),
    website: text("website"),
    country: text("country"),
    source: text("source"), // where the lead came from (intro, inbound, list...)
    tags: jsonb("tags").$type<string[]>().notNull().default([]),
    topic: text("topic"), // speaker talk topic
    notes: text("notes"),
    followUpIntervalDays: integer("follow_up_interval_days"), // null → settings default
    lastContactAt: text("last_contact_at"), // last outbound touchpoint
    lastReplyAt: text("last_reply_at"), // last inbound touchpoint
    nextFollowUpAt: text("next_follow_up_at"), // null when closed or never contacted
    followUpSnoozedUntil: text("follow_up_snoozed_until"),
    archived: boolean("archived").notNull().default(false),
    // Filled by the Drive sync only (src/lib/sync). sheetKey set → the row is owned by the sheet.
    sheetKey: text("sheet_key").unique(),
    sheetTab: text("sheet_tab"), // tab name = category
    sheetRow: integer("sheet_row"), // row number, keeps the sheet's order
    sheetStatus: text("sheet_status"), // "Durum" exactly as written in the sheet
    sheetFields: jsonb("sheet_fields").$type<[header: string, value: string][]>(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("leads_kind_stage_idx").on(t.kind, t.stage),
    index("leads_next_follow_up_idx").on(t.nextFollowUpAt),
    index("leads_sponsor_type_idx").on(t.sponsorType),
  ],
);

/** People at a lead (for sponsors: BD contact, marketing...; for speakers: the speaker + assistant). */
export const contacts = pgTable("contacts", {
  id: id(),
  leadId: integer("lead_id")
    .notNull()
    .references(() => leads.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  role: text("role"),
  email: text("email"),
  phone: text("phone"),
  whatsapp: text("whatsapp"),
  telegram: text("telegram"),
  linkedin: text("linkedin"),
  x: text("x"),
  isPrimary: boolean("is_primary").notNull().default(false),
  fromSheet: boolean("from_sheet").notNull().default(false), // managed by the Drive sync
  notes: text("notes"),
  createdAt: createdAt(),
});

/** Every contact attempt or reply, on any channel. */
export const touchpoints = pgTable(
  "touchpoints",
  {
    id: id(),
    leadId: integer("lead_id")
      .notNull()
      .references(() => leads.id, { onDelete: "cascade" }),
    contactId: integer("contact_id").references(() => contacts.id, {
      onDelete: "set null",
    }),
    channel: text("channel").notNull(), // Channel
    direction: text("direction").notNull(), // Direction
    occurredAt: text("occurred_at").notNull(),
    byMemberId: integer("by_member_id").references(() => teamMembers.id, {
      onDelete: "set null",
    }),
    subject: text("subject"),
    summary: text("summary"),
    replyStatus: text("reply_status").notNull().default("pending"), // ReplyStatus
    isFollowUp: boolean("is_follow_up").notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [index("touchpoints_lead_idx").on(t.leadId, t.occurredAt)],
);

/** Commercial details for sponsor leads (1:1). */
export const sponsorships = pgTable(
  "sponsorships",
  {
    id: id(),
    leadId: integer("lead_id")
      .notNull()
      .references(() => leads.id, { onDelete: "cascade" }),
    tier: text("tier"), // SponsorTier
    proposedAmount: doublePrecision("proposed_amount"),
    agreedAmount: doublePrecision("agreed_amount"),
    currency: text("currency").notNull().default("USD"), // Currency
    paymentStatus: text("payment_status").notNull().default("none"), // PaymentStatus
    paidAmount: doublePrecision("paid_amount"),
    contractStatus: text("contract_status").notNull().default("none"), // ContractStatus
    expectations: text("expectations"), // free text: what they expect from us
    notes: text("notes"),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("sponsorships_lead_uq").on(t.leadId)],
);

/** Checklist items either side owes (logo, bio, deck, contract, invoice...). */
export const deliverables = pgTable("deliverables", {
  id: id(),
  leadId: integer("lead_id")
    .notNull()
    .references(() => leads.id, { onDelete: "cascade" }),
  direction: text("direction").notNull(), // DeliverableDirection
  title: text("title").notNull(),
  status: text("status").notNull().default("todo"), // WorkStatus
  dueDate: text("due_date"),
  ownerId: integer("owner_id").references(() => teamMembers.id, {
    onDelete: "set null",
  }),
  notes: text("notes"),
  /** Set when generated from a sponsor tier template (prevents duplicates on re-apply). */
  templateId: integer("template_id").references(
    () => tierDeliverableTemplates.id,
    { onDelete: "set null" },
  ),
  createdAt: createdAt(),
});

/** Checklist presets per sponsor tier, applied when a sponsor is won. */
export const tierDeliverableTemplates = pgTable("tier_deliverable_templates", {
  id: id(),
  tier: text("tier").notNull(), // SponsorTier
  direction: text("direction").notNull(), // DeliverableDirection
  title: text("title").notNull(),
  /** Due date = event date minus this many days (null → no due date). */
  daysBeforeEvent: integer("days_before_event"),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: createdAt(),
});

/** Agenda items (talks, panels, workshops...). */
export const sessions = pgTable(
  "sessions",
  {
    id: id(),
    title: text("title").notNull(),
    format: text("format").notNull().default("talk"), // SessionFormat
    stage: text("stage"), // room / stage name
    startsAt: text("starts_at"), // null → not scheduled yet
    durationMin: integer("duration_min").notNull().default(30),
    description: text("description"),
    status: text("status").notNull().default("draft"), // SessionStatus
    sponsorLeadId: integer("sponsor_lead_id").references(() => leads.id, {
      onDelete: "set null",
    }), // sponsored slot
    notes: text("notes"),
    createdAt: createdAt(),
  },
  (t) => [index("sessions_starts_idx").on(t.startsAt)],
);

export const sessionSpeakers = pgTable(
  "session_speakers",
  {
    id: id(),
    sessionId: integer("session_id")
      .notNull()
      .references(() => sessions.id, { onDelete: "cascade" }),
    leadId: integer("lead_id")
      .notNull()
      .references(() => leads.id, { onDelete: "cascade" }),
    role: text("role").notNull().default("speaker"), // SessionRole
  },
  (t) => [uniqueIndex("session_speakers_uq").on(t.sessionId, t.leadId)],
);

/** Travel & hospitality for speaker leads (1:1). */
export const speakerLogistics = pgTable(
  "speaker_logistics",
  {
    id: id(),
    leadId: integer("lead_id")
      .notNull()
      .references(() => leads.id, { onDelete: "cascade" }),
    city: text("city"), // travelling from
    arrivalAt: text("arrival_at"),
    departureAt: text("departure_at"),
    arrivalInfo: text("arrival_info"), // flight no / train
    departureInfo: text("departure_info"),
    hotel: text("hotel"),
    checkIn: text("check_in"), // ISO date
    checkOut: text("check_out"),
    travelCoveredBy: text("travel_covered_by").notNull().default("tbd"), // CoverageParty
    hotelCoveredBy: text("hotel_covered_by").notNull().default("tbd"), // CoverageParty
    honorariumAmount: doublePrecision("honorarium_amount"),
    honorariumCurrency: text("honorarium_currency"),
    needsVisa: boolean("needs_visa").notNull().default(false),
    needsAirportPickup: boolean("needs_airport_pickup")
      .notNull()
      .default(false),
    dietary: text("dietary"),
    notes: text("notes"),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("speaker_logistics_lead_uq").on(t.leadId)],
);

export const meetings = pgTable("meetings", {
  id: id(),
  leadId: integer("lead_id")
    .notNull()
    .references(() => leads.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  scheduledAt: text("scheduled_at").notNull(),
  durationMin: integer("duration_min").notNull().default(30),
  link: text("link"),
  location: text("location"),
  attendees: text("attendees"), // free text
  status: text("status").notNull().default("planned"), // MeetingStatus
  notes: text("notes"),
  outcome: text("outcome"),
  createdAt: createdAt(),
});

/** Tasks assigned by the owner to team members. leadId optional. */
export const tasks = pgTable(
  "tasks",
  {
    id: id(),
    leadId: integer("lead_id").references(() => leads.id, {
      onDelete: "set null",
    }),
    title: text("title").notNull(),
    description: text("description"),
    assigneeId: integer("assignee_id").references(() => teamMembers.id, {
      onDelete: "set null",
    }),
    dueDate: text("due_date"),
    status: text("status").notNull().default("todo"), // WorkStatus
    priority: text("priority").notNull().default("medium"), // Priority
    completedAt: text("completed_at"),
    createdAt: createdAt(),
  },
  (t) => [index("tasks_status_due_idx").on(t.status, t.dueDate)],
);

/** Message templates with {{placeholders}}: name, company, owner, event, topic, days_since. */
export const templates = pgTable("templates", {
  id: id(),
  name: text("name").notNull(),
  channel: text("channel").notNull(), // TemplateChannel
  language: text("language").notNull(), // Language
  leadKind: text("lead_kind"), // LeadKind or null for any
  purpose: text("purpose").notNull().default("follow_up"), // first_contact | follow_up | thanks | other
  subject: text("subject"),
  body: text("body").notNull(),
  createdAt: createdAt(),
});

/** Append-only audit trail. */
export const activityLog = pgTable(
  "activity_log",
  {
    id: id(),
    leadId: integer("lead_id").references(() => leads.id, {
      onDelete: "cascade",
    }),
    entityType: text("entity_type").notNull(), // lead | touchpoint | task | meeting | sponsorship | deliverable | contact | import
    entityId: integer("entity_id"),
    action: text("action").notNull(), // created | updated | deleted | stage_changed | ...
    details: jsonb("details").$type<Record<string, unknown>>(),
    createdAt: createdAt(),
  },
  (t) => [index("activity_lead_idx").on(t.leadId, t.createdAt)],
);

/** Sent notifications (Telegram/email) to avoid duplicates. */
export const notifications = pgTable("notifications", {
  id: id(),
  channel: text("channel").notNull(), // telegram | email | in_app
  kind: text("kind").notNull(), // daily_digest | overdue_followup | overdue_task | ...
  dedupeKey: text("dedupe_key").notNull().unique(),
  payload: text("payload"),
  sentAt: createdAt(),
});

export const settings = pgTable("settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
});

export type TeamMember = typeof teamMembers.$inferSelect;
export type Lead = typeof leads.$inferSelect;
export type NewLead = typeof leads.$inferInsert;
export type Contact = typeof contacts.$inferSelect;
export type Touchpoint = typeof touchpoints.$inferSelect;
export type Sponsorship = typeof sponsorships.$inferSelect;
export type Deliverable = typeof deliverables.$inferSelect;
export type Meeting = typeof meetings.$inferSelect;
export type Task = typeof tasks.$inferSelect;
export type Template = typeof templates.$inferSelect;
export type Activity = typeof activityLog.$inferSelect;
export type TierDeliverableTemplate =
  typeof tierDeliverableTemplates.$inferSelect;
export type Session = typeof sessions.$inferSelect;
export type SessionSpeaker = typeof sessionSpeakers.$inferSelect;
export type SpeakerLogistics = typeof speakerLogistics.$inferSelect;

/** Failed password attempts per client, for login throttling (see src/lib/auth/throttle.ts). */
export const loginAttempts = pgTable("login_attempts", {
  key: text("key").primaryKey(), // hashed client identifier
  failures: integer("failures").notNull().default(0),
  windowStartedAt: text("window_started_at").notNull(),
  lockedUntil: text("locked_until"),
});
