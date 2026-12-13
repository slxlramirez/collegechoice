/**
 * Stores an aid outlook (RecommendationsSchema JSON) for a household, shown on /outlook (parents
 * only). Written after a review in a Claude Code session for now.
 *
 *   npx tsx scripts/recommendations-to-sql.ts <household-id> outlook.json > o.sql
 *   ssh do02 'cd / && sudo -u postgres psql -d collegechoice -v ON_ERROR_STOP=1' < o.sql
 */
import { readFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { RecommendationsSchema } from "../src/lib/recommendations-schema";

const [householdId, file] = process.argv.slice(2);
if (!householdId || !file) {
  console.error("usage: tsx scripts/recommendations-to-sql.ts <household-id> <outlook.json>");
  process.exit(2);
}
const parsed = RecommendationsSchema.safeParse(JSON.parse(readFileSync(file, "utf8")));
if (!parsed.success) {
  console.error(parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("\n"));
  process.exit(1);
}
const json = JSON.stringify(parsed.data);
let tag: string;
do tag = `$q${randomBytes(4).toString("hex")}$`;
while (json.includes(tag) || householdId.includes(tag));
console.error(`ok: ${parsed.data.schools.length} schools, ${parsed.data.topScholarships.length} scholarship bets`);
console.log(`\\set ON_ERROR_STOP on
INSERT INTO recommendations (id, household_id, data) VALUES (gen_random_uuid()::text, ${tag}${householdId}${tag}, ${tag}${json}${tag}::jsonb);`);
