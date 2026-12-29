ALTER TABLE "school_plans" ADD COLUMN "expects" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "start_date" date;--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "firm" boolean DEFAULT false NOT NULL;