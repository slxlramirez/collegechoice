CREATE TABLE "intake_lessons" (
	"id" text PRIMARY KEY NOT NULL,
	"household_id" text,
	"item_id" text,
	"text" text NOT NULL,
	"created_by_id" text,
	"source" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "intake_lessons" ADD CONSTRAINT "intake_lessons_household_id_households_id_fk" FOREIGN KEY ("household_id") REFERENCES "public"."households"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "intake_lessons" ADD CONSTRAINT "intake_lessons_item_id_intake_items_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."intake_items"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "intake_lessons" ADD CONSTRAINT "intake_lessons_created_by_id_users_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "intake_lessons_household_idx" ON "intake_lessons" USING btree ("household_id");