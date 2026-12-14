import "server-only";
import crypto from "node:crypto";
import { and, asc, desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { AppealPlanSchema, type AppealPlan } from "./appeal-schema";
import { getFamilyProfile } from "./profile";
import { gapOf } from "./school-data";

// Special circumstances packet: storage, what a reader needs, and the plan it writes.
// Parents only (every caller checks); never logged to the change log or shown to students.

export const APPEAL_TYPES = ["application/pdf", "image/png", "image/jpeg", "image/webp", "text/plain"] as const;
export const MAX_APPEAL_FILES = 12;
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
        size: schema.appealFiles.size,
        createdAt: schema.appealFiles.createdAt,
      })
      .from(schema.appealFiles)
      .where(eq(schema.appealFiles.householdId, householdId))
      .orderBy(asc(schema.appealFiles.createdAt)),
    db.query.appealPlans.findFirst({ where: eq(schema.appealPlans.householdId, householdId), orderBy: [desc(schema.appealPlans.createdAt)] }),
  ]);
  return { notes: packet?.notes ?? "", requestedAt: packet?.requestedAt ?? null, files, plan: plan ?? null };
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
  return {
    family: {
      aidPreference: family.aidPreference ?? null,
      incomeBand: family.incomeBand ?? null,
      plannedPaymentPerYear: family.annualBudget ?? null,
      savings529: family.savings529 ?? null,
      kidsInCollege: family.kidsInCollege ?? null,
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

/** Stores a new plan (validated) and clears the request. */
export async function saveAppealPlan(householdId: string, plan: unknown, source: "session" | "ai"): Promise<{ ok: true; plan: AppealPlan } | { ok: false; error: string }> {
  const parsed = AppealPlanSchema.safeParse(plan);
  if (!parsed.success) return { ok: false, error: parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ") };
  const db = await getDb();
  await db.insert(schema.appealPlans).values({ id: crypto.randomUUID(), householdId, data: parsed.data, source });
  await db.update(schema.appealPackets).set({ requestedAt: null }).where(eq(schema.appealPackets.householdId, householdId));
  return { ok: true, plan: parsed.data };
}
