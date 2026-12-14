// Who runs the app and which versions of the Terms and Privacy Policy are current.
//
// The three blanks must be filled in before the documents take effect. Until then the pages show
// a draft banner and nobody is asked to agree (legalReady() is false).
//
// Changing either version asks everyone to agree again at their next visit. Bump the version (use
// the date) whenever the meaning of a document changes; typo fixes don't need it.

export const LEGAL = {
  appName: "Keep Your Kidneys",
  /** the person or company that runs the app, e.g. "Jane Doe" or "Example Labs LLC" */
  operator: "Orange Pulley, LLC",
  /** the person who answers privacy, deletion and legal requests */
  contactName: "Logan Ramirez",
  /** where privacy, deletion and legal requests go */
  contactEmail: "logan@orangepulley.com",
  /** the US state whose laws govern the Terms, e.g. "Texas" */
  governingState: "Texas",
  termsVersion: "2026-12-13",
  privacyVersion: "2026-12-13",
  effective: "December 13, 2026",
} as const;

export function legalReady(): boolean {
  // LEGAL_PREVIEW=1 turns the agreement flow on in local development, to test it before the blanks are filled
  if (process.env.NODE_ENV !== "production" && process.env.LEGAL_PREVIEW === "1") return true;
  return Boolean(LEGAL.operator && LEGAL.contactEmail && LEGAL.governingState);
}

/** What someone ticks, word for word; stored with each agreement. */
export function agreementStatement(role: "parent" | "student"): string {
  return role === "parent"
    ? `I have read and agree to the ${LEGAL.appName} Terms of Use (version ${LEGAL.termsVersion}) and Privacy Policy (version ${LEGAL.privacyVersion}), for myself and, as parent or legal guardian, for the student in my family.`
    : `I have read and agree to the ${LEGAL.appName} Terms of Use (version ${LEGAL.termsVersion}) and Privacy Policy (version ${LEGAL.privacyVersion}). If I am under 18, my parent or legal guardian has also agreed to them for me.`;
}
