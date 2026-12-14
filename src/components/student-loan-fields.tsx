"use client";

import { Input } from "@/components/ui";
import { BeforeYouBorrow, LoanCostLine, NotAdvice } from "@/components/loan-cost";
import { LOAN_RULES } from "@/lib/loan-rules";
import { afterFee, payback, studentLoanByYear, type StudentLoanMode } from "@/lib/loans";

const usd = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;
const pct = (r: number) => `${Math.round(r * 100000) / 1000}%`; // 6.52%, 1.057%

/**
 * The student's federal loan: off, the yearly federal max, or a set amount per year, with a live
 * preview of what reaches the school and what paying it back looks like. Controlled; the
 * walkthrough step and the profile card each hold the state.
 */
export function StudentLoanFields({
  mode,
  perYear,
  onMode,
  onPerYear,
  whose,
}: {
  mode: StudentLoanMode;
  perYear: string;
  onMode: (m: StudentLoanMode) => void;
  onPerYear: (v: string) => void;
  /** "your" for the student, "Sam's" for a parent */
  whose: string;
}) {
  const { student } = LOAN_RULES;
  const byYear = studentLoanByYear(mode, Number(perYear.replace(/[$,\s]/g, "")) || 0);
  const total = byYear.reduce((t, x) => t + x, 0);
  const pb = payback(byYear, student.rate, student.fee);
  const capped = mode === "custom" && (Number(perYear.replace(/[$,\s]/g, "")) || 0) > student.annual[0];

  const option = (value: StudentLoanMode, title: string, detail: string) => (
    <label className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 text-sm ${mode === value ? "border-brand bg-brand/5" : "border-line bg-surface"}`}>
      <input type="radio" name="studentLoan" value={value} checked={mode === value} onChange={() => onMode(value)} className="mt-0.5 h-4 w-4 accent-[var(--brand)]" />
      <span>
        <span className="font-medium">{title}</span>
        <span className="block text-muted">{detail}</span>
      </span>
    </label>
  );

  return (
    <div className="space-y-3">
      <div className="grid gap-2">
        {option("off", "No student loan", "The gap counts only aid, scholarships and family support.")}
        {option(
          "max",
          "Max it out",
          `The federal limit each year: ${student.annual.map(usd).join(" → ")}, ${usd(student.annual.reduce((t, x) => t + x, 0))} over four years.`,
        )}
        {option("custom", "A set amount per year", `Up to the yearly limit (${usd(student.annual[0])} the first year).`)}
      </div>
      {mode === "custom" && (
        <div className="sm:max-w-xs">
          <Input name="studentLoanPerYear" inputMode="numeric" value={perYear} onChange={(e) => onPerYear(e.target.value)} placeholder="3500" aria-label="Loan per year" />
          {capped && <p className="mt-1 text-xs text-accent">The first year is capped at {usd(student.annual[0])}; later years allow more.</p>}
        </div>
      )}
      {total > 0 && (
        <>
          <LoanCostLine pb={pb} />
          <p className="text-sm">
            First year: <strong className="tabular-nums text-good">{usd(afterFee(byYear[0], student.fee))}</strong> reaches the school after
            the {pct(student.fee)} fee. Payments of about <strong className="tabular-nums">{usd(pb.monthly)}/mo for {pb.years} years</strong>{" "}
            start six months after graduation, and interest builds from the day each loan is made.
          </p>
        </>
      )}
      <p className="text-xs text-muted">
        A federal Direct Loan in {whose} name: {pct(student.rate)} interest fixed for loans made in {LOAN_RULES.awardYear}, plus a{" "}
        {pct(student.fee)} fee taken out of each loan. No credit check, no cosigner. The rate is set each July for that year&apos;s loan.
      </p>
      <BeforeYouBorrow />
      <NotAdvice />
    </div>
  );
}
