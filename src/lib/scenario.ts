import { z } from "zod";
import { LOAN_RULES } from "./loan-rules";
import { afterFee, payback, rapMonthly, studentLoanByYear, parentPlusByYear, type Payback } from "./loans";

// The "What if" model: the same numbers as the rest of the app, played forward four years and
// ten years past graduation. Pure, so the page recomputes on every slider move and the server
// recomputes the same thing before asking AI (it never trusts numbers from the browser).
//
// Locked (facts): each school's cost, aid in hand and outside scholarships won.
// Plans and assumptions (sliders): the student's loan, family help, Parent PLUS, extra merit,
// the program, pay, raises and the loan rate. Assumptions are labeled as such everywhere.
//
// Honest by design: loans are borrowed only as needed (the student's first, it's cheaper), the
// same each year; aid is assumed to renew; pay is anchored to Scorecard's median at the year it
// was measured and grows at the raise rate; no "graduates earn more than non-graduates" claims,
// since there's no honest baseline to compare against: schools are compared with each other.

export type Program = { field: string; credential: string; medianEarnings: number; yearsAfter: number; source: string; url: string };

export type SchoolFacts = {
  id: string;
  name: string;
  image: "icon" | "logo" | null;
  cost: number; // per year
  aid: number; // merit + need-based in hand, per year
  outside: number; // outside scholarships won, per year (they go to any school)
  meritPossible: number; // extra merit per year the aid outlook thinks is possible (0 if none)
  programs: Program[];
};

export const AssumptionsSchema = z.object({
  studentLoanPerYear: z.number().min(0).max(LOAN_RULES.student.annual[3]), // capped by each year's limit
  familyPerYear: z.number().min(0).max(200_000), // cash: the 529 and what the family pays
  plusPerYear: z.number().min(0).max(LOAN_RULES.parentPlus.annualCap),
  meritShare: z.number().min(0).max(1), // how much of the outlook's possible extra merit comes through
  field: z.string().max(160).nullable(), // the program to compare pay for
  payAdjust: z.number().min(-0.5).max(0.5), // relative to the Scorecard median
  payGrowth: z.number().min(0).max(0.1), // yearly raises
  rate: z.number().min(0.02).max(0.12), // the student loan rate for every year's loan
});
export type Assumptions = z.infer<typeof AssumptionsSchema>;

export type Outcome = {
  id: string;
  name: string;
  image: "icon" | "logo" | null;
  perYear: { cost: number; aid: number; outside: number; moreMerit: number; family: number; studentLoan: number; plus: number; gapLeft: number };
  fourYear: { family: number; studentBorrowed: number; plusBorrowed: number; gapLeft: number };
  closed: boolean; // nothing left to find in any year
  student: Payback;
  plus: Payback;
  program: Program | null;
  pay1: number | null; // pay in the first year after graduating
  paymentShare: number | null; // student loan payment as a share of first-year pay
  rapMonthly: number | null; // income-based payment at first-year pay
  tenYearPay: number | null;
  tenYearAfterLoan: number | null; // ten years of pay minus the student loan payments in those years
  totalCost: number; // four years of family cash + every loan dollar repaid (Parent PLUS when counted) + anything still unfunded
  costInYearsOfPay: number | null;
};

const YEARS = 4;
const grossFor = (net: number, fee: number) => Math.ceil(net / (1 - fee));

export function outcomeFor(s: SchoolFacts, a: Assumptions): Outcome {
  const { student: sRules, parentPlus: pRules } = LOAN_RULES;
  const moreMerit = Math.round(s.meritPossible * a.meritShare);
  const need = Math.max(0, s.cost - s.aid - s.outside - moreMerit);
  const family = Math.min(a.familyPerYear, need);
  const studentPlan = studentLoanByYear("custom", a.studentLoanPerYear);
  const plusPlan = parentPlusByYear(a.plusPerYear > 0, a.plusPerYear);

  const studentBorrow: number[] = [];
  const plusBorrow: number[] = [];
  const gapLeft: number[] = [];
  for (let y = 0; y < YEARS; y++) {
    let left = need - family;
    const sb = Math.min(studentPlan[y], grossFor(left, sRules.fee));
    left = Math.max(0, left - afterFee(sb, sRules.fee));
    const pb = Math.min(plusPlan[y], grossFor(left, pRules.fee));
    left = Math.max(0, left - afterFee(pb, pRules.fee));
    studentBorrow.push(sb);
    plusBorrow.push(pb);
    gapLeft.push(left);
  }

  const student = payback(studentBorrow, a.rate, sRules.fee);
  const plus = payback(plusBorrow, pRules.rate, pRules.fee);
  const program = (a.field && s.programs.find((p) => p.field === a.field)) || null;

  let pay1: number | null = null;
  let tenYearPay: number | null = null;
  let tenYearAfterLoan: number | null = null;
  let paymentShare: number | null = null;
  let rap: number | null = null;
  if (program) {
    const median = program.medianEarnings * (1 + a.payAdjust);
    // the median is measured `yearsAfter` years out; earlier and later years move by the raise rate
    const payIn = (k: number) => median * Math.pow(1 + a.payGrowth, k - program.yearsAfter);
    pay1 = Math.round(payIn(1));
    tenYearPay = Math.round(Array.from({ length: 10 }, (_, k) => payIn(k + 1)).reduce((t, x) => t + x, 0));
    // payments start six months after graduating: about 9.5 of the first ten years
    const paidInTen = student.monthly * 12 * Math.min(student.years, 10 - LOAN_RULES.graceMonths / 12);
    tenYearAfterLoan = Math.round(tenYearPay - paidInTen);
    paymentShare = student.monthly ? student.monthly / (pay1 / 12) : 0;
    rap = student.monthly ? rapMonthly(pay1) : 0;
  }

  const familyFour = family * YEARS;
  // money still to find is still money someone pays: leaving it out would make the least-funded school look cheapest
  const gapFour = gapLeft.reduce((t, x) => t + x, 0);
  const totalCost = familyFour + student.totalPaid + plus.totalPaid + gapFour;
  return {
    id: s.id,
    name: s.name,
    image: s.image,
    perYear: {
      cost: s.cost,
      aid: s.aid,
      outside: s.outside,
      moreMerit,
      family,
      studentLoan: afterFee(studentBorrow[0], sRules.fee),
      plus: afterFee(plusBorrow[0], pRules.fee),
      gapLeft: gapLeft[0],
    },
    fourYear: {
      family: familyFour,
      studentBorrowed: student.borrowed,
      plusBorrowed: plus.borrowed,
      gapLeft: gapFour,
    },
    closed: gapLeft.every((g) => g <= 0),
    student,
    plus,
    program,
    pay1,
    paymentShare,
    rapMonthly: rap,
    tenYearPay,
    tenYearAfterLoan,
    totalCost,
    costInYearsOfPay: pay1 ? totalCost / pay1 : null,
  };
}
