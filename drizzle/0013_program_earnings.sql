CREATE TABLE "program_earnings" (
	"id" text PRIMARY KEY NOT NULL,
	"household_id" text NOT NULL,
	"school_id" text NOT NULL,
	"field" text NOT NULL,
	"credential" text DEFAULT 'Bachelor''s' NOT NULL,
	"median_earnings" integer NOT NULL,
	"years_after" integer NOT NULL,
	"source" text DEFAULT '' NOT NULL,
	"url" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "program_earnings" ADD CONSTRAINT "program_earnings_household_id_households_id_fk" FOREIGN KEY ("household_id") REFERENCES "public"."households"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "program_earnings" ADD CONSTRAINT "program_earnings_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "program_earnings_school_field_idx" ON "program_earnings" USING btree ("school_id","field","credential");