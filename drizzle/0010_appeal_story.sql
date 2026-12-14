ALTER TABLE "appeal_files" ADD COLUMN "doc_type" text DEFAULT 'other' NOT NULL;--> statement-breakpoint
ALTER TABLE "appeal_packets" ADD COLUMN "answers" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "appeal_packets" ADD COLUMN "proposals" jsonb DEFAULT '[]'::jsonb NOT NULL;