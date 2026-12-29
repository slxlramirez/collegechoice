CREATE TABLE "scholarship_briefs" (
	"scholarship_id" text PRIMARY KEY NOT NULL,
	"household_id" text NOT NULL,
	"data" jsonb NOT NULL,
	"model" text DEFAULT '' NOT NULL,
	"researched_by_id" text,
	"researched_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "scholarship_essays" (
	"id" text PRIMARY KEY NOT NULL,
	"scholarship_id" text NOT NULL,
	"household_id" text NOT NULL,
	"prompt_id" text NOT NULL,
	"prompt" text NOT NULL,
	"word_limit" integer,
	"limit_text" text DEFAULT '' NOT NULL,
	"custom" boolean DEFAULT false NOT NULL,
	"draft" text DEFAULT '' NOT NULL,
	"draft_saved_at" timestamp with time zone,
	"framing" jsonb,
	"example" text,
	"feedback" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "scholarship_briefs" ADD CONSTRAINT "scholarship_briefs_scholarship_id_scholarships_id_fk" FOREIGN KEY ("scholarship_id") REFERENCES "public"."scholarships"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scholarship_briefs" ADD CONSTRAINT "scholarship_briefs_household_id_households_id_fk" FOREIGN KEY ("household_id") REFERENCES "public"."households"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scholarship_briefs" ADD CONSTRAINT "scholarship_briefs_researched_by_id_users_id_fk" FOREIGN KEY ("researched_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scholarship_essays" ADD CONSTRAINT "scholarship_essays_scholarship_id_scholarships_id_fk" FOREIGN KEY ("scholarship_id") REFERENCES "public"."scholarships"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scholarship_essays" ADD CONSTRAINT "scholarship_essays_household_id_households_id_fk" FOREIGN KEY ("household_id") REFERENCES "public"."households"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "scholarship_essays_prompt_idx" ON "scholarship_essays" USING btree ("scholarship_id","prompt_id");--> statement-breakpoint
CREATE INDEX "scholarship_essays_household_idx" ON "scholarship_essays" USING btree ("household_id");