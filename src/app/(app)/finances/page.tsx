import Link from "next/link";
import { requireParent } from "@/lib/auth";
import { money } from "@/lib/format";
import { householdStudent } from "@/lib/profile";
import { familySupportFor, loadSchoolRows, studentLoanFor } from "@/lib/school-data";
import { LOAN_RULES, loanRulesStale } from "@/lib/loan-rules";
import { outsideAidPerYear } from "@/lib/scholarships";
import { Card } from "@/components/ui";
import { PageHeader } from "@/components/brand";
import { NotAdvice } from "@/components/loan-cost";

export const metadata = { title: "Finances · Keep Your Kidneys" };

export default async function FinancesPage() {
  const me = await requireParent();
  const [rows, support, outside, student, studentLoan] = await Promise.all([
    loadSchoolRows(me.householdId, me),
    familySupportFor(me.householdId, me),
    outsideAidPerYear(me.householdId),
    householdStudent(me.householdId),
    studentLoanFor(me.householdId),
  ]);
  const cash = support.from529 + support.planned; // family support that isn't borrowed
  const loans = support.plus + studentLoan.year1;
  const live = rows.filter((r) => r.status !== "denied" && r.gap != null).sort((a, b) => (a.gap ?? 0) - (b.gap ?? 0));
  const studentFirst = student?.name.split(" ")[0] || "the student";

  const tiles: { label: string; value: string; sub: string; tone?: string }[] = [
    {
      label: "529 covers",
      value: support.from529 ? `${money(support.from529)}/yr` : "—",
      sub: support.from529
        ? `${support.planName || "529"}${support.balance ? ` · ${money(support.balance)} balance` : ""}`
        : "Add it in your parent profile",
      tone: support.from529 ? "text-good" : "",
    },
    {
      label: "You plan to pay",
      value: support.planned ? `${money(support.planned)}/yr` : "—",
      sub: support.planned ? "From income and other savings; closes the gap too" : "Add a yearly amount in your parent profile",
      tone: support.planned ? "text-good" : "",
    },
    {
      label: "Loans, first year",
      value: loans ? `${money(loans)}/yr` : "—",
      sub: loans
        ? [support.plus && `Parent PLUS ${money(support.plus)}`, studentLoan.year1 && `${studentFirst}'s ${money(studentLoan.year1)}`].filter(Boolean).join(" · ") + ", after fees"
        : `Set ${studentFirst}'s loan on their profile, Parent PLUS on yours`,
      tone: loans ? "text-good" : "",
    },
    {
      label: "Outside scholarships",
      value: outside ? `${money(outside)}/yr` : "—",
      sub: outside ? "Won so far; counts at every school" : "None won yet",
      tone: outside ? "text-good" : "",
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Parents only"
        title="Family finances"
        lede={`What each school costs after aid and outside scholarships, what the family covers (the 529 and what you plan to pay), what loans cover, and what's still to find. ${studentFirst} can't open this page${support.shared ? ", and sees family support only as one combined number" : " or see family support anywhere"}; they always see their own loan.`}
        aside={
          <Link href="/profile" className="rounded-lg border border-line bg-surface px-4 py-2.5 text-sm font-semibold hover:bg-paper">
            Edit in your parent profile →
          </Link>
        }
      />

      {loanRulesStale() && (
        <Card className="border-warn/40 text-sm">
          Loan limits and rates here are for {LOAN_RULES.awardYear}. A new award year started July 1; update <code>src/lib/loan-rules.ts</code>.
        </Card>
      )}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {tiles.map((t) => (
          <Card key={t.label} className="!p-5">
            <p className="text-xs font-medium uppercase tracking-wide text-muted">{t.label}</p>
            <p className={`mt-1 font-display text-3xl font-bold tabular-nums ${t.tone ?? ""}`}>{t.value}</p>
            <p className="mt-1 truncate text-sm text-muted">{t.sub}</p>
          </Card>
        ))}
      </div>

      <Link
        href="/finances/appeal"
        className="flex flex-col gap-1 rounded-2xl border border-line bg-surface p-5 transition hover:border-brand/40 sm:flex-row sm:items-center sm:justify-between"
      >
        <span>
          <span className="block font-semibold">Special circumstances</span>
          <span className="block text-sm text-muted">
            An illness, disability or caregiving that limits income? Drop off your packet; see which schools and need-based scholarships may
            reconsider.
          </span>
        </span>
        <span className="shrink-0 text-sm font-semibold text-brand">Open →</span>
      </Link>

      {live.length > 0 && (
        <Card padded={false} className="overflow-x-auto">
          <table className="w-full min-w-[520px] text-left text-sm">
            <thead className="border-b border-line text-muted">
              <tr>
                <th className="px-4 py-2.5 font-medium">School</th>
                <th className="px-4 py-2.5 text-right font-medium">After aid / yr</th>
                <th className="px-4 py-2.5 text-right font-medium">Family covers / yr</th>
                <th className="px-4 py-2.5 text-right font-medium">Loans / yr</th>
                <th className="px-4 py-2.5 text-right font-medium">Still to find / yr</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {live.map((r) => {
                const covers = Math.min(cash, r.afterAid ?? 0);
                const borrowed = Math.min(loans, Math.max(0, (r.afterAid ?? 0) - covers));
                return (
                  <tr key={r.id}>
                    <td className="px-4 py-2 font-medium">
                      <Link href={`/schools/${r.id}`} className="hover:text-brand">
                        {r.name}
                      </Link>
                    </td>
                    <td className="px-4 py-2 text-right tabular-nums">{money(r.afterAid)}</td>
                    <td className="px-4 py-2 text-right tabular-nums text-muted">{covers ? money(covers) : "—"}</td>
                    <td className="px-4 py-2 text-right tabular-nums text-muted">{borrowed ? money(borrowed) : "—"}</td>
                    <td className={`px-4 py-2 text-right font-semibold tabular-nums ${r.gap ? "text-danger" : "text-good"}`}>
                      {r.gap ? money(r.gap) : "Covered ✓"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
      )}
      <p className="text-xs text-muted">
        Still to find = cost of attendance − merit and need-based aid − outside scholarships won
        {support.from529 ? <> − {money(support.from529)}/yr from the 529</> : null}
        {support.planned ? <> − {money(support.planned)}/yr you plan to pay</> : null}
        {support.plus ? <> − {money(support.plus)}/yr Parent PLUS</> : null}
        {studentLoan.year1 ? <> − {money(studentLoan.year1)}/yr {studentFirst}&apos;s loan</> : null}. It&apos;s the gap shown on every page. Loans count at what
        reaches the school after the fee ({LOAN_RULES.awardYear} rules); loans listed in award letters aren&apos;t added on top. What paying them back looks
        like is on <Link href="/payback" className="text-brand underline">Payback</Link>.
      </p>
      <NotAdvice />
    </div>
  );
}
