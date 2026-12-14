import "server-only";
import { desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { User } from "@/db/schema";
import { LOAN_RULES } from "./loan-rules";
import { getStudentProfile, householdStudent } from "./profile";
import { familySupportFor, loadSchoolRows, studentLoanFor } from "./school-data";
import { outsideAidPerYear } from "./scholarships";
import type { Assumptions, SchoolFacts } from "./scenario";

export type WhatIfViewer = {
  isParent: boolean;
  studentFirst: string;
  shared: boolean; // a parent shares family support with the student
  /** where the family slider's starting value came from, for its label */
  familySource: "profile" | "shared" | "guess";
  major: string;
};

export type WhatIfData = { schools: SchoolFacts[]; start: Assumptions; fields: string[]; viewer: WhatIfViewer };

/**
 * The locked facts and starting assumptions for this viewer, built from the same data and the same
 * visibility rules as every other page: the student sees family support only when it's shared
 * (as one number), never Parent PLUS on its own.
 */
export async function loadWhatIf(me: User): Promise<WhatIfData> {
  const db = await getDb();
  const isParent = me.role === "parent";
  const student = isParent ? await householdStudent(me.householdId) : me;
  const [rows, support, loan, outside, earnings, outlook, profile] = await Promise.all([
    loadSchoolRows(me.householdId, me),
    familySupportFor(me.householdId, me),
    studentLoanFor(me.householdId),
    outsideAidPerYear(me.householdId),
    db.query.programEarnings.findMany({ where: eq(schema.programEarnings.householdId, me.householdId) }),
    db.query.recommendations.findFirst({ where: eq(schema.recommendations.householdId, me.householdId), orderBy: [desc(schema.recommendations.createdAt)] }),
    student ? getStudentProfile(student.id) : undefined,
  ]);

  // the outlook's estimates are aid-only; the spread between them is the extra merit it thinks is possible
  const possible = new Map(
    (outlook?.data.schools ?? []).map((s) => [s.school.toLowerCase(), Math.max(0, (s.estimatedGapHigh ?? 0) - (s.estimatedGapLow ?? s.estimatedGapHigh ?? 0))]),
  );
  const schools: SchoolFacts[] = rows
    .filter((r) => r.status !== "denied" && r.costOfAttendance != null)
    .map((r) => ({
      id: r.id,
      name: r.name,
      image: r.image,
      cost: r.costOfAttendance!,
      aid: r.merit + r.needAid,
      outside,
      meritPossible: possible.get(r.name.toLowerCase()) ?? 0,
      programs: earnings
        .filter((e) => e.schoolId === r.id)
        .map((e) => ({ field: e.field, credential: e.credential, medianEarnings: e.medianEarnings, yearsAfter: e.yearsAfter, source: e.source, url: e.url })),
    }));

  const fields = [...new Set(schools.flatMap((s) => s.programs.map((p) => p.field)))].sort();
  // the most common program across the schools is the best default to compare on
  const field = fields.sort((a, b) => schools.filter((s) => s.programs.some((p) => p.field === b)).length - schools.filter((s) => s.programs.some((p) => p.field === a)).length)[0] ?? null;

  const familySource: WhatIfViewer["familySource"] = isParent ? "profile" : support.shared ? "shared" : "guess";
  const start: Assumptions = {
    studentLoanPerYear: loan.mode === "max" ? LOAN_RULES.student.annual[3] : loan.mode === "custom" ? (loan.perYear ?? 0) : 0,
    // parents: the 529 and what they plan to pay (Parent PLUS has its own slider); a shared student
    // gets the one combined number, Parent PLUS inside it; otherwise it starts at 0 as a guess
    familyPerYear: isParent ? support.from529 + support.planned : support.perYear,
    plusPerYear: isParent ? support.plusByYear[0] : 0,
    meritShare: 0,
    field,
    payAdjust: 0,
    payGrowth: 0.03,
    rate: LOAN_RULES.student.rate,
  };
  return {
    schools,
    start,
    fields,
    viewer: {
      isParent,
      studentFirst: profile?.data.preferredName || student?.name.split(" ")[0] || "the student",
      shared: support.shared,
      familySource,
      major: profile?.data.majors ?? "",
    },
  };
}
