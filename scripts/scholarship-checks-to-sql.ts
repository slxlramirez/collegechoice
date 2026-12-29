/**
 * Loads deadline checks (JSON arrays matching ScholarshipCheckSchema) onto one family's
 * scholarships, as SQL run on the server:
 *
 *   npx tsx scripts/scholarship-checks-to-sql.ts [--dry-run] <household-id> checks.json … > c.sql
 *   ssh do02 'cd / && sudo -u postgres psql -d collegechoice -v ON_ERROR_STOP=1' < c.sql
 *
 * Each check is matched to a scholarship by name and provider (ignoring case) and sets how far to
 * trust its deadline, where the date was read, and the family's "check before applying" list. The
 * scholarship's open "Apply" to-do moves to the new date. A date someone in the family locked is
 * never loosened back to a guess, and checklist items already ticked stay ticked when the same
 * item comes again. Names that match nothing are listed. One transaction.
 */
import { readFileSync } from "node:fs";
import { randomBytes, randomUUID } from "node:crypto";
import { ScholarshipCheckSchema, type ScholarshipCheck } from "../src/lib/scholarship-check-schema";

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const q = (s: string) => {
  let tag: string;
  do tag = `$q${randomBytes(4).toString("hex")}$`;
  while (s.includes(tag));
  return `${tag}${s}${tag}`;
};
const key = (c: ScholarshipCheck) => `${c.name.trim().toLowerCase()}|${c.provider.trim().toLowerCase()}`;

const dryRun = process.argv.includes("--dry-run");
const [householdId, ...files] = process.argv.slice(2).filter((a) => a !== "--dry-run");
if (!householdId || householdId === "all" || !files.length) {
  console.error("usage: tsx scripts/scholarship-checks-to-sql.ts [--dry-run] <household-id> <file.json>...");
  process.exit(2);
}

const all = new Map<string, ScholarshipCheck>();
let bad = 0;
for (const file of files) {
  const raw = JSON.parse(readFileSync(file, "utf8"));
  const list: unknown[] = Array.isArray(raw) ? raw : [];
  let ok = 0;
  for (const [i, item] of list.entries()) {
    const p = ScholarshipCheckSchema.safeParse(item);
    const why = !p.success
      ? p.error.issues.map((x) => `${x.path.join(".")}: ${x.message}`).join("; ")
      : p.data.deadline && !ISO.test(p.data.deadline)
        ? "deadline: not YYYY-MM-DD"
        : p.data.dateStatus !== "unknown" && !p.data.deadline
          ? `deadline: ${p.data.dateStatus} needs a date`
          : "";
    if (!p.success || why) {
      bad++;
      console.error(`${file}[${i}] skipped: ${why}`);
      continue;
    }
    all.set(key(p.data), p.data);
    ok++;
  }
  console.error(`${file}: ${ok} ok`);
}
console.error(`${all.size} checks${bad ? `, ${bad} skipped` : ""}`);
if (bad) process.exit(1);

const rows = [...all.values()].map((c) => ({
  name: c.name.trim(),
  provider: c.provider.trim(),
  deadline: c.deadline,
  date_status: c.dateStatus,
  date_source_url: /^https?:\/\//.test(c.dateSourceUrl) ? c.dateSourceUrl.slice(0, 2000) : "",
  deadline_note: c.deadlineNote.slice(0, 400),
  vetting: c.vetting.map((v) => ({ id: randomUUID(), text: v.text.trim(), who: v.who, ...(v.auto ? { auto: v.auto } : {}), done: false, doneBy: "", doneAt: null })),
}));

const hh = `${q(householdId)}::text`;
const same = "lower(s.name) = lower(chk.name) AND lower(s.provider) = lower(chk.provider)";
// a date the family locked themselves stays unless this check also confirms one
const keep = "(s.date_status = 'confirmed' AND chk.date_status <> 'confirmed')";

console.log(`\\set ON_ERROR_STOP on
BEGIN;
CREATE TEMP TABLE chk ON COMMIT DROP AS
  SELECT * FROM jsonb_to_recordset(${q(JSON.stringify(rows))}::jsonb) AS t(
    name text, provider text, deadline date, date_status text, date_source_url text, deadline_note text, vetting jsonb);
WITH upd AS (
  UPDATE scholarships s SET
    deadline = CASE WHEN ${keep} THEN s.deadline ELSE chk.deadline END,
    date_status = CASE WHEN ${keep} THEN s.date_status ELSE chk.date_status END,
    date_source_url = CASE WHEN ${keep} THEN s.date_source_url ELSE chk.date_source_url END,
    deadline_note = chk.deadline_note,
    date_checked_at = now(),
    vetting = (
      SELECT coalesce(jsonb_agg(coalesce((SELECT e || jsonb_build_object('who', n->'who') || CASE WHEN n ? 'auto' THEN jsonb_build_object('auto', n->'auto') ELSE '{}'::jsonb END FROM jsonb_array_elements(s.vetting) e WHERE e->>'text' = n->>'text' LIMIT 1), n)), '[]'::jsonb)
      FROM jsonb_array_elements(chk.vetting) n
    ),
    updated_at = now()
  FROM chk
  WHERE s.household_id = ${hh} AND ${same}
  RETURNING s.id, s.task_id, s.deadline
), moved AS (
  UPDATE tasks t SET due_date = upd.deadline FROM upd
  WHERE t.id = upd.task_id AND NOT t.done AND t.due_date IS DISTINCT FROM upd.deadline
  RETURNING t.id
)
SELECT (SELECT count(*) FROM upd) AS checked, (SELECT count(*) FROM moved) AS todos_moved;
SELECT chk.name AS not_found FROM chk
  WHERE NOT EXISTS (SELECT 1 FROM scholarships s WHERE s.household_id = ${hh} AND ${same});
SELECT date_status, count(*) FROM scholarships WHERE household_id = ${hh} AND status IN ('interested', 'applying') GROUP BY 1 ORDER BY 1;
${dryRun ? "ROLLBACK;" : "COMMIT;"}`);
