// Legacy: a school one of the parents graduated from. Many schools give admitted legacies an
// award (Trinity University: $1,000, one time) and ask applicants to say so on the application.
// Pure functions: the parents list their colleges in the family profile (parentColleges).

const STOP = new Set(["the", "of", "at", "university", "college", "univ", "u", "and", "in"]);

/** "The University of Texas at Austin" → "texas austin"; "Trinity" → "trinity". */
function core(name: string): string {
  return name
    .toLowerCase()
    .replace(/\(.*?\)|'\d{2}\b|\b(19|20)\d{2}\b/g, " ") // "(Logan)", "'98", "1998"
    .replace(/[^a-z0-9&\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w && !STOP.has(w))
    .join(" ");
}

/** The colleges the parents listed, one per comma, semicolon or line. */
export function parentCollegeList(parentColleges: string | undefined): string[] {
  return (parentColleges ?? "")
    .split(/[,;\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/** True when a school on the list is one of the parents' colleges. */
export function isLegacySchool(schoolName: string, parentColleges: string | undefined): boolean {
  // the name, plus any short form in parentheses: "… San Antonio (UTSA)" → also "utsa"
  const names = [core(schoolName), ...[...schoolName.matchAll(/\(([^)]+)\)/g)].map((m) => core(m[1]))].filter(Boolean);
  const words = (s: string) => ` ${s} `;
  return parentCollegeList(parentColleges).some((c) => {
    const p = core(c);
    if (p.length < 4) return false;
    // whole-word containment either way: "trinity" ⊂ "trinity", "texas a&m" ⊂ "texas a&m"
    return names.some((n) => words(n).includes(words(p)) || words(p).includes(words(n)));
  });
}

/** Research scholarships that read like legacy awards. */
export function looksLikeLegacyAward(text: string): boolean {
  return /\blegac(y|ies)\b|\balumni\b|\balumn(us|a|ae)\b|children of graduates/i.test(text);
}
