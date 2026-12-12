import { sql } from "drizzle-orm";
import { integer, real, sqliteTable, text, index, uniqueIndex } from "drizzle-orm/sqlite-core";

// Timestamps are stored as ISO-8601 strings (UTC) for portability to Postgres later.
const id = () => integer("id").primaryKey({ autoIncrement: true });
const createdAt = () => text("created_at").notNull().default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ','now'))`);
const updatedAt = () => text("updated_at").notNull().default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ','now'))`);

/** Team members: assignees only, they never log in. */
export const teamMembers = sqliteTable("team_members", {
  id: id(),
  name: text("name").notNull(),
  role: text("role"),
  email: text("email"),
  telegram: text("telegram"),
  phone: text("phone"),
  active: integer("active", { mode: "boolean" }).notNull().default(true),
  createdAt: createdAt(),
});

/**
 * A lead is anyone we pursue: a sponsor company, a speaker (person), a partner or media outlet.
 * Derived fields (lastContactAt, lastReplyAt, nextFollowUpAt) are maintained by
 * src/lib/services/* — never write them directly from UI code.
 */
export const leads = sqliteTable(
  "leads",
  {
    id: id(),
    kind: text("kind").notNull(), // LeadKind
    name: text("name").notNull(), // company name for sponsors, person name for speakers
    company: text("company"), // speaker's company / affiliation
    title: text("title"), // speaker's job title
    stage: text("stage").notNull().default("target"), // Stage (valid for kind)
    priority: text("priority").notNull().default("medium"), // Priority
    ownerId: integer("owner_id").references(() => teamMembers.id, { onDelete: "set null" }),
    website: text("website"),
    country: text("country"),
    source: text("source"), // where the lead came from (intro, inbound, list...)
    tags: text("tags", { mode: "json" }).$type<string[]>().notNull().default(sql`'[]'`),
    topic: text("topic"), // speaker talk topic
    notes: text("notes"),
    followUpIntervalDays: integer("follow_up_interval_days"), // null → settings default
    lastContactAt: text("last_contact_at"), // last outbound touchpoint
    lastReplyAt: text("last_reply_at"), // last inbound touchpoint
    nextFollowUpAt: text("next_follow_up_at"), // null when closed or never contacted
    followUpSnoozedUntil: text("follow_up_snoozed_until"),
    archived: integer("archived", { mode: "boolean" }).notNull().default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("leads_kind_stage_idx").on(t.kind, t.stage), index("leads_next_follow_up_idx").on(t.nextFollowUpAt)],
);

