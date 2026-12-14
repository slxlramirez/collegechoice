/**
 * Pulls median pay by program from College Scorecard (field-of-study earnings) for the Payback
 * forecast, and prints ProgramEarningsListSchema JSON for scripts/earnings-to-sql.ts.
 *
 *   npx tsx scripts/scorecard-earnings.ts --cip 1419,1410 "Rice University" "Purdue University=243780" > earnings.json
 *
 * --cip      4-digit CIP codes of the student's major(s), e.g. 1419 Mechanical Engineering,
 *            1410 Electrical Engineering, 1109 Computer Science (find codes at nces.ed.gov/ipeds/cipcode)
 * schools    names exactly as in the app; add =<Scorecard id> when the name search picks the wrong
 *            campus (the id is in the school's collegescorecard.ed.gov URL)
 *
 * Bachelor's programs only. Uses the median 4 years after finishing, else 1 year after. Set
 * SCORECARD_API_KEY (free at api.data.gov/signup) for more than a few schools; DEMO_KEY is
 * rate-limited. Schools or programs with no published figure (small programs) are listed on
 * stderr and left out.
 */
import {
  ProgramEarningsListSchema,
  type ProgramEarnings,
} from "../src/lib/earnings-schema";

const args = process.argv.slice(2);
const cipAt = args.indexOf("--cip");
const cips =
  cipAt >= 0
    ? (args[cipAt + 1] ?? "")
        .split(",")
        .map((c) => c.trim())
        .filter(Boolean)
    : [];
const schools = args.filter((a, i) => !a.startsWith("--") && i !== cipAt + 1);
if (!cips.length || !schools.length) {
  console.error(
    'usage: tsx scripts/scorecard-earnings.ts --cip 1419[,1410] "School Name[=scorecardId]" ...',
  );
  process.exit(2);
}
const key = process.env.SCORECARD_API_KEY || "DEMO_KEY";
const API = "https://api.data.gov/ed/collegescorecard/v1/schools.json";
const FIELDS = [
  "id",
  "school.name",
  "school.city",
  "school.state",
  "latest.programs.cip_4_digit.code",
  "latest.programs.cip_4_digit.title",
  "latest.programs.cip_4_digit.credential.level",
  "latest.programs.cip_4_digit.earnings.4_yr.overall_median_earnings",
  "latest.programs.cip_4_digit.earnings.1_yr.overall_median_earnings",
].join(",");

type Program = {
  code: string;
  title: string;
  credential?: { level?: number };
  earnings?: Record<string, { overall_median_earnings?: number | null }>;
};
type Result = Record<string, unknown> & { id: number };

async function lookup(name: string, id?: string): Promise<Result | undefined> {
  const q = new URLSearchParams({
    api_key: key,
    fields: FIELDS,
    per_page: "20",
  });
  if (id) q.set("id", id);
  else q.set("school.name", name);
  const res = await fetch(`${API}?${q}`);
  if (!res.ok)
    throw new Error(
      `Scorecard ${res.status} for ${name}: ${(await res.text()).slice(0, 200)}`,
    );
  const results = ((await res.json()) as { results: Result[] }).results ?? [];
  // the name search also matches branch campuses: prefer the exact name, then "<name>-Main Campus",
  // then the shortest name that starts with it
  const lower = name.toLowerCase();
  const named = (r: Result) => String(r["school.name"]).toLowerCase();
  return (
    results.find((r) => named(r) === lower) ??
    results.find((r) => named(r) === `${lower}-main campus`) ??
    results
      .filter((r) => named(r).startsWith(lower))
      .sort((a, b) => named(a).length - named(b).length)[0] ??
    results[0]
  );
}

async function main() {
  const out: ProgramEarnings[] = [];
  for (const arg of schools) {
    const [name, id] = arg.split("=");
    const r = await lookup(name, id);
    if (!r) {
      console.error(`${name}: not found on Scorecard; pass =<id>`);
      continue;
    }
    console.error(
      `${name} → ${r["school.name"]} (${r["school.city"]}, ${r["school.state"]}; id ${r.id})`,
    );
    const programs =
      (r["latest.programs.cip_4_digit"] as Program[] | undefined) ?? [];
    for (const cip of cips) {
      const p = programs.find(
        (x) => x.code === cip && x.credential?.level === 3,
      );
      const four = p?.earnings?.["4_yr"]?.overall_median_earnings;
      const one = p?.earnings?.["1_yr"]?.overall_median_earnings;
      if (!p || (four == null && one == null)) {
        console.error(`  ${cip}: no published bachelor's pay figure`);
        continue;
      }
      out.push({
        school: name,
        field: p.title.replace(/\.$/, ""),
        credential: "Bachelor's",
        medianEarnings: Math.round((four ?? one)!),
        yearsAfter: four != null ? 4 : 1,
        source: "College Scorecard",
        url: `https://collegescorecard.ed.gov/school/?${r.id}`,
      });
      console.error(
        `  ${cip} ${p.title}: $${Math.round((four ?? one)!).toLocaleString("en-US")} (${four != null ? 4 : 1} yr after)`,
      );
    }
  }
  console.log(JSON.stringify(ProgramEarningsListSchema.parse(out), null, 2));
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
