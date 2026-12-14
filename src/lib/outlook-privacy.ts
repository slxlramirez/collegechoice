import type { Recommendations } from "./recommendations-schema";

// The aid outlook is written for parents. Before the student sees it, anything that talks about
// the family's own money comes out: income, the budget, the 529, savings, taxes, hardship.
// Two layers use this: scripts/recommendations-to-sql.ts refuses to load an outlook that trips it
// (while the outlook is open to students), and the Outlook page drops tripping sentences and items
// from the student's view, which also covers outlooks saved before this check existed.
//
// A word list can't catch every phrasing, so the outlook writer is also told which fields students
// see (recommendations-schema.ts). Merit, scholarships and published costs are fine to mention.

const FAMILY_MONEY: RegExp[] = [
  /\bincomes?\b/i,
  /\bsalar(?:y|ies)\b/i,
  /\bearnings\b/i,
  /\b(?:you|parents?|we|they) earn\b/i, // not "earn the Presidential award"
  /\bwages?\b/i,
  /\bbudget/i,
  /\b529\b/,
  /\bsavings?\b/i,
  /\bsaved\b/i,
  /\bcollege fund\b/i,
  /\bafford\b/i, // "can't afford"; "affordable" is about the school, not the family
  /\b(?:you|your family|the family|parents?|we)\b[^.]{0,30}\b(?:pay|cover|contribute)\b/i, // not "the award could cover tuition"
  /\bout[- ]of[- ]pocket\b/i,
  /\bcontributions?\b/i,
  /\b(?:EFC|SAI)\b/,
  /\bstudent aid index\b/i,
  /\bpell\b/i,
  /\b(?:parent )?PLUS loans?\b/, // the parents' loan; the student's own loan is fine to mention
  /\btax(?:es| returns?)\b/i,
  /\bW-?2s?\b/i,
  /\bassets?\b/i,
  /\bnet worth\b/i,
  /\bhome equity\b/i,
  /\bmortgage\b/i,
  /\b(?:job loss|laid off|unemploy\w*)\b/i,
  /\b(?:illness|disabilit\w*|divorc\w*|hardship|medical (?:bills|expenses|costs|debt))\b/i,
  /\bfinancial (?:situation|circumstances|picture)\b/i,
  /\bfamily'?s? (?:finances|money|situation|means|debt)\b/i,
  /\$\s?\d[\d,.]*k?\s*(?:a|per|\/)\s*(?:year|yr)\b(?=[^.]*\b(?:you|your|family|parents?)\b)/i,
];

/** The family-money phrases in one piece of text (empty when it's clean). */
export function familyMoneyHits(text: string): string[] {
  return FAMILY_MONEY.map((re) => re.exec(text)?.[0]).filter((m): m is string => !!m);
}

export type MoneyIssue = { where: string; text: string; hits: string[] };

/** Every student-visible line of an outlook that mentions family money. */
export function outlookMoneyIssues(o: Recommendations): MoneyIssue[] {
  const issues: MoneyIssue[] = [];
  const check = (where: string, text: string) => {
    for (const sentence of sentences(text)) {
      const hits = familyMoneyHits(sentence);
      if (hits.length) issues.push({ where, text: sentence, hits });
    }
  };
  for (const s of o.schools) {
    check(`${s.school} · outlook`, s.outlook);
    check(`${s.school} · more merit`, s.likelyMoreMerit);
    s.actions.forEach((a, i) => check(`${s.school} · action ${i + 1}`, a));
  }
  o.topScholarships.forEach((t) => {
    check(`Scholarship · ${t.name}`, t.name);
    check(`Scholarship · ${t.name} · why`, t.why);
  });
  o.watchOuts.forEach((w, i) => check(`Watch out ${i + 1}`, w));
  return issues;
}

/**
 * The outlook as the student may see it: no summary or need-based notes (written from family
 * income), and every sentence or item that mentions family money dropped.
 */
export function outlookForStudent(o: Recommendations): Recommendations {
  const clean = (text: string) => sentences(text).filter((x) => !familyMoneyHits(x).length).join(" ");
  const keep = (text: string) => !familyMoneyHits(text).length;
  return {
    summary: "",
    schools: o.schools.map((s) => ({
      ...s,
      outlook: clean(s.outlook),
      likelyMoreMerit: clean(s.likelyMoreMerit),
      needAidOutlook: "",
      actions: s.actions.filter(keep),
    })),
    topScholarships: o.topScholarships.filter((t) => keep(t.name)).map((t) => ({ ...t, why: clean(t.why) })),
    watchOuts: o.watchOuts.filter(keep),
  };
}

/** Splits prose into sentences, keeping "$4.5k" and "U.S." in one piece well enough for this. */
function sentences(text: string): string[] {
  return text
    .split(/(?<=[.!?])\s+(?=[A-Z0-9"'(])/)
    .map((x) => x.trim())
    .filter(Boolean);
}
