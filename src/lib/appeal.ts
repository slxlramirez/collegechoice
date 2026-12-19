import "server-only";
import crypto from "node:crypto";
import { and, asc, desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import {
  AppealAnswersSchema,
  AppealPlanSchema,
  DOC_TYPE_KEYS,
  type AppealAnswers,
  type AppealPlan,
  type FactProposal,
} from "./appeal-schema";
import { PROOF_KEYS } from "./aid-catalog";
import { getFamilyProfile } from "./profile";
import { gapOf } from "./school-data";

// Special circumstances packet: storage, what a reader needs, and the plan it writes.
// Parents only (every caller checks); never logged to the change log or shown to students.

export const APPEAL_TYPES = ["application/pdf", "image/png", "image/jpeg", "image/webp", "text/plain"] as const;
export const MAX_APPEAL_FILES = 30; // the proof checklist runs to a couple of dozen items
export const MAX_APPEAL_FILE_BYTES = 15 * 1024 * 1024;

export async function getAppeal(householdId: string) {
  const db = await getDb();
  const [packet, files, plan] = await Promise.all([
    db.query.appealPackets.findFirst({ where: eq(schema.appealPackets.householdId, householdId) }),
    db
      .select({
        id: schema.appealFiles.id,
        filename: schema.appealFiles.filename,
        contentType: schema.appealFiles.contentType,
        docType: schema.appealFiles.docType,
        size: schema.appealFiles.size,
        createdAt: schema.appealFiles.createdAt,
      })
      .from(schema.appealFiles)
      .where(eq(schema.appealFiles.householdId, householdId))
      .orderBy(asc(schema.appealFiles.createdAt)),
    db.query.appealPlans.findFirst({ where: eq(schema.appealPlans.householdId, householdId), orderBy: [desc(schema.appealPlans.createdAt)] }),
  ]);
  return {
    notes: packet?.notes ?? "",
    answers: packet?.answers ?? {},
    proposals: packet?.proposals ?? [],
    requestedAt: packet?.requestedAt ?? null,
    interview: packet?.interview ?? [],
    proofStatus: packet?.proofStatus ?? {},
    caseRequestedAt: packet?.caseRequestedAt ?? null,
    letterRequestedAt: packet?.letterRequestedAt ?? null,
    updatedAt: packet?.updatedAt ?? null,
    files,
    plan: plan ?? null,
  };
}

/** A walkthrough document type or a proof from the checklist (aid-catalog.ts). */
export function isDocType(v: string): boolean {
  return (DOC_TYPE_KEYS as string[]).includes(v) || (PROOF_KEYS as string[]).includes(v);
}

/** Saves story answers from the walkthrough: only the sent fields change (blank clears). */
export async function saveAppealAnswers(householdId: string, userId: string, input: Record<string, unknown>): Promise<{ ok: true } | { ok: false; error: string }> {
  const parsed = AppealAnswersSchema.safeParse(input);
  if (!parsed.success) {
    const i = parsed.error.issues[0];
    return { ok: false, error: `${i.path.join(".") || "answers"}: ${i.message}` };
  }
  const db = await getDb();
  const packet = await db.query.appealPackets.findFirst({ where: eq(schema.appealPackets.householdId, householdId) });
  const merged: Record<string, unknown> = { ...(packet?.answers ?? {}) };
  for (const k of Object.keys(input)) {
    const v = (parsed.data as Record<string, unknown>)[k];
    if (v === undefined || v === "" || (Array.isArray(v) && !v.length)) delete merged[k];
    else merged[k] = v;
  }
  const answers = merged as AppealAnswers;
  await db
    .insert(schema.appealPackets)
    .values({ householdId, answers, updatedById: userId })
    .onConflictDoUpdate({ target: schema.appealPackets.householdId, set: { answers, updatedById: userId, updatedAt: new Date() } });
  return { ok: true };
}

/** One accepted fact folded into the answers (income by year, costs, dates, work effect…). */
function applyFact(a: AppealAnswers, f: FactProposal): AppealAnswers {
  const n = Number(f.value.replace(/[$,\s]/g, ""));
  switch (f.field) {
    case "agi": {
      const year = Number(f.year);
      if (!Number.isInteger(year) || !Number.isFinite(n)) return a;
      const rows = (a.incomeByYear ?? []).filter((r) => r.year !== year);
      const old = (a.incomeByYear ?? []).find((r) => r.year === year);
      return { ...a, incomeByYear: [...rows, { year, agi: n, note: old?.note }].sort((x, y) => x.year - y.year) };
    }
    case "medical_costs":
      return Number.isFinite(n) ? { ...a, medicalCostsPerYear: n } : a;
    case "since":
      return { ...a, since: f.value.slice(0, 20) };
    case "work_impact":
      return ["cannot_work", "part_time", "reduced", "other"].includes(f.value) ? { ...a, workImpact: f.value as AppealAnswers["workImpact"] } : a;
    case "who_affected":
      return { ...a, whoAffected: f.value.slice(0, 80) };
    case "condition":
      return { ...a, condition: f.value.slice(0, 200) };
  }
}

/** Accept (fold into the answers) or dismiss one fact found in the documents. */
export async function decideProposal(householdId: string, userId: string, id: string, accept: boolean): Promise<void> {
  const db = await getDb();
  const packet = await db.query.appealPackets.findFirst({ where: eq(schema.appealPackets.householdId, householdId) });
  if (!packet) return;
  const fact = packet.proposals.find((p) => p.id === id && p.status === "proposed");
  if (!fact) return;
  const answers = accept ? AppealAnswersSchema.parse(applyFact(packet.answers, fact)) : packet.answers;
  const proposals = packet.proposals.map((p) => (p.id === id ? { ...p, status: accept ? ("accepted" as const) : ("dismissed" as const) } : p));
  await db
    .update(schema.appealPackets)
    .set({ answers, proposals, updatedById: userId, updatedAt: new Date() })
    .where(eq(schema.appealPackets.householdId, householdId));
}

/** One file's bytes, only within its household. */
export async function appealFile(householdId: string | null, id: string) {
  const db = await getDb();
  return db.query.appealFiles.findFirst({
    where: householdId ? and(eq(schema.appealFiles.id, id), eq(schema.appealFiles.householdId, householdId)) : eq(schema.appealFiles.id, id),
  });
}

/**
 * What a reader needs besides the packet: each school (public or private, cost, aid so far, the
 * aid forms it asks for), the scholarships where need or circumstances matter, and the family's
 * own answers. The gap here is before the 529, since aid offices don't count it as income.
 */
export async function appealContext(householdId: string) {
  const db = await getDb();
  const [family, schools, awards, scholarships] = await Promise.all([
    getFamilyProfile(householdId),
    db.query.schools.findMany({ where: eq(schema.schools.householdId, householdId), orderBy: [asc(schema.schools.name)] }),
    db.query.awards.findMany({ where: eq(schema.awards.householdId, householdId) }),
    db.query.scholarships.findMany({ where: eq(schema.scholarships.householdId, householdId) }),
  ]);
  const sum = (schoolId: string, kinds: string[]) => awards.filter((a) => a.schoolId === schoolId && kinds.includes(a.kind)).reduce((t, a) => t + a.annualAmount, 0);
  const packet = await db.query.appealPackets.findFirst({ where: eq(schema.appealPackets.householdId, householdId) });
  return {
    story: packet?.answers ?? {}, // the family's own answers: health, work, income by year, caregiving
    family: {
      aidPreference: family.aidPreference ?? null,
      incomeBand: family.incomeBand ?? null,
      plannedPaymentPerYear: family.annualBudget ?? null,
      savings529: family.savings529 ?? null,
      kidsInCollege: family.kidsInCollege ?? null,
      parentsInHousehold: family.parentsInHousehold ?? null,
      otherDependents: family.otherDependents ?? null,
      otherCollegeSavings: family.otherCollegeSavings ?? null,
      parentScholarships: family.parentScholarships ?? null,
      parentColleges: family.parentColleges ?? null,
      notes: family.notes ?? null,
    },
    schools: schools.map((s) => {
      const cost = s.profile?.facts.costOfAttendance ?? null;
      const merit = sum(s.id, ["merit"]);
      const need = sum(s.id, ["need", "work_study"]);
      return {
        name: s.name,
        state: s.state,
        status: s.status,
        setting: s.profile?.facts.setting ?? null, // usually says private or public
        costOfAttendance: cost,
        averageNetPrice: s.profile?.facts.averageNetPrice ?? null,
        meritAidPerYear: merit,
        needAidPerYear: need,
        gapPerYear: gapOf(cost, merit, need),
        aidFormsRequired: s.profile?.financialAid.formsRequired ?? [],
        aidNotes: s.profile?.financialAid.notes ?? "",
        aidUrl: s.profile?.financialAid.aidUrl ?? null,
      };
    }),
    scholarships: scholarships
      .filter((s) => s.needBased || s.fit === "unlikely" || /need|financial|hardship|circumstance/i.test(`${s.eligibility} ${s.fitReason}`))
      .filter((s) => !["not_eligible", "skipped", "not_selected"].includes(s.status))
      .map((s) => ({
        name: s.name,
        provider: s.provider,
        needBased: s.needBased,
        status: s.status,
        fit: s.fit,
        fitReason: s.fitReason,
        amount: s.amountText,
        deadline: s.deadline,
        eligibility: s.eligibility,
        requirements: s.requirements,
        url: s.url,
      })),
  };
}

/**
 * Stores a new plan (validated), clears the request, and offers the facts it found for the family
 * to accept: earlier undecided ones are replaced, and ones they already accepted aren't repeated.
 */
export async function saveAppealPlan(householdId: string, plan: unknown, source: "session" | "ai"): Promise<{ ok: true; plan: AppealPlan } | { ok: false; error: string }> {
  const parsed = AppealPlanSchema.safeParse(plan);
  if (!parsed.success) return { ok: false, error: parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ") };
  const db = await getDb();
  const proposals = await offeredFacts(householdId, parsed.data.facts);
  await db.insert(schema.appealPlans).values({ id: crypto.randomUUID(), householdId, data: parsed.data, source });
  await db
    .insert(schema.appealPackets)
    .values({ householdId, requestedAt: null, proposals })
    .onConflictDoUpdate({ target: schema.appealPackets.householdId, set: { requestedAt: null, proposals } });
  return { ok: true, plan: parsed.data };
}

/**
 * The packet's fact proposals after a read: earlier undecided ones are replaced by the new ones,
 * and ones the family already accepted aren't offered again.
 */
export async function offeredFacts(householdId: string, facts: AppealPlan["facts"]): Promise<FactProposal[]> {
  const db = await getDb();
  const packet = await db.query.appealPackets.findFirst({ where: eq(schema.appealPackets.householdId, householdId) });
  const kept = (packet?.proposals ?? []).filter((p) => p.status !== "proposed");
  const same = (a: { field: string; year: string; value: string }, b: { field: string; year: string; value: string }) =>
    a.field === b.field && a.year === b.year && a.value.trim().toLowerCase() === b.value.trim().toLowerCase();
  const fresh: FactProposal[] = facts
    .filter((f) => f.value.trim() && !kept.some((k) => k.status === "accepted" && same(k, f)))
    .map((f) => ({ ...f, id: crypto.randomUUID(), status: "proposed" as const }));
  return [...kept, ...fresh];
}
