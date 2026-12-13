CREATE TYPE "public"."intake_source" AS ENUM('email', 'paste');--> statement-breakpoint
CREATE TYPE "public"."intake_status" AS ENUM('pending', 'processing', 'applied', 'held', 'ignored', 'failed');--> statement-breakpoint
ALTER TYPE "public"."task_source" ADD VALUE 'email';--> statement-breakpoint
CREATE TABLE "intake_attachments" (
	"id" text PRIMARY KEY NOT NULL,
	"item_id" text NOT NULL,
	"filename" text NOT NULL,
	"content_type" text NOT NULL,
	"size" integer NOT NULL,
	"data" "bytea" NOT NULL
);
--> statement-breakpoint
CREATE TABLE "intake_items" (
	"id" text PRIMARY KEY NOT NULL,
	"household_id" text NOT NULL,
	"user_id" text,
	"source" "intake_source" NOT NULL,
	"from_address" text DEFAULT '' NOT NULL,
	"subject" text DEFAULT '' NOT NULL,
	"body" text DEFAULT '' NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"status" "intake_status" DEFAULT 'pending' NOT NULL,
	"reason" text DEFAULT '' NOT NULL,
	"auth_check" text DEFAULT '' NOT NULL,
	"summary" text DEFAULT '' NOT NULL,
	"actions" jsonb,
	"applied" jsonb,
	"processed_by" text DEFAULT '' NOT NULL,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL,
	"processed_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "intake_attachments" ADD CONSTRAINT "intake_attachments_item_id_intake_items_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."intake_items"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "intake_items" ADD CONSTRAINT "intake_items_household_id_households_id_fk" FOREIGN KEY ("household_id") REFERENCES "public"."households"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "intake_items" ADD CONSTRAINT "intake_items_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "intake_attachments_item_idx" ON "intake_attachments" USING btree ("item_id");--> statement-breakpoint
CREATE INDEX "intake_household_idx" ON "intake_items" USING btree ("household_id","received_at");