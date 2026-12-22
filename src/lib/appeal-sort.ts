import type { AppealCase, InterviewAnswer } from "./appeal-case-schema";

// Sort it out (/aid/special-circumstances/interview): everything in the case the family has to
// settle, as one list worked through one at a time. A conflict carries its own way out (agree to a
// wording, give a fact, pick an answer); a question is a fact. What they settle is kept with the
// packet as an interview answer under the item's id, so it reaches the next read and the letter.
// No server imports: the page and the actions both use it.

export type SortKind = "wording" | "fact" | "choice";

export type SortItem = {
  id: string;
  kind: SortKind;
  title: string; // what doesn't add up, or the question
  detail: string; // where it comes from, or what the answer changes
  fix: string; // what settling it does for the letter; "" for a question
  said: string;
  suggest: string;
  ask: string;
  options: string[];
  decides: "letter" | "request" | "proof" | null;
};

const GOT_IT = "Understood. The letter will say it this way.";

/** The case's conflicts, then its questions, in the order the case gives them (most consequential first). */
export function sortItems(c: AppealCase): SortItem[] {
  const seen = new Set<string>();
  const out: SortItem[] = [];
  c.conflicts.forEach((x, i) => {
    // cases written before conflicts carried a fix have none of these fields
    const id = x.id || `conflict-${i + 1}`;
    if (seen.has(id)) return;
    seen.add(id);
    const kind: SortKind = x.kind === "wording" && x.suggest ? "wording" : x.kind === "fact" ? "fact" : "choice";
    out.push({
      id,
      kind,
      title: x.what,
      detail: x.sources,
      fix: x.fix,
      said: x.said ?? "",
      suggest: x.suggest ?? "",
      ask: x.ask ?? "",
      options: kind === "choice" ? (x.options?.length ? x.options : [GOT_IT]) : [],
      decides: null,
    });
  });
  for (const q of c.questions) {
    if (seen.has(q.id)) continue;
    seen.add(q.id);
    out.push({ id: q.id, kind: "fact", title: q.question, detail: q.why, fix: "", said: "", suggest: "", ask: "", options: [], decides: q.decides });
  }
  return out;
}

export const USE_PREFIX = "Use this wording: ";
export const OWN_PREFIX = "My wording: ";
export const WRONG_PREFIX = "Not right: ";

/**
 * The answer to keep for how the family settled an item, or null when there's nothing to keep
 * (an empty box). mode: use (the suggested wording), own (their wording), wrong (it isn't right,
 * with why), pick (option number `text`), answer (a fact, or their own answer to a choice).
 */
export function settledAnswer(item: SortItem, mode: string, text: string): string | null {
  const t = text.trim().slice(0, 1500);
  if (mode === "use") return item.kind === "wording" ? `${USE_PREFIX}${item.suggest}` : null;
  if (mode === "pick") return item.options[Number(t)] ?? null;
  if (!t) return null;
  if (mode === "own") return `${OWN_PREFIX}${t}`;
  if (mode === "wrong") return `${WRONG_PREFIX}${t}`;
  return mode === "answer" ? t : null;
}

/**
 * The answers that still stand. A wording the family agreed to belongs to the case that proposed
 * it: once a newer case no longer lists that item (it was replaced, or the facts changed), the
 * agreement is dropped, so an out-of-date sentence can't reach the next read or the letter.
 * Facts and choices are kept whatever the case asks now.
 */
export function liveAnswers<A extends { id: string; answer: string }>(c: AppealCase | null, interview: A[]): A[] {
  if (!c) return interview;
  const ids = new Set(sortItems(c).map((i) => i.id));
  return interview.filter((a) => ids.has(a.id) || !(a.answer.startsWith(USE_PREFIX) || a.answer.startsWith(OWN_PREFIX)));
}

/** Open items first to last, and the settled ones with what was decided. */
export function sortProgress(c: AppealCase, interview: InterviewAnswer[]) {
  const answers = new Map(interview.map((a) => [a.id, a]));
  const items = sortItems(c);
  const ids = new Set(items.map((i) => i.id));
  return {
    open: items.filter((i) => !answers.has(i.id)),
    settled: items.filter((i) => answers.has(i.id)).map((i) => ({ item: i, answer: answers.get(i.id)! })),
    // answers to questions an earlier case asked and this one doesn't
    earlier: liveAnswers(c, interview).filter((a) => !ids.has(a.id)),
    total: items.length,
  };
}
