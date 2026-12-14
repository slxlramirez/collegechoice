import "server-only";
import { and, asc, eq, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { SchoolStatus } from "@/db/schema";
import { todayIso } from "./format";
import { getFamilyProfile, getStudentProfile, householdStudent } from "./profile";
import { isLegacySchool } from "./legacy";
import { perYear529, type FamilyProfileData, type StudentProfileData } from "./profile-schema";
import { LOAN_RULES } from "./loan-rules";
import { afterFee, parentPlusByYear, studentLoanByYear, type StudentLoanMode } from "./loans";
import { outsideAidPerYear } from "./scholarships";

export type SchoolRow = {
  id: string;
  name: string;
  program: string;
  city: string;
  state: string;
  website: string;
  status: SchoolStatus;
  image: "icon" | "logo" | null;
  latitude: number | null;
  longitude: number | null;
  merit: number; // known merit aid, $/yr
  needAid: number; // known need-based grants + work-study, $/yr
  costOfAttendance: number | null;
  support: number; // family support per year (529 + planned payment + Parent PLUS), when this viewer may see it (else 0)
  studentLoan: number; // the student's planned federal loan, first year, after the fee (everyone sees it)
  afterAid: number | null; // the gap before family support and loans: cost minus aid and outside scholarships
  legacy: boolean; // a parent graduated from here (family profile); everyone sees it
  gap: number | null; // what's left per year after aid, outside scholarships, family support and the student's loan: the number to close
  nextDeadline: { date: string; title: string } | null;
  researchStatus: string | null;
};

/**
 * The gap: published cost of attendance per year minus known merit aid and financial aid
 * (need-based grants + work-study), minus outside scholarships already won (they go with him to
 * any school), minus family support (the 529, what the parents plan to pay, Parent PLUS; see
 * familySupportFor) and the student's planned federal loan (see studentLoanFor). Pass everything
 * after aid in `outside`. Loans count at what reaches the school after the fee; loans listed in
 * award letters don't count separately, since they're the same federal loan.
 * Null when the cost isn't known yet.
 */
export function gapOf(cost: number | null, merit: number, needAid: number, outside = 0): number | null {
  return cost == null ? null : Math.max(0, cost - merit - needAid - outside);
}

/**
 * Family support: what the parents put toward each year: the 529's yearly amount, what they plan
 * to pay from income and other savings (annualBudget), and Parent PLUS if they borrow it. It
 * closes the gap like aid does. Figures are the first year; Parent PLUS after its fee.
 *
 * Parents always see it, itemized. The student sees it only when a parent ticks "share family
 * support", and then only as one combined yearly number (the parts stay 0/blank). Families who
 * shared the 529 before shareSupport existed keep sharing just the 529 until they save the switch;
 * the rest needs its own yes.
 */
export type FamilySupport = {
  perYear: number; // what comes off every gap for this viewer (0 when not theirs to see)
  overFour: number; // the same over four years (Parent PLUS hits its cap in year four)
  from529: number; // parents only
  planned: number; // parents only: what they plan to pay per year from income and other savings
  plus: number; // parents only: Parent PLUS in year one, after the fee
  plusByYear: number[]; // parents only: Parent PLUS borrowed each year, before the fee
  planName: string; // parents only
  balance: number; // parents only: the 529 balance
  shared: boolean; // a parent shares family support with the student
  itemized: boolean; // this viewer may see the parts (parents)
};

export async function familySupportFor(householdId: string, viewer: { role: string }): Promise<FamilySupport> {
  return supportFrom(await getFamilyProfile(householdId), viewer);
}

function supportFrom(f: FamilyProfileData, viewer: { role: string }): FamilySupport {
  const from529 = perYear529(f);
  const planned = Math.round(f.annualBudget ?? 0);
  const plusByYear = parentPlusByYear(f.parentPlus, f.parentPlusPerYear);
  const plusNet = plusByYear.map((x) => afterFee(x, LOAN_RULES.parentPlus.fee));
  const plus = plusNet[0];
  const plusOverFour = plusNet.reduce((t, x) => t + x, 0);
  const shared = f.shareSupport === true;
  if (viewer.role === "parent") {
    return {
      perYear: from529 + planned + plus,
      overFour: (from529 + planned) * 4 + plusOverFour,
      from529,
      planned,
      plus,
      plusByYear,
      planName: f.plan529Name ?? "",
      balance: f.savings529 ?? 0,
      shared,
      itemized: true,
    };
  }
  const visible529 = (f.shareSupport ?? f.share529) === true ? from529 : 0;
  return {
    perYear: visible529 + (shared ? planned + plus : 0),
    overFour: visible529 * 4 + (shared ? planned * 4 + plusOverFour : 0),
    from529: 0,
    planned: 0,
    plus: 0,
    plusByYear: [0, 0, 0, 0],
    planName: "",
    balance: 0,
    shared,
    itemized: false,
  };
}

/**
 * The student's federal loan as planned on their profile. Everyone in the family sees it: it's the
 * student's own loan. `year1` and `overFour` are what reaches the school, after the fee.
 */
export type StudentLoan = { mode: StudentLoanMode; perYear: number | null; byYear: number[]; year1: number; overFour: number };

export async function studentLoanFor(householdId: string): Promise<StudentLoan> {
  const student = await householdStudent(householdId);
  const row = student ? await getStudentProfile(student.id) : undefined;
  return studentLoanFrom(row?.data);
}

function studentLoanFrom(p: StudentProfileData | undefined): StudentLoan {
  const mode = p?.studentLoan ?? "off";
  const byYear = studentLoanByYear(mode, p?.studentLoanPerYear);
  const net = byYear.map((x) => afterFee(x, LOAN_RULES.student.fee));
  return { mode, perYear: p?.studentLoanPerYear ?? null, byYear, year1: net[0], overFour: net.reduce((t, x) => t + x, 0) };
}

/** Everything the schools table and map need, in one pass. Family support counts only if this viewer may see it; the student's loan always counts. */
export async function loadSchoolRows(householdId: string, viewer: { role: string }): Promise<SchoolRow[]> {
  const db = await getDb();
  const [outside, family, loan] = await Promise.all([outsideAidPerYear(householdId), getFamilyProfile(householdId), studentLoanFor(householdId)]);
  const support = supportFrom(family, viewer).perYear;
  const studentLoan = loan.year1;
  const [schools, images, aid, deadlines] = await Promise.all([
    db.query.schools.findMany({ where: eq(schema.schools.householdId, householdId), orderBy: [asc(schema.schools.name)] }),
    db
      .select({ schoolId: schema.schoolImages.schoolId, kind: schema.schoolImages.kind })
      .from(schema.schoolImages)
      .innerJoin(schema.schools, eq(schema.schools.id, schema.schoolImages.schoolId))
      .where(eq(schema.schools.householdId, householdId)),
    db
      .select({
        schoolId: schema.awards.schoolId,
        merit: sql<number>`coalesce(sum(${schema.awards.annualAmount}) filter (where ${schema.awards.kind} = 'merit'), 0)::int`,
        need: sql<number>`coalesce(sum(${schema.awards.annualAmount}) filter (where ${schema.awards.kind} in ('need', 'work_study')), 0)::int`,
      })
      .from(schema.awards)
      .where(eq(schema.awards.householdId, householdId))
      .groupBy(schema.awards.schoolId),
    db
      .select({
        schoolId: schema.tasks.schoolId,
        date: sql<string>`min(${schema.tasks.dueDate})::text`,
      })
      .from(schema.tasks)
      .where(
        and(
          eq(schema.tasks.householdId, householdId),
          eq(schema.tasks.done, false),
          sql`${schema.tasks.dueDate} >= ${todayIso()}::date`,
        ),
      )
      .groupBy(schema.tasks.schoolId),
  ]);

  // titles for each school's next deadline
  const nextTitles = new Map<string, string>();
  const withDates = deadlines.filter((d) => d.schoolId && d.date);
  if (withDates.length) {
    const rows = await db.query.tasks.findMany({
      where: and(eq(schema.tasks.householdId, householdId), eq(schema.tasks.done, false)),
    });
    for (const d of withDates) {
      const t = rows.find((r) => r.schoolId === d.schoolId && r.dueDate === d.date);
      if (t) nextTitles.set(d.schoolId!, t.title);
    }
  }

  return schools.map((s) => {
    const kinds = images.filter((i) => i.schoolId === s.id).map((i) => i.kind);
    const a = aid.find((x) => x.schoolId === s.id);
    const d = deadlines.find((x) => x.schoolId === s.id && x.date);
    return {
      id: s.id,
      name: s.name,
      program: s.program,
      city: s.city,
      state: s.state,
      website: s.website,
      status: s.status,
      image: kinds.includes("icon") ? "icon" : kinds.includes("logo") ? "logo" : null,
      latitude: s.latitude,
      longitude: s.longitude,
      merit: a?.merit ?? 0,
      needAid: a?.need ?? 0,
      costOfAttendance: s.profile?.facts.costOfAttendance ?? null,
      support,
      studentLoan,
      afterAid: gapOf(s.profile?.facts.costOfAttendance ?? null, a?.merit ?? 0, a?.need ?? 0, outside),
      legacy: isLegacySchool(s.name, family.parentColleges),
      gap: gapOf(s.profile?.facts.costOfAttendance ?? null, a?.merit ?? 0, a?.need ?? 0, outside + support + studentLoan),
      nextDeadline: d ? { date: d.date, title: nextTitles.get(s.id) ?? "" } : null,
      researchStatus: s.researchStatus,
    };
  });
}

export type SchoolBadge = { id: string; name: string; image: "icon" | "logo" | null };

/** id → name and which image to show, for labeling to-dos and scholarships with their school. */
export async function loadSchoolBadges(householdId: string): Promise<Map<string, SchoolBadge>> {
  const db = await getDb();
  const [schools, images] = await Promise.all([
    db.query.schools.findMany({ where: eq(schema.schools.householdId, householdId), orderBy: [asc(schema.schools.name)] }),
    db.select({ schoolId: schema.schoolImages.schoolId, kind: schema.schoolImages.kind }).from(schema.schoolImages),
  ]);
  return new Map(
    schools.map((s) => {
      const kinds = images.filter((i) => i.schoolId === s.id).map((i) => i.kind);
      return [s.id, { id: s.id, name: s.name, image: kinds.includes("icon") ? "icon" : kinds.includes("logo") ? "logo" : null }];
    }),
  );
}
