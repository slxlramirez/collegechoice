import "server-only";
import { and, asc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { usesCssProfile } from "./aid-catalog";

// Where each school's financial aid stands, for /aid: forms in, need-based offer, and the
// special-circumstances request. Parents only (every caller checks); not in the change log.

export const APPEAL_STATUSES = ["not_started", "sent", "decided"] as const;
export type AppealStatus = (typeof APPEAL_STATUSES)[number];

const isDate = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));
/** "" clears the date; anything that isn't a date leaves it alone. */
const dateField = (v: unknown): string | null | undefined => (v === "" ? null : isDate(v) ? v : undefined);

export type AidRow = {
  id: string;
  name: string;
  status: string;
  forms: string[];
  css: boolean;
  priorityDeadline: string | null;
  aidUrl: string | null;
  netPriceCalculatorUrl: string | null;
  fafsaFiledOn: string | null;
  cssFiledOn: string | null;
  needOfferOn: string | null;
  needAid: number; // need-based aid already recorded from an award letter, $/yr
  appealStatus: AppealStatus;
  appealSentOn: string | null;
  next: string; // the one thing to do next at this school
};

/** One row per school still in play, with its next step. */
export async function loadAidRows(householdId: string): Promise<AidRow[]> {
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
      const aid = s.profile?.financialAid;
      const forms = aid?.formsRequired ?? [];
      const css = usesCssProfile(forms);
      const needAid = awards.filter((a) => a.schoolId === s.id && (a.kind === "need" || a.kind === "work_study")).reduce((t, a) => t + a.annualAmount, 0);
      const appealStatus = (st?.appealStatus ?? "not_started") as AppealStatus;
      const offer = Boolean(st?.needOfferOn) || needAid > 0;
      const next =
        appealStatus === "decided"
          ? "Decided"
          : appealStatus === "sent"
            ? "Follow up 10 business days after sending"
            : offer
              ? "Send the special circumstances request"
              : !st?.fafsaFiledOn
                ? "File the FAFSA and list this school"
                : css && !st?.cssFiledOn
                  ? "File the CSS Profile"
                  : "Wait for the need-based offer; ask the office when it reviews special circumstances";
      return {
        id: s.id,
        name: s.name,
        status: s.status,
        forms,
        css,
        priorityDeadline: aid?.priorityDeadline ?? null,
        aidUrl: aid?.aidUrl ?? null,
        netPriceCalculatorUrl: aid?.netPriceCalculatorUrl ?? null,
        fafsaFiledOn: st?.fafsaFiledOn ?? null,
        cssFiledOn: st?.cssFiledOn ?? null,
        needOfferOn: st?.needOfferOn ?? null,
        needAid,
        appealStatus,
        appealSentOn: st?.appealSentOn ?? null,
        next,
      };
    });
}

/** Saves the fields that were sent for one of the household's schools (a blank date clears it). */
export async function saveAidStatus(
  householdId: string,
  userId: string,
  schoolId: string,
  input: { fafsaFiledOn?: unknown; cssFiledOn?: unknown; needOfferOn?: unknown; appealStatus?: unknown; appealSentOn?: unknown; studentId?: unknown; officeAnswers?: Record<string, string> },
): Promise<boolean> {
  const db = await getDb();
  const school = await db.query.schools.findFirst({ where: and(eq(schema.schools.id, schoolId), eq(schema.schools.householdId, householdId)) });
  if (!school) return false;
  const existing = await db.query.aidStatus.findFirst({ where: eq(schema.aidStatus.schoolId, schoolId) });
  const set: Partial<typeof schema.aidStatus.$inferInsert> = { updatedById: userId, updatedAt: new Date() };
  for (const k of ["fafsaFiledOn", "cssFiledOn", "needOfferOn", "appealSentOn"] as const) {
    const v = dateField(input[k]);
    if (v !== undefined) set[k] = v;
  }
  if ((APPEAL_STATUSES as readonly unknown[]).includes(input.appealStatus)) set.appealStatus = input.appealStatus as AppealStatus;
  if (typeof input.studentId === "string") set.studentId = input.studentId.trim().slice(0, 40);
  if (input.officeAnswers) {
    const merged = { ...(existing?.officeAnswers ?? {}) };
    for (const [k, v] of Object.entries(input.officeAnswers)) {
      const text = v.trim().slice(0, 1000);
      if (text) merged[k.slice(0, 60)] = text;
      else delete merged[k];
    }
    set.officeAnswers = merged;
  }
  await db
    .insert(schema.aidStatus)
    .values({ schoolId, householdId, ...set })
    .onConflictDoUpdate({ target: schema.aidStatus.schoolId, set });
  return true;
}
