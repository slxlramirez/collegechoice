import "server-only";
import crypto from "node:crypto";
import { asc, desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { CLAIMS, LEAVE_OUT, OFFICE_BASICS, PROOFS, REQUESTS, proofDef, requestDef, requestFit, usesCssProfile, type FormFit } from "./aid-catalog";
import { appealContext, getAppeal, offeredFacts } from "./appeal";
import { AppealCaseSchema, PROOF_MARKS, type AppealCase, type InterviewAnswer, type ProofMark } from "./appeal-case-schema";
import { liveAnswers, sortProgress } from "./appeal-sort";

// The case behind Special circumstances: stored reads, the interview answers that feed the next
// one, the proof checklist, and how the case's requests land at each school. Parents only (every
// caller checks); never logged to the change log or shown to students.

export async function getCase(householdId: string) {
  const db = await getDb();
  const row = await db.query.appealCases.findFirst({ where: eq(schema.appealCases.householdId, householdId), orderBy: [desc(schema.appealCases.createdAt)] });
  return row ?? null;
}

/** Stores a new case (validated), clears the request, and offers the facts it found. */
export async function saveCase(householdId: string, input: unknown, source: "session" | "ai"): Promise<{ ok: true; case: AppealCase } | { ok: false; error: string }> {
  const parsed = AppealCaseSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ") };
  const data = parsed.data;
  const ids = new Set(data.claims.map((c) => c.id));
  if (ids.size !== data.claims.length) return { ok: false, error: "claims: ids must be unique" };
  const itemIds = [...data.conflicts.map((x) => x.id), ...data.questions.map((q) => q.id)];
  if (new Set(itemIds).size !== itemIds.length || itemIds.some((id) => !id.trim())) return { ok: false, error: "conflicts and questions: every id must be set and unique across both" };
  const loose = data.conflicts.find((x) => (x.kind === "wording" && (!x.said.trim() || !x.suggest.trim())) || (x.kind === "fact" && !x.ask.trim()) || (x.kind === "choice" && x.options.length < 2));
  if (loose) return { ok: false, error: `conflicts: ${loose.id} needs its way to settle it (wording: said and suggest; fact: ask; choice: two or more options)` };
  const orphan = data.requests.find((r) => !r.claimIds.length || r.claimIds.some((id) => !ids.has(id)));
  if (orphan) return { ok: false, error: `requests: ${orphan.key} must name the claims that support it` };
  const db = await getDb();
  const proposals = await offeredFacts(householdId, data.facts);
  await db.insert(schema.appealCases).values({ id: crypto.randomUUID(), householdId, data, source });
  await db
    .insert(schema.appealPackets)
    .values({ householdId, caseRequestedAt: null, proposals })
    .onConflictDoUpdate({ target: schema.appealPackets.householdId, set: { caseRequestedAt: null, proposals } });
  return { ok: true, case: data };
}

/** Saves (or, with a blank answer, removes) one interview answer. */
export async function saveInterviewAnswer(householdId: string, userId: string, a: { id: string; question: string; why: string; answer: string }): Promise<void> {
  const db = await getDb();
  const packet = await db.query.appealPackets.findFirst({ where: eq(schema.appealPackets.householdId, householdId) });
  const rest = (packet?.interview ?? []).filter((x) => x.id !== a.id);
  const answer = a.answer.trim().slice(0, 2000);
  const interview: InterviewAnswer[] = answer
    ? [...rest, { id: a.id.slice(0, 80), question: a.question.slice(0, 500), why: a.why.slice(0, 500), answer, answeredAt: new Date().toISOString() }]
    : rest;
  await db
    .insert(schema.appealPackets)
    .values({ householdId, interview, updatedById: userId })
    .onConflictDoUpdate({ target: schema.appealPackets.householdId, set: { interview, updatedById: userId, updatedAt: new Date() } });
}

/** Marks a checklist item requested or not needed, or clears the mark. */
export async function setProofMark(householdId: string, userId: string, key: string, mark: string): Promise<void> {
  if (!proofDef(key)) return;
  const db = await getDb();
  const packet = await db.query.appealPackets.findFirst({ where: eq(schema.appealPackets.householdId, householdId) });
  const proofStatus: Record<string, ProofMark> = { ...(packet?.proofStatus ?? {}) };
  if ((PROOF_MARKS as readonly string[]).includes(mark)) proofStatus[key] = mark as ProofMark;
  else delete proofStatus[key];
  // not updatedAt: a rebuild never reads these marks, so they mustn't make the case look out of date
  await db
    .insert(schema.appealPackets)
    .values({ householdId, proofStatus, updatedById: userId })
    .onConflictDoUpdate({ target: schema.appealPackets.householdId, set: { proofStatus, updatedById: userId } });
}

export type ProofItem = {
  key: string;
  label: string;
  says: string; // what any copy has to show
  mustSay: string[]; // what this family's copy has to show, from the case
  slow: boolean;
  required: boolean; // a claim doesn't stand without it; otherwise it only strengthens one
  claimIds: string[];
  claims: string[]; // statements of the claims it proves
  files: { id: string; filename: string }[];
  state: "have" | "requested" | "not_needed" | "missing";
};

/**
 * The proof checklist: one item per document the case's claims need, with the files already in the
 * packet for it and whether it's been asked for. Required items come first, and among them the
 * slow ones (a physician's letter).
 */
export function proofChecklist(c: AppealCase, files: { id: string; filename: string; docType: string }[], marks: Record<string, ProofMark>): ProofItem[] {
  const items = new Map<string, ProofItem>();
  for (const claim of c.claims) {
    for (const p of claim.proofs) {
      const def = proofDef(p.key);
      if (!def) continue;
      const item =
        items.get(p.key) ??
        ({ key: p.key, label: def.label, says: def.says, mustSay: [], slow: def.slow === true, required: false, claimIds: [], claims: [], files: [], state: "missing" } satisfies ProofItem);
      // cases written before proofs carried a need fall back to the catalog's usual answer
      if (((p as { need?: string }).need ?? (def.optional ? "optional" : "required")) === "required") item.required = true;
      if (!item.claimIds.includes(claim.id)) item.claimIds.push(claim.id);
      if (p.mustSay.trim() && !item.mustSay.includes(p.mustSay.trim())) item.mustSay.push(p.mustSay.trim());
      if (!item.claims.includes(claim.statement)) item.claims.push(claim.statement);
      items.set(p.key, item);
    }
  }
  for (const item of items.values()) {
    item.files = files.filter((f) => f.docType === item.key).map((f) => ({ id: f.id, filename: f.filename }));
    item.state = item.files.length ? "have" : (marks[item.key] ?? "missing");
  }
  return [...items.values()].sort((a, b) => Number(b.required) - Number(a.required) || Number(b.slow) - Number(a.slow));
}

export type SchoolFit = {
  id: string;
  name: string;
  status: string;
  css: boolean;
  forms: string[];
  aidUrl: string | null;
  studentId: string;
  sentOn: string | null;
  requests: { key: string; label: string; fit: FormFit; figure: string }[];
  questions: { key: string; question: string; answer: string }[]; // to put to the aid office, with what it said
  stage: "forms" | "offer" | "ready" | "sent" | "decided";
};

/**
 * How the case lands at each school: which requests its forms let it act on, the questions to put
 * to its aid office, and where it stands. A school can't adjust a need calculation it hasn't
 * made, so the stage stays at "forms" until the forms are in and "offer" until need is calculated.
 */
export async function schoolFits(householdId: string, c: AppealCase | null): Promise<SchoolFit[]> {
  const db = await getDb();
  const [schools, statuses, awards] = await Promise.all([
    db.query.schools.findMany({ where: eq(schema.schools.householdId, householdId), orderBy: [asc(schema.schools.name)] }),
    db.query.aidStatus.findMany({ where: eq(schema.aidStatus.householdId, householdId) }),
    db.query.awards.findMany({ where: eq(schema.awards.householdId, householdId) }),
  ]);
  return schools
    .filter((s) => s.status !== "denied")
    .map((s) => {
      const st = statuses.find((x) => x.schoolId === s.id);
      const forms = s.profile?.financialAid.formsRequired ?? [];
      const css = usesCssProfile(forms);
      const requests = (c?.requests ?? []).map((r) => ({ key: r.key, label: requestDef(r.key)?.label ?? r.key, fit: requestFit(r.key, css), figure: r.figure }));
      const asked = [
        ...OFFICE_BASICS.map((q) => ({ key: q.key as string, question: q.question as string })),
        ...requests.filter((r) => r.fit !== "no").map((r) => ({ key: r.key, question: requestDef(r.key)?.askOffice ?? "" })),
      ].filter((q) => q.question);
      const formsIn = Boolean(st?.fafsaFiledOn) && (!css || Boolean(st?.cssFiledOn));
      // need-based aid already recorded from an award letter means the school has calculated need
      const offer = Boolean(st?.needOfferOn) || awards.some((a) => a.schoolId === s.id && (a.kind === "need" || a.kind === "work_study"));
      const stage: SchoolFit["stage"] =
        st?.appealStatus === "decided" ? "decided" : st?.appealStatus === "sent" ? "sent" : offer ? "ready" : !formsIn ? "forms" : "offer";
      return {
        id: s.id,
        name: s.name,
        status: s.status,
        css,
        forms,
          aidUrl: s.profile?.financialAid.aidUrl ?? null,
        studentId: st?.studentId ?? "",
        sentOn: st?.appealSentOn ?? null,
        requests,
        questions: asked.map((q) => ({ ...q, answer: st?.officeAnswers[q.key] ?? "" })),
        stage,
      };
    })
    .sort((a, b) => Number(b.css) - Number(a.css));
}

/**
 * Everything a reader needs to build the case: the story in the family's words, their answers
 * (walkthrough and interview), the file list, the schools, the catalog to pick from and the last
 * case. Files themselves are read separately.
 */
export async function caseContext(householdId: string) {
  const [appeal, context, previous] = await Promise.all([getAppeal(householdId), appealContext(householdId), getCase(householdId)]);
  return {
    story: appeal.notes,
    answers: context.story,
    // a wording agreed to under an item the latest case dropped no longer stands
    interview: liveAnswers(previous?.data ?? null, appeal.interview).map((a) => ({ id: a.id, question: a.question, answer: a.answer })),
    files: appeal.readable.map((f) => ({ id: f.id, filename: f.filename, docType: f.docType })),
    family: context.family,
    schools: context.schools.map((s) => ({ name: s.name, state: s.state, status: s.status, setting: s.setting, aidFormsRequired: s.aidFormsRequired, usesCssProfile: usesCssProfile(s.aidFormsRequired), meritAidPerYear: s.meritAidPerYear, needAidPerYear: s.needAidPerYear })),
    catalog: {
      claims: CLAIMS.map((c) => ({ key: c.key, label: c.label, usualRequests: c.requests, usualProofs: c.proofs })),
      requests: REQUESTS.map((r) => ({ key: r.key, label: r.label, changes: r.changes, needs: r.needs, fafsaOnlySchools: r.fafsa, cssProfileSchools: r.css })),
      proofs: PROOFS.map((p) => ({ key: p.key, label: p.label, says: p.says })),
      alwaysLeaveOut: LEAVE_OUT,
    },
    previousCase: previous?.data ?? null,
  };
}

/** What the family changed after `since`, in words: "2 answers in Sort it out", "a document". */
function changesSince(appeal: Awaited<ReturnType<typeof getAppeal>>, since: number): string[] {
  const answers = appeal.interview.map((a) => Date.parse(a.answeredAt) || 0).filter((t) => t > since);
  const files = appeal.readable.filter((f) => f.createdAt.getTime() > since).length;
  const out: string[] = [];
  if (answers.length) out.push(answers.length === 1 ? "an answer in Sort it out" : `${answers.length} answers in Sort it out`);
  if (files) out.push(files === 1 ? "a document" : `${files} documents`);
  // the packet keeps one date for everything else, so this is as exact as it gets
  if ((appeal.updatedAt?.getTime() ?? 0) > Math.max(since, ...answers) + 2000 || !out.length) out.push("something in your story or answers");
  return out;
}

/** Where the walkthrough stands, for the step bar. */
export async function caseProgress(householdId: string) {
  const [appeal, row] = await Promise.all([getAppeal(householdId), getCase(householdId)]);
  const c = row?.data ?? null;
  const open = c ? sortProgress(c, appeal.interview).open.length : 0;
  const proofs = c ? proofChecklist(c, appeal.files, appeal.proofStatus) : [];
  const told = appeal.notes.trim() !== "" || Object.keys(appeal.answers).length > 0 || appeal.readable.length > 0;
  // anything the family changed after the case was written
  const changedAt = Math.max(
    appeal.updatedAt?.getTime() ?? 0,
    ...appeal.readable.map((f) => f.createdAt.getTime()),
    ...appeal.interview.map((a) => Date.parse(a.answeredAt) || 0),
  );
  const since = (row?.createdAt.getTime() ?? 0) + 2000;
  const stale = Boolean(row) && changedAt > since;
  return {
    told,
    hasCase: Boolean(c),
    builtAt: row?.createdAt ?? null,
    stale,
    changes: stale ? changesSince(appeal, since) : [],
    requested: appeal.caseRequestedAt,
    openQuestions: open + appeal.proposals.filter((p) => p.status === "proposed").length,
    proofsDone: proofs.filter((p) => p.state === "have" || p.state === "not_needed").length,
    proofsTotal: proofs.length,
    requiredOpen: proofs.filter((p) => p.required && p.state !== "have" && p.state !== "not_needed").length,
  };
}
