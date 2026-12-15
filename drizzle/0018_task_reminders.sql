-- To-do reminder emails already sent (src/lib/reminders.ts). Its journal "when" is set just before
-- 0018_aid_case (on claude/financial-aid-phase-1), so both run whichever is deployed first.

CREATE TABLE "task_reminders" (
	"task_id" text NOT NULL,
	"due_date" date NOT NULL,
	"step" text NOT NULL,
	"user_id" text NOT NULL,
	"sent_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "task_reminders_task_id_due_date_step_user_id_pk" PRIMARY KEY("task_id","due_date","step","user_id")
);
--> statement-breakpoint
ALTER TABLE "task_reminders" ADD CONSTRAINT "task_reminders_task_id_tasks_id_fk" FOREIGN KEY ("task_id") REFERENCES "public"."tasks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "task_reminders" ADD CONSTRAINT "task_reminders_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;