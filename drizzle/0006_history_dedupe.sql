ALTER TYPE "public"."intake_status" ADD VALUE 'duplicate';--> statement-breakpoint
CREATE TABLE "change_log" (
	"id" text PRIMARY KEY NOT NULL,
	"household_id" text NOT NULL,
	"school_id" text,
	"school_name" text DEFAULT '' NOT NULL,
	"entity" text NOT NULL,
	"entity_id" text NOT NULL,
	"summary" text NOT NULL,
	"before" jsonb,
	"after" jsonb,
	"source" text NOT NULL,
	"item_id" text,
	"user_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "intake_items" ADD COLUMN "fingerprint" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "change_log" ADD CONSTRAINT "change_log_household_id_households_id_fk" FOREIGN KEY ("household_id") REFERENCES "public"."households"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "change_log_school_idx" ON "change_log" USING btree ("school_id","created_at");--> statement-breakpoint
CREATE INDEX "change_log_household_idx" ON "change_log" USING btree ("household_id","created_at");--> statement-breakpoint
CREATE INDEX "intake_fingerprint_idx" ON "intake_items" USING btree ("household_id","fingerprint");