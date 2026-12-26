CREATE TABLE "aid_packets" (
	"id" text PRIMARY KEY NOT NULL,
	"household_id" text NOT NULL,
	"kind" text NOT NULL,
	"school_id" text,
	"scholarship_id" text,
	"name" text DEFAULT '' NOT NULL,
	"voice" text DEFAULT 'parents' NOT NULL,
	"with_letter" boolean DEFAULT true NOT NULL,
	"greeting" text DEFAULT '' NOT NULL,
	"subject" text,
	"body" text,
	"documents" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"char_limit" integer,
	"page_limit" integer,
	"notes" text DEFAULT '' NOT NULL,
	"sent_on" date,
	"updated_by_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "file_events" (
	"id" text PRIMARY KEY NOT NULL,
	"household_id" text NOT NULL,
	"what" text NOT NULL,
	"action" text NOT NULL,
	"detail" text DEFAULT '' NOT NULL,
	"user_id" text,
	"at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "shared_letters" (
	"household_id" text NOT NULL,
	"kind" text NOT NULL,
	"subject" text DEFAULT '' NOT NULL,
	"body" text DEFAULT '' NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "shared_letters_household_id_kind_pk" PRIMARY KEY("household_id","kind")
);
--> statement-breakpoint
ALTER TABLE "appeal_files" ADD COLUMN "title" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "appeal_files" ADD COLUMN "pages" integer;--> statement-breakpoint
ALTER TABLE "appeal_files" ADD COLUMN "sealed" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "appeal_files" ADD COLUMN "packet_only" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "appeal_files" ADD COLUMN "numbers_covered" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "appeal_files" ADD COLUMN "expires_on" date;--> statement-breakpoint
ALTER TABLE "appeal_files" ADD COLUMN "expiry_notice_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "aid_packets" ADD CONSTRAINT "aid_packets_household_id_households_id_fk" FOREIGN KEY ("household_id") REFERENCES "public"."households"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "aid_packets" ADD CONSTRAINT "aid_packets_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "aid_packets" ADD CONSTRAINT "aid_packets_scholarship_id_scholarships_id_fk" FOREIGN KEY ("scholarship_id") REFERENCES "public"."scholarships"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "aid_packets" ADD CONSTRAINT "aid_packets_updated_by_id_users_id_fk" FOREIGN KEY ("updated_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "file_events" ADD CONSTRAINT "file_events_household_id_households_id_fk" FOREIGN KEY ("household_id") REFERENCES "public"."households"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "file_events" ADD CONSTRAINT "file_events_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shared_letters" ADD CONSTRAINT "shared_letters_household_id_households_id_fk" FOREIGN KEY ("household_id") REFERENCES "public"."households"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "aid_packets_household_idx" ON "aid_packets" USING btree ("household_id");--> statement-breakpoint
CREATE UNIQUE INDEX "aid_packets_school_idx" ON "aid_packets" USING btree ("household_id","school_id");--> statement-breakpoint
CREATE UNIQUE INDEX "aid_packets_scholarship_idx" ON "aid_packets" USING btree ("household_id","scholarship_id");--> statement-breakpoint
CREATE INDEX "file_events_household_idx" ON "file_events" USING btree ("household_id","at");