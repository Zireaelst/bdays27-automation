ALTER TABLE "leads" ADD COLUMN "sponsor_type" text;--> statement-breakpoint
CREATE INDEX "leads_sponsor_type_idx" ON "leads" USING btree ("sponsor_type");