/** People at a lead (for sponsors: BD contact, marketing...; for speakers: the speaker + assistant). */
export const contacts = sqliteTable("contacts", {
  id: id(),
  leadId: integer("lead_id").notNull().references(() => leads.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  role: text("role"),
  email: text("email"),
  phone: text("phone"),
  whatsapp: text("whatsapp"),
  telegram: text("telegram"),
  linkedin: text("linkedin"),
  x: text("x"),
  isPrimary: integer("is_primary", { mode: "boolean" }).notNull().default(false),
  notes: text("notes"),
  createdAt: createdAt(),
});

/** Every contact attempt or reply, on any channel. */
export const touchpoints = sqliteTable(
  "touchpoints",
  {
    id: id(),
    leadId: integer("lead_id").notNull().references(() => leads.id, { onDelete: "cascade" }),
    contactId: integer("contact_id").references(() => contacts.id, { onDelete: "set null" }),
    channel: text("channel").notNull(), // Channel
    direction: text("direction").notNull(), // Direction
    occurredAt: text("occurred_at").notNull(),
    byMemberId: integer("by_member_id").references(() => teamMembers.id, { onDelete: "set null" }),
    subject: text("subject"),
    summary: text("summary"),
    replyStatus: text("reply_status").notNull().default("pending"), // ReplyStatus
    isFollowUp: integer("is_follow_up", { mode: "boolean" }).notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [index("touchpoints_lead_idx").on(t.leadId, t.occurredAt)],
);

/** Commercial details for sponsor leads (1:1). */
export const sponsorships = sqliteTable(
  "sponsorships",
  {
    id: id(),
    leadId: integer("lead_id").notNull().references(() => leads.id, { onDelete: "cascade" }),
    tier: text("tier"), // SponsorTier
    proposedAmount: real("proposed_amount"),
    agreedAmount: real("agreed_amount"),
    currency: text("currency").notNull().default("USD"), // Currency
    paymentStatus: text("payment_status").notNull().default("none"), // PaymentStatus
    paidAmount: real("paid_amount"),
    contractStatus: text("contract_status").notNull().default("none"), // ContractStatus
    expectations: text("expectations"), // free text: what they expect from us
    notes: text("notes"),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("sponsorships_lead_uq").on(t.leadId)],
);

/** Checklist items either side owes (logo, bio, deck, contract, invoice...). */
export const deliverables = sqliteTable("deliverables", {
  id: id(),
  leadId: integer("lead_id").notNull().references(() => leads.id, { onDelete: "cascade" }),
  direction: text("direction").notNull(), // DeliverableDirection
  title: text("title").notNull(),
  status: text("status").notNull().default("todo"), // WorkStatus
  dueDate: text("due_date"),
  ownerId: integer("owner_id").references(() => teamMembers.id, { onDelete: "set null" }),
  notes: text("notes"),
  /** Set when generated from a sponsor tier template (prevents duplicates on re-apply). */
  templateId: integer("template_id").references(() => tierDeliverableTemplates.id, { onDelete: "set null" }),
  createdAt: createdAt(),
});

/** Checklist presets per sponsor tier, applied when a sponsor is won. */
export const tierDeliverableTemplates = sqliteTable("tier_deliverable_templates", {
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
export const sessions = sqliteTable(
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
    sponsorLeadId: integer("sponsor_lead_id").references(() => leads.id, { onDelete: "set null" }), // sponsored slot
    notes: text("notes"),
    createdAt: createdAt(),
  },
  (t) => [index("sessions_starts_idx").on(t.startsAt)],
);

export const sessionSpeakers = sqliteTable(
  "session_speakers",
  {
    id: id(),
    sessionId: integer("session_id").notNull().references(() => sessions.id, { onDelete: "cascade" }),
    leadId: integer("lead_id").notNull().references(() => leads.id, { onDelete: "cascade" }),
    role: text("role").notNull().default("speaker"), // SessionRole
  },
  (t) => [uniqueIndex("session_speakers_uq").on(t.sessionId, t.leadId)],
);

/** Travel & hospitality for speaker leads (1:1). */
export const speakerLogistics = sqliteTable(
  "speaker_logistics",
  {
    id: id(),
    leadId: integer("lead_id").notNull().references(() => leads.id, { onDelete: "cascade" }),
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
    honorariumAmount: real("honorarium_amount"),
    honorariumCurrency: text("honorarium_currency"),
    needsVisa: integer("needs_visa", { mode: "boolean" }).notNull().default(false),
    needsAirportPickup: integer("needs_airport_pickup", { mode: "boolean" }).notNull().default(false),
    dietary: text("dietary"),
    notes: text("notes"),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("speaker_logistics_lead_uq").on(t.leadId)],
);

export const meetings = sqliteTable("meetings", {
  id: id(),
  leadId: integer("lead_id").notNull().references(() => leads.id, { onDelete: "cascade" }),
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
export const tasks = sqliteTable(
  "tasks",
  {
    id: id(),
    leadId: integer("lead_id").references(() => leads.id, { onDelete: "set null" }),
    title: text("title").notNull(),
    description: text("description"),
    assigneeId: integer("assignee_id").references(() => teamMembers.id, { onDelete: "set null" }),
    dueDate: text("due_date"),
    status: text("status").notNull().default("todo"), // WorkStatus
    priority: text("priority").notNull().default("medium"), // Priority
    completedAt: text("completed_at"),
    createdAt: createdAt(),
  },
  (t) => [index("tasks_status_due_idx").on(t.status, t.dueDate)],
);

/** Message templates with {{placeholders}}: name, company, owner, event, topic, days_since. */
export const templates = sqliteTable("templates", {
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
export const activityLog = sqliteTable(
  "activity_log",
  {
    id: id(),
    leadId: integer("lead_id").references(() => leads.id, { onDelete: "cascade" }),
    entityType: text("entity_type").notNull(), // lead | touchpoint | task | meeting | sponsorship | deliverable | contact | import
    entityId: integer("entity_id"),
    action: text("action").notNull(), // created | updated | deleted | stage_changed | ...
    details: text("details", { mode: "json" }).$type<Record<string, unknown>>(),
    createdAt: createdAt(),
  },
  (t) => [index("activity_lead_idx").on(t.leadId, t.createdAt)],
);

/** Sent notifications (Telegram/email) to avoid duplicates. */
export const notifications = sqliteTable("notifications", {
  id: id(),
  channel: text("channel").notNull(), // telegram | email | in_app
  kind: text("kind").notNull(), // daily_digest | overdue_followup | overdue_task | ...
  dedupeKey: text("dedupe_key").notNull().unique(),
  payload: text("payload"),
  sentAt: createdAt(),
});

export const settings = sqliteTable("settings", {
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
export type TierDeliverableTemplate = typeof tierDeliverableTemplates.$inferSelect;
export type Session = typeof sessions.$inferSelect;
export type SessionSpeaker = typeof sessionSpeakers.$inferSelect;
export type SpeakerLogistics = typeof speakerLogistics.$inferSelect;
