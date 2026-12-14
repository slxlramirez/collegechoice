import { LOAN_RULES } from "@/lib/loan-rules";
import { parentPlusByYear, payback } from "@/lib/loans";

const usd = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;
const pct = (r: number) => `${Math.round(r * 100000) / 1000}%`; // 6.52%, 1.057%

/** How Parent PLUS differs from the student's own loan, from this year's rules (lib/loan-rules.ts). */
export function ParentPlusExplainer({ studentFirst }: { studentFirst: string }) {
  const { student, parentPlus, awardYear } = LOAN_RULES;
  // a worked example from this year's rules: $33,000 over four years, repaid after graduation
  const ex = payback(parentPlusByYear(true, 8250), parentPlus.rate, parentPlus.fee);
  return (
    <details className="group rounded-xl border border-line bg-surface p-3 text-sm">
      <summary className="cursor-pointer list-none font-medium">
        Parent PLUS is a last resort: how it differs from {studentFirst}&apos;s own loan <span className="text-muted group-open:hidden">· read this first</span>
      </summary>
      <ul className="mt-2 list-disc space-y-1.5 pl-5 text-muted">
        <li>
          <strong className="text-ink">It costs far more than it looks.</strong> The {pct(parentPlus.fee)} fee comes out before the school
          sees a dollar, and interest builds while {studentFirst} is in school. Borrowing {usd(ex.borrowed)} over four years means about {usd(ex.received)}{" "}
          reaches the school and you repay about {usd(ex.totalPaid)} over {ex.years} years: ${(ex.totalPaid / ex.received).toFixed(2)} for every
          $1 the school gets. The line above shows your own numbers.
        </li>
        <li>
          <strong className="text-ink">It&apos;s your loan, not {studentFirst}&apos;s.</strong> You owe it, and it can&apos;t be moved to{" "}
          {studentFirst} later.
        </li>
        <li>
          <strong className="text-ink">{studentFirst} borrows first.</strong> Their loan is {pct(student.rate)} with a {pct(student.fee)} fee;
          Parent PLUS is {pct(parentPlus.rate)} with a {pct(parentPlus.fee)} fee ({awardYear} rates, fixed for each year&apos;s loan).
        </li>
        <li>
          <strong className="text-ink">New caps:</strong> {usd(parentPlus.annualCap)} a year and {usd(parentPlus.aggregateCap)} in total per
          student, for loans first made on or after July 1, 2026.
        </li>
        <li>
          <strong className="text-ink">Credit check.</strong> An adverse credit history can mean a denial; then {studentFirst} may borrow a
          little more in their own name.
        </li>
        <li>
          <strong className="text-ink">Repayment:</strong> the Tiered Standard plan only (fixed payments over 10–25 years, longer for bigger
          balances). New Parent PLUS loans can&apos;t use the income-based plan. You can put payments off while {studentFirst} is in school,
          but interest keeps building.
        </li>
        <li>
          <strong className="text-ink">Before borrowing:</strong> ask each school about a monthly payment plan, appeal the aid offer, and keep
          chasing scholarships. A cheaper school can beat a loan.
        </li>
      </ul>
    </details>
  );
}
