CREATE TYPE "public"."award_kind" AS ENUM('merit', 'need', 'work_study', 'loan');--> statement-breakpoint
CREATE TYPE "public"."research_status" AS ENUM('pending', 'running', 'done', 'failed', 'no_key');--> statement-breakpoint
CREATE TYPE "public"."task_category" AS ENUM('application', 'financial_aid', 'scholarship', 'testing', 'visit', 'housing', 'enrollment', 'other');--> statement-breakpoint
CREATE TYPE "public"."task_owner" AS ENUM('student', 'parent', 'both');--> statement-breakpoint
CREATE TYPE "public"."task_source" AS ENUM('research', 'manual');--> statement-breakpoint
CREATE TABLE "awards" (
	"id" text PRIMARY KEY NOT NULL,
	"household_id" text NOT NULL,
	"school_id" text NOT NULL,
	"kind" "award_kind" NOT NULL,
	"name" text NOT NULL,
	"annual_amount" integer NOT NULL,
	"years" integer DEFAULT 4 NOT NULL,
	"notes" text DEFAULT '' NOT NULL,
	"added_by_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "school_images" (
	"school_id" text NOT NULL,
	"kind" text NOT NULL,
	"content_type" text NOT NULL,
	"data" "bytea" NOT NULL,
	"source_url" text NOT NULL,
	"fetched_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "school_images_school_id_kind_pk" PRIMARY KEY("school_id","kind")
);
--> statement-breakpoint
CREATE TABLE "tasks" (
	"id" text PRIMARY KEY NOT NULL,
	"household_id" text NOT NULL,
	"school_id" text,
	"title" text NOT NULL,
	"detail" text DEFAULT '' NOT NULL,
	"due_date" date,
	"category" "task_category" DEFAULT 'other' NOT NULL,
	"owner" "task_owner" DEFAULT 'both' NOT NULL,
	"url" text DEFAULT '' NOT NULL,
	"source" "task_source" DEFAULT 'manual' NOT NULL,
	"done" boolean DEFAULT false NOT NULL,
	"done_by_id" text,
	"done_at" timestamp with time zone,
	"created_by_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "wikidata_id" text;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "ipeds_id" text;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "latitude" double precision;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "longitude" double precision;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "profile" jsonb;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "research_status" "research_status";--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "research_started_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "researched_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "research_error" text;--> statement-breakpoint
ALTER TABLE "awards" ADD CONSTRAINT "awards_household_id_households_id_fk" FOREIGN KEY ("household_id") REFERENCES "public"."households"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "awards" ADD CONSTRAINT "awards_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "awards" ADD CONSTRAINT "awards_added_by_id_users_id_fk" FOREIGN KEY ("added_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "school_images" ADD CONSTRAINT "school_images_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_household_id_households_id_fk" FOREIGN KEY ("household_id") REFERENCES "public"."households"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_done_by_id_users_id_fk" FOREIGN KEY ("done_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_created_by_id_users_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "awards_school_idx" ON "awards" USING btree ("school_id");--> statement-breakpoint
CREATE INDEX "tasks_household_idx" ON "tasks" USING btree ("household_id");--> statement-breakpoint
CREATE INDEX "tasks_school_idx" ON "tasks" USING btree ("school_id");