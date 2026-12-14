/**
 * Stores an aid outlook (RecommendationsSchema JSON) for a household, shown on /outlook. Written
 * after a review in a Claude Code session for now.
 *
 * Checks the student-visible lines for family money (lib/outlook-privacy.ts) and lists any it
 * finds. While the outlook is open to students (lib/outlook-access.ts) it refuses to load until
 * they're rewritten, or pass --hide-from-student to accept that the student won't see those lines.
 *
 *   npx tsx scripts/recommendations-to-sql.ts <household-id> outlook.json [--hide-from-student] > o.sql
 *   ssh do02 'cd / && sudo -u postgres psql -d collegechoice -v ON_ERROR_STOP=1' < o.sql
 */
import { readFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { RecommendationsSchema } from "../src/lib/recommendations-schema";
import { outlookMoneyIssues } from "../src/lib/outlook-privacy";
import { OUTLOOK_OPEN_TO_STUDENTS } from "../src/lib/outlook-access";

const args = process.argv.slice(2);
const hideOk = args.includes("--hide-from-student");
const [householdId, file] = args.filter((a) => !a.startsWith("--"));
if (!householdId || !file) {
  console.error("usage: tsx scripts/recommendations-to-sql.ts <household-id> <outlook.json>");
  process.exit(2);
}
const parsed = RecommendationsSchema.safeParse(JSON.parse(readFileSync(file, "utf8")));
if (!parsed.success) {
  console.error(parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("\n"));
  process.exit(1);
}
const issues = outlookMoneyIssues(parsed.data);
if (issues.length) {
  console.error(`${issues.length} student-visible line(s) mention family money; the student view drops them:`);
  for (const i of issues) console.error(`  ${i.where} [${i.hits.join(", ")}]: ${i.text}`);
  if (OUTLOOK_OPEN_TO_STUDENTS && !hideOk) {
    console.error("The outlook is open to students: rewrite those lines without family money, or pass --hide-from-student.");
    process.exit(1);
  }
}
const json = JSON.stringify(parsed.data);
let tag: string;
do tag = `$q${randomBytes(4).toString("hex")}$`;
while (json.includes(tag) || householdId.includes(tag));
console.error(`ok: ${parsed.data.schools.length} schools, ${parsed.data.topScholarships.length} scholarship bets`);
console.log(`\\set ON_ERROR_STOP on
INSERT INTO recommendations (id, household_id, data) VALUES (gen_random_uuid()::text, ${tag}${householdId}${tag}, ${tag}${json}${tag}::jsonb);`);
