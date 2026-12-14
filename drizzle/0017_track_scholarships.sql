-- Scholarships the family already marked Interested or Applying are now "tracked": each gets
-- the "Apply: …" to-do (with its deadline) that tracking adds (lib/scholarship-tracking.ts), so
-- they show on the game plan and in today's one thing like newly tracked ones.
WITH picked AS MATERIALIZED (
	SELECT
		s.id AS scholarship_id,
		gen_random_uuid()::text AS task_id,
		s.household_id,
		left('Apply: ' || s.name, 200) AS title,
		left(concat_ws(' · ', nullif(s.provider, ''), nullif(s.amount_text, ''), CASE WHEN s.deadline IS NULL THEN nullif(s.deadline_note, '') END), 2000) AS detail,
		s.deadline,
		s.url
	FROM "scholarships" s
	WHERE s.status IN ('interested', 'applying') AND s.task_id IS NULL
), added AS (
	INSERT INTO "tasks" ("id", "household_id", "school_id", "title", "detail", "due_date", "category", "owner", "url", "source")
	SELECT task_id, household_id, NULL, title, detail, deadline, 'scholarship', 'both', url, 'manual' FROM picked
	RETURNING "id"
)
UPDATE "scholarships" s SET "task_id" = p.task_id FROM picked p WHERE s.id = p.scholarship_id;
