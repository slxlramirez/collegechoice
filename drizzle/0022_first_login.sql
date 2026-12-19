CREATE TABLE "access_codes" (
	"code" text PRIMARY KEY NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"max_uses" integer DEFAULT 1 NOT NULL,
	"uses" integer DEFAULT 0 NOT NULL,
	"expires_at" timestamp with time zone,
	"last_used_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "households" ADD COLUMN "access_code" text;--> statement-breakpoint
ALTER TABLE "login_tokens" ADD COLUMN "signup_code" text;--> statement-breakpoint
ALTER TABLE "login_tokens" ADD COLUMN "signup_role" "role";--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "welcomed_at" timestamp with time zone;--> statement-breakpoint
-- Everyone who has already signed in has seen the old welcome; only people who haven't joined yet get the new one.
UPDATE "users" SET "welcomed_at" = coalesce("last_login_at", "created_at") WHERE "last_login_at" IS NOT NULL;
