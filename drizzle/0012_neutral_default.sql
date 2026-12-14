ALTER TABLE "users" ALTER COLUMN "theme" SET DEFAULT 'neutral';--> statement-breakpoint
-- Neutral is the new default. Accounts still on the old default (Kidney, matching the device) never
-- picked a look, so they move to Neutral; anyone who chose something else keeps it.
UPDATE "users" SET "theme" = 'neutral' WHERE "theme" = 'kidney' AND "color_mode" = 'system';
