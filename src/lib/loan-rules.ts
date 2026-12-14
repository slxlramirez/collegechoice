// Federal loan rules for one award year. Update this file every year:
//   - rates are set each May (10-year Treasury auction) and apply to loans first disbursed
//     July 1 – June 30, so check in June;
//   - limits and repayment plans change only when Congress changes them.
// Pages show `awardYear`, and once `reviewBy` passes parents see that the rules may be stale
// (loanRulesStale). Everything else in the app reads its numbers from here.

export const LOAN_RULES = {
  awardYear: "2026-27",
  /** loans first disbursed from this date use these rates */
  from: "2026-07-01",
  /** the next award year's rates apply to loans disbursed from here; update before then */
  reviewBy: "2027-07-01",
  checkedOn: "2026-12-13",

  /** Federal Direct Loans for a dependent undergraduate, in the student's name. */
  student: {
    /** combined subsidized + unsubsidized limit by year in college (1st, 2nd, 3rd, 4th+) */
    annual: [5500, 6500, 7500, 7500],
    /** of which subsidized at most (need-based; the app plans as unsubsidized to stay safe) */
    subsidized: [3500, 4500, 5500, 5500],
    aggregate: 31000,
    rate: 0.0652,
    fee: 0.01057,
  },

  /** Parent PLUS: the parent's loan. New caps apply to loans first made on or after July 1, 2026. */
  parentPlus: {
    annualCap: 20000,
    aggregateCap: 65000,
    rate: 0.0907,
    fee: 0.04228,
  },

  /** months after leaving school before payments start */
  graceMonths: 6,

  /** Tiered Standard: fixed payments; the term depends on the balance entering repayment. */
  tieredStandard: [
    { under: 25000, years: 10 },
    { under: 50000, years: 15 },
    { under: 100000, years: 20 },
    { under: Infinity, years: 25 },
  ],

  /**
   * Repayment Assistance Plan (student loans only; not Parent PLUS): 1% of AGI for $10,001–$20,000,
   * one point more per $10,000, 10% above $100,000; ÷ 12; minus $50 a month per dependent;
   * at least $10 a month.
   */
  rap: { minimumMonthly: 10, perDependentMonthly: 50, maxPercent: 10 },

  sources: [
    { title: "2026-27 rates and fees", url: "https://studentaid.gov/understand-aid/types/loans/interest-rates" },
    { title: "Annual and aggregate limits (FSA Handbook, vol. 8 ch. 4)", url: "https://fsapartners.ed.gov/knowledge-center/fsa-handbook/2025-2026/vol8/ch4-annual-and-aggregate-loan-limits" },
    { title: "Parent PLUS caps from July 1, 2026", url: "https://sfs.harvard.edu/changes-federal-student-loans" },
    { title: "Tiered Standard plan", url: "https://www.mass.gov/info-details/the-new-tiered-standard-plan" },
    { title: "Repayment Assistance Plan", url: "https://edfinancial.studentaid.gov/RAP" },
  ],
} as const;

/** True once the award year these rules describe is over. */
export function loanRulesStale(today = new Date().toISOString().slice(0, 10)): boolean {
  return today >= LOAN_RULES.reviewBy;
}
