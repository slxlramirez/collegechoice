/**
 * Loads scholarship research (JSON arrays matching ScholarshipFindingSchema) into every family's
 * scholarship list ("all"), or one household's, as SQL run on the server:
 *
 *   npx tsx scripts/scholarships-to-sql.ts [--dry-run] <all|household-id> saaf.json texas.json … > s.sql
 *   ssh do02 'cd / && sudo -u postgres psql -d collegechoice -v ON_ERROR_STOP=1' < s.sql
 *
 * Every entry is validated first. The same scholarship (same name and provider, ignoring case)
 * is updated in place: its facts are refreshed, but its status, fit, notes and "won" amount are
 * kept. Duplicates across the input files are merged. One transaction. A family that starts later
 * gets a copy of the facts when it's created (src/lib/scholarship-catalog.ts).
 */
import { readFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { ScholarshipFindingSchema, type ScholarshipFinding } from "../src/lib/scholarship-schema";

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const q = (s: string) => {
  let tag: string;
  do tag = `$q${randomBytes(4).toString("hex")}$`;
  while (s.includes(tag));
  return `${tag}${s}${tag}`;
};
const key = (f: ScholarshipFinding) => `${f.name.trim().toLowerCase()}|${f.provider.trim().toLowerCase()}`;

const dryRun = process.argv.includes("--dry-run");
const [householdId, ...files] = process.argv.slice(2).filter((a) => a !== "--dry-run");
if (!householdId || !files.length) {
  console.error("usage: tsx scripts/scholarships-to-sql.ts [--dry-run] <all|household-id> <file.json>...");
  process.exit(2);
}

const all = new Map<string, ScholarshipFinding>();
let bad = 0;
for (const file of files) {
  const raw = JSON.parse(readFileSync(file, "utf8"));
  const list: unknown[] = Array.isArray(raw) ? raw : [];
  let ok = 0;
  for (const [i, item] of list.entries()) {
    const p = ScholarshipFindingSchema.safeParse(item);
    if (!p.success) {
      bad++;
      console.error(`${file}[${i}] skipped: ${p.error.issues.map((x) => `${x.path.join(".")}: ${x.message}`).join("; ")}`);
      continue;
    }
    const f = p.data;
    if (!/^https?:\/\//.test(f.url)) f.url = "";
    if (f.deadline && !ISO.test(f.deadline)) f.deadline = null;
    if (!all.has(key(f))) all.set(key(f), f);
    ok++;
  }
  console.error(`${file}: ${ok} ok`);
}
console.error(`${all.size} unique scholarships${bad ? `, ${bad} skipped` : ""}`);

const rows = [...all.values()].map((f) => ({
  name: f.name.trim().slice(0, 200),
  provider: f.provider.trim().slice(0, 200),
  url: f.url,
  amount_text: f.amountText.slice(0, 200),
  amount_min: f.amountMin == null ? null : Math.round(f.amountMin),
  amount_max: f.amountMax == null ? null : Math.round(f.amountMax),
  renewable: f.renewable,
  deadline: f.deadline,
  deadline_note: f.deadlineNote.slice(0, 400),
  level: f.level,
  region: f.region.slice(0, 120),
  eligibility: f.eligibility.slice(0, 2000),
  requirements: f.requirements.slice(0, 20),
  merit_based: f.meritBased,
  need_based: f.needBased,
  fields: f.fields.slice(0, 20),
  restrictions: f.restrictions.slice(0, 20),
}));

// Which families get it: every one, or just the one named.
const targets = householdId === "all" ? "SELECT id FROM households" : `SELECT ${q(householdId)}::text AS id`;

console.log(`\\set ON_ERROR_STOP on
BEGIN;
WITH src AS (
  SELECT * FROM jsonb_to_recordset(${q(JSON.stringify(rows))}::jsonb) AS t(
    name text, provider text, url text, amount_text text, amount_min int, amount_max int, renewable boolean,
    deadline date, deadline_note text, level text, region text, eligibility text, requirements jsonb,
    merit_based boolean, need_based boolean, fields jsonb, restrictions jsonb)
), hh AS (
  ${targets}
), upd AS (
  UPDATE scholarships s SET url = src.url, amount_text = src.amount_text, amount_min = src.amount_min, amount_max = src.amount_max,
    renewable = src.renewable, deadline = src.deadline, deadline_note = src.deadline_note, level = src.level::scholarship_level,
    region = src.region, eligibility = src.eligibility, requirements = src.requirements, merit_based = src.merit_based,
    need_based = src.need_based, fields = src.fields, restrictions = src.restrictions, updated_at = now()
  FROM src, hh
  WHERE s.household_id = hh.id AND lower(s.name) = lower(src.name) AND lower(s.provider) = lower(src.provider)
  RETURNING s.id
)
INSERT INTO scholarships (id, household_id, name, provider, url, amount_text, amount_min, amount_max, renewable, deadline,
  deadline_note, level, region, eligibility, requirements, merit_based, need_based, fields, restrictions)
SELECT gen_random_uuid()::text, hh.id, src.name, src.provider, src.url, src.amount_text, src.amount_min, src.amount_max, src.renewable,
  src.deadline, src.deadline_note, src.level::scholarship_level, src.region, src.eligibility, src.requirements, src.merit_based,
  src.need_based, src.fields, src.restrictions
FROM src CROSS JOIN hh
WHERE NOT EXISTS (
  SELECT 1 FROM scholarships s WHERE s.household_id = hh.id AND lower(s.name) = lower(src.name) AND lower(s.provider) = lower(src.provider)
);
SELECT count(DISTINCT household_id) AS families, count(*) AS scholarships_now FROM scholarships WHERE household_id IN (${targets});
${dryRun ? "ROLLBACK;" : "COMMIT;"}`);
