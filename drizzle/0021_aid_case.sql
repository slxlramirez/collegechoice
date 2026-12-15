CREATE TABLE "aid_status" (
	"school_id" text PRIMARY KEY NOT NULL,
	"household_id" text NOT NULL,
	"fafsa_filed_on" date,
	"css_filed_on" date,
	"need_offer_on" date,
	"appeal_status" text DEFAULT 'not_started' NOT NULL,
	"appeal_sent_on" date,
	"office_answers" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"updated_by_id" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "appeal_cases" (
	"id" text PRIMARY KEY NOT NULL,
	"household_id" text NOT NULL,
	"data" jsonb NOT NULL,
	"source" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "appeal_packets" ADD COLUMN "interview" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "appeal_packets" ADD COLUMN "proof_status" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "appeal_packets" ADD COLUMN "case_requested_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "aid_status" ADD CONSTRAINT "aid_status_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "aid_status" ADD CONSTRAINT "aid_status_household_id_households_id_fk" FOREIGN KEY ("household_id") REFERENCES "public"."households"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "aid_status" ADD CONSTRAINT "aid_status_updated_by_id_users_id_fk" FOREIGN KEY ("updated_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "appeal_cases" ADD CONSTRAINT "appeal_cases_household_id_households_id_fk" FOREIGN KEY ("household_id") REFERENCES "public"."households"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "appeal_cases_household_idx" ON "appeal_cases" USING btree ("household_id","created_at");