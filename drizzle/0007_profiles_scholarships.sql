CREATE TYPE "public"."fit" AS ENUM('strong', 'possible', 'unlikely', 'unknown');--> statement-breakpoint
CREATE TYPE "public"."scholarship_level" AS ENUM('local', 'county', 'state', 'national', 'school');--> statement-breakpoint
CREATE TYPE "public"."scholarship_status" AS ENUM('new', 'interested', 'applying', 'submitted', 'won', 'not_selected', 'not_eligible', 'skipped');--> statement-breakpoint
CREATE TABLE "family_profiles" (
	"household_id" text PRIMARY KEY NOT NULL,
	"data" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"updated_by_id" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "recommendations" (
	"id" text PRIMARY KEY NOT NULL,
	"household_id" text NOT NULL,
	"data" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "scholarships" (
	"id" text PRIMARY KEY NOT NULL,
	"household_id" text NOT NULL,
	"name" text NOT NULL,
	"provider" text DEFAULT '' NOT NULL,
	"url" text DEFAULT '' NOT NULL,
	"amount_text" text DEFAULT '' NOT NULL,
	"amount_min" integer,
	"amount_max" integer,
	"renewable" boolean,
	"deadline" date,
	"deadline_note" text DEFAULT '' NOT NULL,
	"level" "scholarship_level" DEFAULT 'national' NOT NULL,
	"region" text DEFAULT '' NOT NULL,
	"eligibility" text DEFAULT '' NOT NULL,
	"requirements" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"merit_based" boolean DEFAULT true NOT NULL,
	"need_based" boolean DEFAULT false NOT NULL,
	"fields" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"restrictions" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"status" "scholarship_status" DEFAULT 'new' NOT NULL,
	"fit" "fit" DEFAULT 'unknown' NOT NULL,
	"fit_reason" text DEFAULT '' NOT NULL,
	"won_annual_amount" integer,
	"won_years" integer,
	"notes" text DEFAULT '' NOT NULL,
	"task_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "student_profiles" (
	"user_id" text PRIMARY KEY NOT NULL,
	"household_id" text NOT NULL,
	"data" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"steps_done" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"completed_at" timestamp with time zone,
	"coach_read" jsonb,
	"coach_read_at" timestamp with time zone,
	"coach_reads" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "family_profiles" ADD CONSTRAINT "family_profiles_household_id_households_id_fk" FOREIGN KEY ("household_id") REFERENCES "public"."households"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "family_profiles" ADD CONSTRAINT "family_profiles_updated_by_id_users_id_fk" FOREIGN KEY ("updated_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recommendations" ADD CONSTRAINT "recommendations_household_id_households_id_fk" FOREIGN KEY ("household_id") REFERENCES "public"."households"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scholarships" ADD CONSTRAINT "scholarships_household_id_households_id_fk" FOREIGN KEY ("household_id") REFERENCES "public"."households"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_profiles" ADD CONSTRAINT "student_profiles_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_profiles" ADD CONSTRAINT "student_profiles_household_id_households_id_fk" FOREIGN KEY ("household_id") REFERENCES "public"."households"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "scholarships_household_idx" ON "scholarships" USING btree ("household_id");