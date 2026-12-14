import type { Payback } from "@/lib/loans";

const usd = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;

/** Dollars repaid for every dollar that actually reaches the school (after the fee). */
export function perDollar(pb: Payback): number {
  return pb.received ? pb.totalPaid / pb.received : 0;
}

/**
 * The one line that has to sit next to any loan amount: what's borrowed, what reaches the school
 * after the fee, and what gets repaid, as dollars repaid per dollar received.
 */
export function LoanCostLine({ pb, plus = false, who }: { pb: Payback; plus?: boolean; who?: string }) {
  if (!pb.borrowed) return null;
  return (
    <p className={`rounded-lg px-3 py-2 text-sm ${plus ? "bg-danger/10 text-danger" : "bg-warn-soft text-ink"}`}>
      {who ? `${who}: borrow` : "Borrow"} <strong className="tabular-nums">{usd(pb.borrowed)}</strong> over four years →{" "}
      <strong className="tabular-nums">{usd(pb.received)}</strong> reaches the school → repay about{" "}
      <strong className="tabular-nums">{usd(pb.totalPaid)}</strong> over {pb.years} years.{" "}
      <strong>That&apos;s ${perDollar(pb).toFixed(2)} for every $1 the school gets.</strong>
    </p>
  );
}

/** What to try before borrowing; borrowing is the last resort. */
export function BeforeYouBorrow() {
  return (
    <details className="group rounded-xl border border-line bg-surface p-3 text-sm">
      <summary className="cursor-pointer list-none font-medium">
        Before you borrow <span className="text-muted group-open:hidden">· borrowing is the last resort</span>
      </summary>
      <ol className="mt-2 list-decimal space-y-1 pl-5 text-muted">
        <li>Appeal the aid offer, especially with a competing offer or a change in the family&apos;s finances.</li>
        <li>Keep applying for scholarships; outside awards go with you to any school.</li>
        <li>Ask each school about a monthly payment plan, which spreads the bill without interest.</li>
        <li>Compare the schools whose gap closes without loans.</li>
        <li>If you still need to borrow: the student&apos;s federal loan first, Parent PLUS last, and only the amount the gap needs.</li>
      </ol>
    </details>
  );
}

/** We're not giving financial advice, and we say so wherever numbers could read like it. */
export function NotAdvice({ className = "" }: { className?: string }) {
  return (
    <p className={`text-xs text-muted ${className}`}>
      <strong className="text-ink">Educational estimates, not advice.</strong> These figures come from public rules and the information in
      this app. They aren&apos;t financial, legal or tax advice. Talk to the school&apos;s financial aid office or a licensed advisor before
      borrowing or deciding.
    </p>
  );
}
