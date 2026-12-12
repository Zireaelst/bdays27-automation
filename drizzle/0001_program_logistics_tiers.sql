CREATE TABLE `session_speakers` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`session_id` integer NOT NULL,
	`lead_id` integer NOT NULL,
	`role` text DEFAULT 'speaker' NOT NULL,
	FOREIGN KEY (`session_id`) REFERENCES `sessions`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`lead_id`) REFERENCES `leads`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `session_speakers_uq` ON `session_speakers` (`session_id`,`lead_id`);--> statement-breakpoint
CREATE TABLE `sessions` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`title` text NOT NULL,
	`format` text DEFAULT 'talk' NOT NULL,
	`stage` text,
	`starts_at` text,
	`duration_min` integer DEFAULT 30 NOT NULL,
	`description` text,
	`status` text DEFAULT 'draft' NOT NULL,
	`sponsor_lead_id` integer,
	`notes` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	FOREIGN KEY (`sponsor_lead_id`) REFERENCES `leads`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `sessions_starts_idx` ON `sessions` (`starts_at`);--> statement-breakpoint
CREATE TABLE `speaker_logistics` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`lead_id` integer NOT NULL,
	`city` text,
	`arrival_at` text,
	`departure_at` text,
	`arrival_info` text,
	`departure_info` text,
	`hotel` text,
	`check_in` text,
	`check_out` text,
	`travel_covered_by` text DEFAULT 'tbd' NOT NULL,
	`hotel_covered_by` text DEFAULT 'tbd' NOT NULL,
	`honorarium_amount` real,
	`honorarium_currency` text,
	`needs_visa` integer DEFAULT false NOT NULL,
	`needs_airport_pickup` integer DEFAULT false NOT NULL,
	`dietary` text,
	`notes` text,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	FOREIGN KEY (`lead_id`) REFERENCES `leads`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `speaker_logistics_lead_uq` ON `speaker_logistics` (`lead_id`);--> statement-breakpoint
CREATE TABLE `tier_deliverable_templates` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`tier` text NOT NULL,
	`direction` text NOT NULL,
	`title` text NOT NULL,
	`days_before_event` integer,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL
);
--> statement-breakpoint
ALTER TABLE `deliverables` ADD `template_id` integer REFERENCES tier_deliverable_templates(id);