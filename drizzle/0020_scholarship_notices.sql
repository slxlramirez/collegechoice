-- Who put a scholarship on the board and when, so the family hears about it, and each person's
-- "email me about scholarships" setting. Journal "when" set by hand between 0019_intake_message_id and
-- 0018_aid_case on the undeployed financial-aid branch, so aid_case still runs after this one.

ALTER TABLE "scholarships" ADD COLUMN "tracked_by_id" text;--> statement-breakpoint
ALTER TABLE "scholarships" ADD COLUMN "tracked_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "scholarships" ADD COLUMN "tracked_notice_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "notify_scholarships" boolean DEFAULT true NOT NULL;