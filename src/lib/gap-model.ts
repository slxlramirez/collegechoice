import { z } from "zod";
import { LOAN_RULES } from "./loan-rules";
import { afterFee, payback, type Payback } from "./loans";

// The gap model behind Outlook's bars and its "play with the numbers" filters. Pure, so the
// sliders recompute in the browser on every move.
//
// Money closes a school's gap in this order: aid in hand and outside scholarships (locked facts),
// extra merit the aid outlook thinks is still possible (an assumption, as a share), the 529, cash
// the family pays, the student's federal loan, and Parent PLUS last. Loans are borrowed only as the
// gap needs them, within each year's limits, and count at what reaches the school after the fee.

/** Named slider settings each person can keep on Outlook. */
export const MAX_SAVED_MODELS = 3;

export type GapFacts = {
  id: string;
  name: string;
  image: "icon" | "logo" | null;
  cost: number; // per year
  aid: number; // merit + need-based in hand, per year
  outside: number; // outside scholarships won, per year
  meritPossible: number; // extra merit per year the aid outlook thinks is still possible
};

export const ModelInputsSchema = z.object({
  from529: z.number().min(0).max(1_000_000), // per year
  cash: z.number().min(0).max(1_000_000), // per year, from income and other savings
  studentLoan: z.number().min(0).max(LOAN_RULES.student.annual[3]), // per year, before the fee
  plus: z.number().min(0).max(LOAN_RULES.parentPlus.annualCap), // per year, before the fee
  meritShare: z.number().min(0).max(1), // how much of the possible extra merit comes through
});
export type ModelInputs = z.infer<typeof ModelInputsSchema>;

export type YearOne = {
  cost: number;
  aid: number; // aid in hand + outside scholarships
  merit: number; // extra merit counted
  meritLeft: number; // extra merit still possible, not counted
  from529: number;
  cash: number;
  studentLoan: number; // reaches the school, after the fee
  plus: number; // reaches the school, after the fee
  gap: number; // left to go get
};

const grossFor = (net: number, fee: number) => Math.ceil(net / (1 - fee));

/** One year at one school: what closes the gap, in order, and what's left to go get. */
function year(s: GapFacts, m: ModelInputs, y: number, plusLeft: number) {
  const { student: sr, parentPlus: pr } = LOAN_RULES;
  const merit = Math.round(s.meritPossible * m.meritShare);
  let left = Math.max(0, s.cost - s.aid - s.outside - merit);
  const from529 = Math.min(m.from529, left);
  left -= from529;
  const cash = Math.min(m.cash, left);
  left -= cash;
  const sBorrow = Math.min(m.studentLoan, sr.annual[y], grossFor(left, sr.fee));
  left = Math.max(0, left - afterFee(sBorrow, sr.fee));
  const pBorrow = Math.min(m.plus, pr.annualCap, plusLeft, grossFor(left, pr.fee));
  left = Math.max(0, left - afterFee(pBorrow, pr.fee));
  return { merit, from529, cash, sBorrow, pBorrow, left };
}

export function yearOne(s: GapFacts, m: ModelInputs): YearOne {
  const { student: sr, parentPlus: pr } = LOAN_RULES;
  const r = year(s, m, 0, pr.aggregateCap);
  return {
    cost: s.cost,
    aid: s.aid + s.outside,
    merit: r.merit,
    meritLeft: Math.max(0, s.meritPossible - r.merit),
    from529: r.from529,
    cash: r.cash,
    studentLoan: afterFee(r.sBorrow, sr.fee),
    plus: afterFee(r.pBorrow, pr.fee),
    gap: r.left,
  };
}

/** Four years of borrowing at one school (as needed each year) and what it costs to pay back. */
export function borrowingAt(s: GapFacts, m: ModelInputs): { student: Payback; plus: Payback; gapFourYears: number } {
  const { student: sr, parentPlus: pr } = LOAN_RULES;
  const sBy: number[] = [];
  const pBy: number[] = [];
  let plusLeft: number = pr.aggregateCap;
  let gapFourYears = 0;
  for (let y = 0; y < 4; y++) {
    const r = year(s, m, y, plusLeft);
    sBy.push(r.sBorrow);
    pBy.push(r.pBorrow);
    plusLeft -= r.pBorrow;
    gapFourYears += r.left;
  }
  return { student: payback(sBy, sr.rate, sr.fee), plus: payback(pBy, pr.rate, pr.fee), gapFourYears };
}
