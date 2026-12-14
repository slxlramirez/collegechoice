/**
 * Loads typical pay by program and school (ProgramEarningsListSchema JSON) for a household's
 * Payback forecast. Each entry names the school exactly as in the app; re-loading the same
 * school, field and credential updates it.
 *
 *   npx tsx scripts/earnings-to-sql.ts <household-id> earnings.json > e.sql
 *   ssh do02 'cd / && sudo -u postgres psql -d collegechoice -v ON_ERROR_STOP=1' < e.sql
 *
 * A school name that doesn't match fails the load (school_id would be null).
 */
import { readFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { ProgramEarningsListSchema } from "../src/lib/earnings-schema";

const [householdId, file] = process.argv.slice(2);
if (!householdId || !file) {
  console.error("usage: tsx scripts/earnings-to-sql.ts <household-id> <earnings.json>");
  process.exit(2);
}
const parsed = ProgramEarningsListSchema.safeParse(JSON.parse(readFileSync(file, "utf8")));
if (!parsed.success) {
  console.error(parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("\n"));
  process.exit(1);
}
let tag: string;
const all = JSON.stringify(parsed.data) + householdId;
do tag = `$q${randomBytes(4).toString("hex")}$`;
while (all.includes(tag));
const q = (s: string) => `${tag}${s}${tag}`;

const rows = parsed.data.map(
  (e) => `INSERT INTO program_earnings (id, household_id, school_id, field, credential, median_earnings, years_after, source, url)
VALUES (gen_random_uuid()::text, ${q(householdId)}, (SELECT id FROM schools WHERE household_id = ${q(householdId)} AND lower(name) = lower(${q(e.school)})), ${q(e.field)}, ${q(e.credential)}, ${e.medianEarnings}, ${e.yearsAfter}, ${q(e.source)}, ${q(e.url)})
ON CONFLICT (school_id, field, credential) DO UPDATE SET median_earnings = EXCLUDED.median_earnings, years_after = EXCLUDED.years_after, source = EXCLUDED.source, url = EXCLUDED.url;`,
);
console.error(`ok: ${parsed.data.length} program(s)`);
console.log(`\\set ON_ERROR_STOP on\nBEGIN;\n${rows.join("\n")}\nCOMMIT;`);
