import { LOAN_RULES } from "./loan-rules";

// Loan math. Pure, so the profile forms can preview it in the browser.
//
// Assumptions (said on the Payback page too): four years, the same plan each year; each year's
// loan is disbursed at the start of that year; interest is simple and builds from disbursement
// to the end of the six-month grace period, then is added to the balance; repayment is the
// Tiered Standard plan. The gap counts what actually arrives, after the origination fee.

export type StudentLoanMode = "off" | "max" | "custom";

const YEARS = 4;

/** What the student borrows each year (before the fee), within the federal limits. */
export function studentLoanByYear(mode: StudentLoanMode | undefined, perYear?: number): number[] {
  const { annual, aggregate } = LOAN_RULES.student;
  let left: number = aggregate;
  return Array.from({ length: YEARS }, (_, y) => {
    const want = mode === "max" ? annual[y] : mode === "custom" ? Math.max(0, Math.round(perYear ?? 0)) : 0;
    const amount = Math.min(want, annual[y], left);
    left -= amount;
    return amount;
  });
}

/** What the parents borrow in Parent PLUS each year (before the fee), within the caps. */
export function parentPlusByYear(on: boolean | undefined, perYear?: number): number[] {
  const { annualCap, aggregateCap } = LOAN_RULES.parentPlus;
  let left: number = aggregateCap;
  return Array.from({ length: YEARS }, () => {
    const amount = on ? Math.min(Math.max(0, Math.round(perYear ?? 0)), annualCap, left) : 0;
    left -= amount;
    return amount;
  });
}

/** What reaches the school from a loan of `amount` after the origination fee. */
export function afterFee(amount: number, fee: number): number {
  return Math.round(amount * (1 - fee));
}

/** Years on the Tiered Standard plan for a balance entering repayment. */
export function tieredYears(balance: number): number {
  return LOAN_RULES.tieredStandard.find((t) => balance < t.under)!.years;
}

/** Fixed monthly payment that pays off `balance` at `rate` over `years`. */
export function monthlyPayment(balance: number, rate: number, years: number): number {
  if (balance <= 0) return 0;
  const r = rate / 12;
  const n = years * 12;
  return (balance * r) / (1 - Math.pow(1 + r, -n));
}

export type Payback = {
  borrowed: number; // principal over four years
  received: number; // what reached the school after fees
  interestInSchool: number; // built up before payments start, added to the balance
  balance: number; // entering repayment
  years: number; // Tiered Standard term
  monthly: number;
  totalPaid: number;
};

/** Payback for four years of borrowing at one rate and fee. */
export function payback(byYear: number[], rate: number, fee: number): Payback {
  const borrowed = byYear.reduce((t, x) => t + x, 0);
  const received = byYear.reduce((t, x) => t + afterFee(x, fee), 0);
  // year y is disbursed at the start of that year; payments start after four years + grace
  const interestInSchool = Math.round(byYear.reduce((t, x, y) => t + x * rate * (((YEARS - y) * 12 + LOAN_RULES.graceMonths) / 12), 0));
  const balance = borrowed + interestInSchool;
  const years = tieredYears(balance);
  const monthly = monthlyPayment(balance, rate, years);
  return { borrowed, received, interestInSchool, balance, years, monthly: Math.round(monthly), totalPaid: Math.round(monthly * years * 12) };
}

/** Repayment Assistance Plan monthly payment for an adjusted gross income (student loans only). */
export function rapMonthly(agi: number, dependents = 0): number {
  const { minimumMonthly, perDependentMonthly, maxPercent } = LOAN_RULES.rap;
  if (agi <= 10000) return minimumMonthly;
  const percent = Math.min(maxPercent, Math.ceil(agi / 10000) - 1);
  return Math.max(minimumMonthly, Math.round((agi * percent) / 100 / 12 - dependents * perDependentMonthly));
}
