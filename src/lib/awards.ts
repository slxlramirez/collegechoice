// Matching awards so the same money is never counted twice. An award letter, an admission letter
// and a portal page can all name the same scholarship a little differently ("Rose-Hulman Merit
// Scholarship", "Merit Scholar", "Trustees' Scholarship"), so names are compared by their
// meaningful words, ignoring the school's own name and generic words.

const GENERIC = new Set([
  "scholarship", "scholarships", "scholar", "scholars", "award", "awards", "grant", "grants", "the", "of", "for", "and",
  "university", "college", "institute", "school", "technology", "s", "a", "an", "per", "year", "annual", "renewable",
]);

function words(name: string, schoolName = ""): Set<string> {
  const schoolWords = new Set(schoolName.toLowerCase().replace(/[^a-z0-9 ]+/g, " ").split(/\s+/));
  return new Set(
    name
      .toLowerCase()
      .replace(/['’]s\b/g, "")
      .replace(/[^a-z0-9 ]+/g, " ")
      .split(/\s+/)
      .filter((w) => w && !GENERIC.has(w) && !schoolWords.has(w))
      .map((w) => (w.length > 4 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w)), // trustees -> trustee
  );
}

/** True when a name says nothing specific ("Scholarship", "Merit award" at Rose-Hulman is not vague: "merit"). */
export function vagueAwardName(name: string, schoolName = ""): boolean {
  return words(name, schoolName).size === 0;
}

/** True when two award names plausibly mean the same award at one school. */
export function sameAwardName(a: string, b: string, schoolName = ""): boolean {
  if (a.trim().toLowerCase() === b.trim().toLowerCase()) return true;
  const x = words(a, schoolName);
  const y = words(b, schoolName);
  if (!x.size || !y.size) return false; // e.g. just "Scholarship": too vague to match on name alone
  const [small, big] = x.size <= y.size ? [x, y] : [y, x];
  return [...small].every((w) => big.has(w));
}

export type AwardLike = { id: string; name: string; kind: string; annualAmount: number };

/**
 * How a new award relates to the school's existing ones:
 *   same   - already recorded (same name, same amount)
 *   rename - the same money under another name: a similar name with the same amount, or a vague
 *            name ("merit scholarship") on either side with the same kind and amount
 *   likely - a differently named award of the same kind and yearly amount: almost always the same
 *            money described another way ("Academic Award" for the "Presidential Scholarship" on
 *            file), so it is not added; the family adds it by hand if it really is separate
 *   change - same award with a different yearly amount (the letter updated it)
 *   new    - a separate line item
 * Pass only awards recorded before this letter: line items within one letter are always separate
 * (Calvin's "Out of State Grant" and "FAFSA Filing Grant" are both $2,000 and both real).
 */
export function matchAward(
  existing: AwardLike[],
  next: { name: string; kind: string; annualAmount: number },
  schoolName: string,
): { kind: "same" | "rename" | "likely" | "change"; award: AwardLike } | { kind: "new" } {
  const byName = existing.filter((x) => sameAwardName(x.name, next.name, schoolName));
  const exact = byName.find((x) => x.annualAmount === next.annualAmount);
  if (exact) return { kind: exact.name.trim().toLowerCase() === next.name.trim().toLowerCase() ? "same" : "rename", award: exact };
  const sameMoney = existing.find(
    (x) =>
      x.kind === next.kind &&
      x.annualAmount === next.annualAmount &&
      (vagueAwardName(x.name, schoolName) || vagueAwardName(next.name, schoolName)),
  );
  if (sameMoney) return { kind: "rename", award: sameMoney };
  if (byName.length === 1) return { kind: "change", award: byName[0] };
  const twin = existing.find((x) => x.kind === next.kind && x.annualAmount === next.annualAmount);
  if (twin) return { kind: "likely", award: twin };
  return { kind: "new" };
}
