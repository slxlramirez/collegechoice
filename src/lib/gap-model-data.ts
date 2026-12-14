import "server-only";
import { asc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { User } from "@/db/schema";
import type { Recommendations } from "./recommendations-schema";
import { LOAN_RULES } from "./loan-rules";
import { ModelInputsSchema, type GapFacts, type ModelInputs } from "./gap-model";
import type { SchoolRow } from "./school-data";
import type { FamilySupport, StudentLoan } from "./school-data";

export type SavedModel = { id: string; name: string; data: ModelInputs };

export type GapModelData = {
  schools: GapFacts[];
  /** the profile's values: where the sliders start and what "Reset" goes back to */
  start: ModelInputs;
  limits: { balance529: number; from529Max: number; cashMax: number };
  saved: SavedModel[];
};

const roundUp = (n: number, step: number) => Math.ceil(n / step) * step;

/**
 * Outlook's gap model for this viewer: each school's locked facts and the profile values the
 * filters start from. For the student (or a parent previewing their view), family money is only
 * what they may see: one combined number when shared, otherwise nothing.
 */
export async function loadGapModel(
  me: User,
  rows: SchoolRow[],
  outlook: Recommendations | null,
  support: FamilySupport,
  loan: StudentLoan,
  outside: number,
): Promise<GapModelData> {
  // the outlook's estimates are aid-only; the spread between them is the extra merit it thinks is possible
  const possible = new Map(
    (outlook?.schools ?? []).map((s) => [s.school.toLowerCase(), Math.max(0, (s.estimatedGapHigh ?? 0) - (s.estimatedGapLow ?? s.estimatedGapHigh ?? 0))]),
  );
  const schools: GapFacts[] = rows
    .filter((r) => r.status !== "denied" && r.costOfAttendance != null)
    .map((r) => ({
      id: r.id,
      name: r.name,
      image: r.image,
      cost: r.costOfAttendance!,
      aid: r.merit + r.needAid,
      outside,
      meritPossible: possible.get(r.name.toLowerCase()) ?? 0,
    }));

  const studentLoan = loan.mode === "max" ? LOAN_RULES.student.annual[3] : loan.mode === "custom" ? (loan.perYear ?? 0) : 0;
  const start: ModelInputs = support.itemized
    ? { from529: support.from529, cash: support.planned, studentLoan, plus: support.plusByYear[0], meritShare: 0 }
    : // the student's view: family support (if shared) is one number, in the cash slot
      { from529: 0, cash: support.perYear, studentLoan, plus: 0, meritShare: 0 };

  const db = await getDb();
  const saved = support.itemized
    ? (await db.query.savedModels.findMany({ where: eq(schema.savedModels.userId, me.id), orderBy: [asc(schema.savedModels.updatedAt)] }))
        .map((m) => ({ id: m.id, name: m.name, parsed: ModelInputsSchema.safeParse(m.data) }))
        .filter((m) => m.parsed.success)
        .map((m) => ({ id: m.id, name: m.name, data: m.parsed.data! }))
    : [];

  return {
    schools,
    start,
    limits: {
      balance529: support.balance,
      // the 529 can't pay more than it holds: its balance spread over four years (or the yearly amount already set)
      from529Max: Math.max(Math.floor(support.balance / 4), support.from529),
      cashMax: roundUp(Math.max(support.planned * 2, support.planned + 20000, 20000), 1000),
    },
    saved,
  };
}
