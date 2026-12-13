/**
 * Turns school research done outside the app (e.g. in a Claude Code session, on a subscription
 * instead of the API) into SQL that stores it exactly like the app's own research would:
 * schools.profile, research_status = 'done', and the school's research tasks in the game plan
 * (tasks someone already checked off are kept).
 *
 *   npx tsx scripts/research-to-sql.ts "Trinity University=research/trinity.json" ... > research.sql
 *   ssh do02 'cd / && sudo -u postgres psql -d collegechoice -v ON_ERROR_STOP=1' < research.sql
 *
 * Each argument is "<exact school name as stored>=<profile JSON file>". Every file is checked
 * against SchoolProfileSchema first; nothing is written if any file fails. The SQL runs in one
 * transaction and stops if a name doesn't match exactly one school. --dry-run ends it with
 * ROLLBACK instead of COMMIT, to check it against the real database without changing anything.
 */
import { readFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { SchoolProfileSchema, type SchoolProfile } from "../src/lib/research-schema";

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function dollarQuote(s: string): string {
  let tag: string;
  do tag = `$q${randomBytes(4).toString("hex")}$`;
  while (s.includes(tag));
  return `${tag}${s}${tag}`;
}

function cleanTasks(p: SchoolProfile) {
  return p.tasks.map((t) => ({
    title: t.title.slice(0, 200),
    detail: t.detail.slice(0, 2000),
    dueDate: t.dueDate && ISO_DATE.test(t.dueDate) ? t.dueDate : null,
    category: t.category,
    owner: t.owner,
    url: t.url && /^https?:\/\//.test(t.url) ? t.url : "",
  }));
}

function historyLine(p: SchoolProfile): string {
  const cost = p.facts.costOfAttendance ? `cost of attendance $${p.facts.costOfAttendance.toLocaleString("en-US")}/yr, ` : "";
  return `Researched: ${cost}${p.applicationDeadlines.length} dates, ${p.scholarships.length} scholarships, ${p.tasks.length} to-dos`;
}

const dryRun = process.argv.includes("--dry-run");
const args = process.argv.slice(2).filter((a) => a !== "--dry-run");
if (!args.length) {
  console.error('usage: tsx scripts/research-to-sql.ts "School Name=profile.json" ...');
  process.exit(2);
}

const out: string[] = ["\\set ON_ERROR_STOP on", "BEGIN;"];
let failed = false;
for (const arg of args) {
  const eq = arg.lastIndexOf("=");
  const name = arg.slice(0, eq);
  const file = arg.slice(eq + 1);
  const parsed = SchoolProfileSchema.safeParse(JSON.parse(readFileSync(file, "utf8")));
  if (!parsed.success) {
    failed = true;
    console.error(`${name} (${file}) doesn't match the schema:\n${parsed.error.issues.map((i) => `  ${i.path.join(".")}: ${i.message}`).join("\n")}`);
    continue;
  }
  const profile = parsed.data;
  const tasks = cleanTasks(profile);
  console.error(`${name}: ok (${tasks.length} tasks, ${profile.scholarships.length} scholarships, ${profile.applicationDeadlines.length} deadlines)`);
  out.push(`DO $do$
DECLARE sid text; hid text; n int;
BEGIN
  SELECT count(*) INTO n FROM schools WHERE name = ${dollarQuote(name)};
  IF n <> 1 THEN RAISE EXCEPTION 'expected exactly one school named %, found %', ${dollarQuote(name)}, n; END IF;
  SELECT id, household_id INTO sid, hid FROM schools WHERE name = ${dollarQuote(name)};
  UPDATE schools SET profile = ${dollarQuote(JSON.stringify(profile))}::jsonb, research_status = 'done',
    researched_at = now(), research_error = NULL WHERE id = sid;
  DELETE FROM tasks WHERE school_id = sid AND source = 'research' AND NOT done;
  INSERT INTO tasks (id, household_id, school_id, title, detail, due_date, category, owner, url, source)
  SELECT gen_random_uuid()::text, hid, sid, t.title, t.detail, t."dueDate", t.category::task_category, t.owner::task_owner, t.url, 'research'
  FROM jsonb_to_recordset(${dollarQuote(JSON.stringify(tasks))}::jsonb)
    AS t(title text, detail text, "dueDate" date, category text, owner text, url text)
  WHERE lower(t.title) NOT IN (SELECT lower(title) FROM tasks WHERE school_id = sid AND source = 'research' AND done);
  INSERT INTO change_log (id, household_id, school_id, school_name, entity, entity_id, summary, source)
  VALUES (gen_random_uuid()::text, hid, sid, ${dollarQuote(name)}, 'school', sid, ${dollarQuote(historyLine(profile))}, 'research');
END
$do$;`);
}
out.push(dryRun ? "ROLLBACK;" : "COMMIT;");
if (failed) process.exit(1);
console.log(out.join("\n"));
