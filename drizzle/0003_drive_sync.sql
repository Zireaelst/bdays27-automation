ALTER TABLE "contacts" ADD COLUMN "from_sheet" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN "sheet_key" text;--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN "sheet_tab" text;--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN "sheet_row" integer;--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN "sheet_status" text;--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN "sheet_fields" jsonb;--> statement-breakpoint
ALTER TABLE "leads" ADD CONSTRAINT "leads_sheet_key_unique" UNIQUE("sheet_key");
