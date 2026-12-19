CREATE TABLE "appeal_letters" (
	"id" text PRIMARY KEY NOT NULL,
	"household_id" text NOT NULL,
	"data" jsonb NOT NULL,
	"source" text NOT NULL,
	"edited_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "aid_status" ADD COLUMN "student_id" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "appeal_packets" ADD COLUMN "letter_requested_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "appeal_packets" ADD COLUMN "sender" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "appeal_letters" ADD CONSTRAINT "appeal_letters_household_id_households_id_fk" FOREIGN KEY ("household_id") REFERENCES "public"."households"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "appeal_letters_household_idx" ON "appeal_letters" USING btree ("household_id","created_at");