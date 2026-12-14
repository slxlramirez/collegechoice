import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { ResearchOutputSchema, fromResearchOutput, type SchoolProfile } from "./research-schema";

// Two steps:
//   1. Claude researches the school on the web (web_search + web_fetch, server-side tools) and
//      writes up its findings with sources.
//   2. A second call turns those notes into the SchoolProfile JSON (structured outputs), so the
//      shape is guaranteed and nothing in step 1 has to be formatted just so.
// Server-side refusal fallback is on (fallbacks: "default"), so a classifier false positive on a
// web page falls back to another model instead of failing the research.

const MODEL = "claude-opus-5-5";

/**
 * Automatic web research through the API. Off unless RESEARCH_AUTO=1 as well as a key, so a key
 * set for the email intake doesn't start research spending; for now research runs in a Claude
 * Code session (README "School research").
 */
export function researchEnabled(): boolean {
  return Boolean(process.env.ANTHROPIC_API_KEY) && process.env.RESEARCH_AUTO === "1";
}

export type ResearchInput = {
  name: string;
  program: string;
  city: string;
  state: string;
  website: string;
  homeState: string; // the family's state (FAMILY_HOME_STATE), for in-state vs out-of-state costs; "" if unknown
  today: string; // YYYY-MM-DD
};

const SYSTEM = `You research US colleges for a family whose student is a high-school senior applying for entry in fall 2027 (the 2026-27 admission cycle; FAFSA and CSS Profile for the 2027-28 aid year). They need accurate, current, specific facts they can act on: deadlines, required forms, scholarships and costs.

Use the school's official pages (admissions, financial aid, scholarships, the program's own pages) as the primary source. Use the College Scorecard or Common Data Set for enrollment, acceptance rate and net price. Prefer pages for the 2026-27 or 2027-28 cycle; when only an older year is published, say which year.

Report only what you found. If you could not confirm a date or a number, say so rather than estimating. Include the URL for every fact.`;

function researchPrompt(s: ResearchInput): string {
  const where = [s.city, s.state].filter(Boolean).join(", ");
  return `Research ${s.name}${s.program ? `, specifically ${s.program}` : ""}${where ? ` (${where})` : ""}${s.website ? `, website ${s.website}` : ""}. Today is ${s.today}.

Find and write up:
1. Overview: setting, undergraduate enrollment, acceptance rate, test policy for fall 2027 entry.
2. Cost: total cost of attendance and tuition for 2026-27 or the latest year (${s.homeState ? `for a ${s.homeState} resident; note whether that is in-state or out-of-state` : "both in-state and out-of-state if they differ"}), and the average net price.
3. Application rounds and deadlines for fall 2027 entry (Early Decision, Early Action, Regular Decision, priority/scholarship deadlines), and when decisions come out.${s.program ? ` Note anything specific to applying to ${s.program} (separate application, direct admission, major-specific deadlines).` : ""}
4. Financial aid: which forms are required (FAFSA, CSS Profile, school-specific forms), the priority deadline, the net price calculator link.
5. Scholarships: institutional merit scholarships (amounts, whether automatic or by application, deadlines, honors programs), need-based aid, and departmental scholarships${s.program ? ` for ${s.program}` : ""}.
6. Housing and enrollment deposit deadlines, if published.
7. A to-do list for this family for this school: each concrete step with its date, who does it (student for applications and essays, parent for FAFSA/CSS finances, both for visits and decisions) and the official link. Include steps whose dates have passed only if they can still be done late.

Be thorough but concise.`;
}

export async function researchSchool(input: ResearchInput): Promise<SchoolProfile> {
  const client = new Anthropic();

  // ---- step 1: web research ----
  const messages: Anthropic.Beta.BetaMessageParam[] = [{ role: "user", content: researchPrompt(input) }];
  let notes = "";
  for (let turn = 0; turn < 6; turn++) {
    const res = await client.beta.messages
      .stream({
        model: MODEL,
        max_tokens: 32000,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        thinking: { type: "adaptive" },
        output_config: { effort: "high" },
        system: SYSTEM,
        tools: [
          { type: "web_search_20260209", name: "web_search", max_uses: 12, user_location: { type: "approximate", country: "US" } },
          { type: "web_fetch_20260209", name: "web_fetch", max_uses: 12, max_content_tokens: 20000 },
        ],
        messages,
      })
      .finalMessage();

    if (res.stop_reason === "refusal") throw new Error("The research request was declined.");
    notes += res.content
      .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text")
      .map((b) => b.text + (b.citations?.length ? `\n[sources: ${[...new Set(b.citations.map((c) => ("url" in c ? c.url : "")).filter(Boolean))].join(", ")}]` : ""))
      .join("\n");
    if (res.stop_reason !== "pause_turn") break;
    // server-side tool loop hit its iteration limit: send the turn back and it resumes
    messages.push({ role: "assistant", content: res.content });
  }
  if (!notes.trim()) throw new Error("The research came back empty.");

  // ---- step 2: structure it ----
  const parsed = await client.messages.parse({
    model: MODEL,
    max_tokens: 16000,
    output_config: { effort: "low", format: zodOutputFormat(ResearchOutputSchema) },
    system:
      "Convert research notes about a college into the given JSON structure. Use only what the notes say; use an empty string where the notes don't give a value. Dates must be YYYY-MM-DD. Keep every URL the notes cite in sources. Order tasks by due date, undated ones last.",
    messages: [{ role: "user", content: `School: ${input.name}${input.program ? ` (${input.program})` : ""}\nToday: ${input.today}\n\nResearch notes:\n\n${notes}` }],
  });
  if (parsed.stop_reason === "refusal") throw new Error("Structuring the research was declined.");
  if (!parsed.parsed_output) throw new Error("The research couldn't be structured.");
  return fromResearchOutput(parsed.parsed_output);
}
