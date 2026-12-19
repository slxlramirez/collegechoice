import "server-only";
import crypto from "node:crypto";
import { and, desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { proofDef, requestDef } from "./aid-catalog";
import { getAppeal } from "./appeal";
import { caseContext, getCase, proofChecklist, schoolFits, type ProofItem, type SchoolFit } from "./appeal-case";
import type { AppealCase } from "./appeal-case-schema";
import { AppealLetterSchema, SenderSchema, letterGaps, type AppealLetter, type Sender } from "./appeal-letter-schema";

// The letter and the packet behind Special circumstances: the stored draft, a parent's edits, who
// signs it, and how the letter, a one-page snapshot and the proof come together for one school.
// Parents only (every caller checks); never logged to the change log or shown to students.

export async function getLetter(householdId: string) {
  const db = await getDb();
  const row = await db.query.appealLetters.findFirst({ where: eq(schema.appealLetters.householdId, householdId), orderBy: [desc(schema.appealLetters.createdAt)] });
  return row ?? null;
}

/** A letter has to cover the case it was written from: one paragraph per request, no others. */
function fitsCase(letter: AppealLetter, c: AppealCase): string | null {
  const wanted = c.requests.map((r) => r.key);
  const got = letter.requests.map((r) => r.key);
  if (new Set(got).size !== got.length) return "requests: one paragraph per request";
  const extra = got.find((k) => !wanted.includes(k));
  if (extra) return `requests: ${extra} isn't a request in the case`;
  const missing = wanted.find((k) => !got.includes(k));
  if (missing) return `requests: no paragraph for ${missing}`;
  if (!letter.body.some((p) => p.trim())) return "body: at least one paragraph";
  return null;
}

/** Stores a new draft (validated against the schema and the current case) and clears the request. */
export async function saveLetter(householdId: string, input: unknown, source: "session" | "ai"): Promise<{ ok: true; letter: AppealLetter } | { ok: false; error: string }> {
  const parsed = AppealLetterSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ") };
  const row = await getCase(householdId);
  if (!row) return { ok: false, error: "There is no case to write the letter from" };
  const bad = fitsCase(parsed.data, row.data);
  if (bad) return { ok: false, error: bad };
  const db = await getDb();
  await db.insert(schema.appealLetters).values({ id: crypto.randomUUID(), householdId, data: parsed.data, source });
  await db.update(schema.appealPackets).set({ letterRequestedAt: null }).where(eq(schema.appealPackets.householdId, householdId));
  return { ok: true, letter: parsed.data };
}

const paragraphs = (text: string) =>
  text
    .split(/\n\s*\n/)
    .map((p) => p.replace(/\s*\n\s*/g, " ").trim())
    .filter(Boolean);

/** A parent's wording: replaces the text of the latest draft, keeping its request keys. */
export async function editLetter(
  householdId: string,
  input: { subject: string; opening: string; body: string; closing: string; requests: Record<string, string> },
): Promise<{ ok: true } | { ok: false; error: string }> {
  const row = await getLetter(householdId);
  if (!row) return { ok: false, error: "There's no draft to edit yet." };
  const one = (s: string, max: number) => paragraphs(s).join(" ").slice(0, max);
  const data: AppealLetter = {
    ...row.data,
    subject: one(input.subject, 200) || row.data.subject,
    opening: one(input.opening, 3000),
    body: paragraphs(input.body.slice(0, 12000)),
    closing: one(input.closing, 3000),
    requests: row.data.requests.map((r) => ({ key: r.key, paragraph: one(input.requests[r.key] ?? r.paragraph, 3000) })),
  };
  if (!data.opening || !data.body.length) return { ok: false, error: "The opening and the story can't be empty." };
  const db = await getDb();
  await db.update(schema.appealLetters).set({ data, editedAt: new Date() }).where(and(eq(schema.appealLetters.id, row.id), eq(schema.appealLetters.householdId, householdId)));
  return { ok: true };
}

export async function saveSender(householdId: string, userId: string, input: Record<string, unknown>): Promise<{ ok: true } | { ok: false; error: string }> {
  const parsed = SenderSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Check those details." };
  const sender = Object.fromEntries(Object.entries(parsed.data).filter(([, v]) => v)) as Sender;
  const db = await getDb();
  // not updatedAt: who signs isn't part of the story, so it mustn't make the case look out of date
  await db
    .insert(schema.appealPackets)
    .values({ householdId, sender, updatedById: userId })
    .onConflictDoUpdate({ target: schema.appealPackets.householdId, set: { sender } });
  return { ok: true };
}

/** The sender as saved, with the family's own names filled in where nothing has been typed yet. */
export async function getSender(householdId: string): Promise<Sender> {
  const db = await getDb();
  const [packet, people] = await Promise.all([
    db.query.appealPackets.findFirst({ where: eq(schema.appealPackets.householdId, householdId) }),
    db.query.users.findMany({ where: eq(schema.users.householdId, householdId) }),
  ]);
  const saved = packet?.sender ?? {};
  const names = (role: "parent" | "student") => people.filter((p) => p.role === role && p.name.trim()).map((p) => p.name.trim());
  return {
    ...saved,
    signers: saved.signers ?? names("parent").join(" and "),
    student: saved.student ?? names("student")[0] ?? "",
  };
}

/** What a writer needs to draft the letter: the case, everything behind it, and who is writing. */
export async function letterContext(householdId: string) {
  const [context, row, sender, previous] = await Promise.all([caseContext(householdId), getCase(householdId), getSender(householdId), getLetter(householdId)]);
  const { catalog, previousCase: _drop, ...rest } = context;
  void _drop;
  return {
    case: row?.data ?? null,
    ...rest,
    requestLabels: catalog.requests.map((r) => ({ key: r.key, label: r.label, changes: r.changes, needs: r.needs })),
    proofLabels: catalog.proofs.map((p) => ({ key: p.key, label: p.label })),
    writers: sender.signers || "the parents",
    student: sender.student || "the student",
    // a parent's own wording is the best guide to their voice, so the next draft sees it
    previousLetter: previous ? { editedByFamily: Boolean(previous.editedAt), ...previous.data } : null,
  };
}

/** Where the letter stands, for the step bar and the pages. */
export async function letterProgress(householdId: string) {
  const [row, c, appeal, sender] = await Promise.all([getLetter(householdId), getCase(householdId), getAppeal(householdId), getSender(householdId)]);
  const gaps = row ? letterGaps(row.data) : [];
  return {
    hasLetter: Boolean(row),
    requested: appeal.letterRequestedAt,
    // the case was rebuilt after this draft, so the letter may argue yesterday's case
    stale: Boolean(row && c && c.createdAt.getTime() > row.createdAt.getTime()),
    // or the case's requests changed under it, and a paragraph is now missing or left over
    mismatch: row && c ? fitsCase(row.data, c.data) : null,
    gaps,
    senderMissing: (["signers", "student", "address"] as const).filter((k) => !sender[k]),
  };
}

// ---- one school's packet ----

export type LetterText = {
  date: string;
  from: string[]; // the sender block, top of the page
  to: string[];
  re: string[];
  greeting: string;
  paragraphs: string[];
  signoff: string;
  signers: string[];
  enclosures: string[];
};

export type Enclosure = { key: string; label: string; required: boolean; state: ProofItem["state"]; files: { id: string; filename: string }[] };

export type SchoolPacket = {
  school: SchoolFit;
  letter: LetterText | null; // null until there is a draft
  snapshot: Snapshot;
  enclosures: Enclosure[]; // the proof this school's requests rest on, required first
  problems: string[]; // what stands between this packet and sending it
  notes: string[]; // worth knowing, but not a reason to wait
};

export type Snapshot = {
  student: string;
  income: { year: number; agi: number | undefined; note: string }[];
  medicalPerYear: number | undefined;
  requests: { label: string; figure: string }[];
};

const TZ = "America/Chicago";
const longDate = (d: Date) => d.toLocaleDateString("en-US", { timeZone: TZ, year: "numeric", month: "long", day: "numeric" });

/** The proof a school should get: what backs a request it can act on, or a claim that stands as context. */
function enclosuresFor(c: AppealCase, fit: SchoolFit, items: ProofItem[]): Enclosure[] {
  const live = new Set(fit.requests.filter((r) => r.fit !== "no").map((r) => r.key));
  const claimIds = new Set(
    c.claims
      .filter((claim) => {
        const backs = c.requests.filter((r) => r.claimIds.includes(claim.id));
        return backs.length === 0 || backs.some((r) => live.has(r.key));
      })
      .map((claim) => claim.id),
  );
  return items
    .filter((i) => i.key !== "family_letter" && i.state !== "not_needed" && i.claimIds.some((id) => claimIds.has(id)))
    .filter((i) => {
      const only = proofDef(i.key)?.only;
      return !only || live.has(only);
    })
    .map((i) => ({ key: i.key, label: i.label, required: i.required, state: i.state, files: i.files }));
}

/** The letter as it goes to one school: shared story, only the requests that school can act on. */
export function letterFor(letter: AppealLetter, sender: Sender, fit: SchoolFit, enclosures: string[], on = new Date()): LetterText {
  const live = fit.requests.filter((r) => r.fit !== "no").map((r) => r.key);
  const student = sender.student || "[[student's name]]";
  return {
    date: longDate(on),
    from: [sender.signers ?? "", ...(sender.address ?? "").split("\n"), sender.phone ?? "", sender.email ?? ""].map((x) => x.trim()).filter(Boolean),
    to: ["Office of Financial Aid", fit.name],
    re: [`Re: ${letter.subject}`, `Student: ${student}${fit.studentId ? `, ID ${fit.studentId}` : ""}`],
    greeting: "To the Financial Aid Office:",
    paragraphs: [letter.opening, ...letter.body, ...letter.requests.filter((r) => live.includes(r.key)).map((r) => r.paragraph), letter.closing].filter((p) => p.trim()),
    signoff: "Sincerely,",
    signers: [sender.signers || "[[your names]]"],
    enclosures,
  };
}

/** Everything that goes to each school, and what's still in the way. One entry per school in play. */
export async function schoolPackets(householdId: string): Promise<SchoolPacket[]> {
  const [row, letterRow, appeal, sender] = await Promise.all([getCase(householdId), getLetter(householdId), getAppeal(householdId), getSender(householdId)]);
  if (!row) return [];
  const c = row.data;
  const [fits, progress] = await Promise.all([schoolFits(householdId, c), letterProgress(householdId)]);
  const items = proofChecklist(c, appeal.files, appeal.proofStatus);
  return fits.map((fit) => {
    const enclosures = enclosuresFor(c, fit, items);
    const live = fit.requests.filter((r) => r.fit !== "no");
    const snapshot: Snapshot = {
      student: sender.student ?? "",
      income: (appeal.answers.incomeByYear ?? []).map((y) => ({ year: y.year, agi: y.agi, note: y.note ?? "" })),
      medicalPerYear: appeal.answers.medicalCostsPerYear,
      requests: live.map((r) => ({ label: requestDef(r.key)?.label ?? r.label, figure: r.figure })),
    };
    const hasSnapshot = snapshot.income.length > 0 || snapshot.requests.length > 0;
    const listed = [...(hasSnapshot ? ["Financial snapshot (one page)"] : []), ...enclosures.filter((e) => e.files.length).map((e) => e.label)];
    const problems: string[] = [];
    const notes: string[] = [];
    if (!letterRow) problems.push("The letter hasn't been drafted yet.");
    else {
      if (progress.mismatch) problems.push("The case's requests changed after the letter was drafted. Draft the letter again.");
      else if (progress.stale) notes.push("The case was rebuilt after the letter was drafted. Read the letter against it once more.");
      if (progress.gaps.length) problems.push(`The letter still has ${progress.gaps.length} gap${progress.gaps.length === 1 ? "" : "s"} to fill in: ${progress.gaps.slice(0, 3).join("; ")}${progress.gaps.length > 3 ? "…" : ""}.`);
    }
    if (progress.senderMissing.length) problems.push("Add who is signing and your address on the letter step.");
    const missing = enclosures.filter((e) => e.required && !e.files.length);
    if (missing.length) problems.push(`Still to add: ${missing.map((e) => e.label.toLowerCase()).join(", ")}.`);
    if (!live.length) problems.push("None of the case's requests fit this school's forms.");
    if (!fit.studentId) notes.push("Add the student's ID at this school if you have it. Offices file by it.");
    const figureless = live.filter((r) => /^missing\b/i.test(r.figure.trim()));
    if (figureless.length) notes.push(`No figure yet for: ${figureless.map((r) => r.label.toLowerCase()).join(", ")}. Answer the interview and rebuild the case.`);
    return {
      school: fit,
      letter: letterRow ? letterFor(letterRow.data, sender, fit, listed) : null,
      snapshot,
      enclosures,
      problems,
      notes,
    };
  });
}
