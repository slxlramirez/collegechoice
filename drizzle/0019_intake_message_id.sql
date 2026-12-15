-- The forwarded email's Message-ID, so the "what was done" reply threads under it. Like
-- 0018_task_reminders, its journal "when" sits just before 0018_aid_case on the financial-aid branch.

ALTER TABLE "intake_items" ADD COLUMN "message_id" text DEFAULT '' NOT NULL;