ALTER TABLE "scholarships" ADD COLUMN "date_status" text DEFAULT 'unchecked' NOT NULL;--> statement-breakpoint
ALTER TABLE "scholarships" ADD COLUMN "date_source_url" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "scholarships" ADD COLUMN "date_checked_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "scholarships" ADD COLUMN "vetting" jsonb DEFAULT '[]'::jsonb NOT NULL;