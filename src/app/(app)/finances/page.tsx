import Link from "next/link";
import { requireParent } from "@/lib/auth";
import { money } from "@/lib/format";
import { getFamilyProfile, householdStudent } from "@/lib/profile";
import { loadSchoolRows, savingsFor } from "@/lib/school-data";
import { outsideAidPerYear } from "@/lib/scholarships";
import { Card } from "@/components/ui";

export const metadata = { title: "Finances · College Choice" };

export default async function FinancesPage() {
  const me = await requireParent();
  const [family, rows, savings, outside, student] = await Promise.all([
    getFamilyProfile(me.householdId),
    loadSchoolRows(me.householdId, me),
    savingsFor(me.householdId, me),
    outsideAidPerYear(me.householdId),
    householdStudent(me.householdId),
  ]);
  const budget = family.annualBudget ?? null;
  const live = rows.filter((r) => r.status !== "denied" && r.gap != null).sort((a, b) => (a.gap ?? 0) - (b.gap ?? 0));
  const studentFirst = student?.name.split(" ")[0] || "the student";

  const tiles: { label: string; value: string; sub: string; tone?: string }[] = [
    {
      label: "529 covers",
      value: savings.perYear ? `${money(savings.perYear)}/yr` : "—",
      sub: savings.perYear
        ? `${savings.planName || "529"}${savings.balance ? ` · ${money(savings.balance)} balance` : ""} · ${savings.shared ? `shared with ${studentFirst}` : "parents only"}`
        : "Add it in your parent profile",
      tone: savings.perYear ? "text-good" : "",
    },
    {
      label: "You plan to pay",
      value: budget != null ? `${money(budget)}/yr` : "—",
      sub: budget != null ? "From income and other savings" : "Add a yearly budget in your parent profile",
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
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-medium uppercase tracking-widest text-accent">Parents only</p>
          <h1 className="mt-1 font-display text-3xl">Family finances</h1>
          <p className="mt-1 max-w-2xl text-muted">
            What each school leaves for the family to pay, after aid, outside scholarships and the 529, against what you plan to pay.
            Students can&apos;t open this page.
          </p>
        </div>
        <Link href="/profile" className="rounded-lg border border-line bg-surface px-4 py-2.5 text-sm font-semibold hover:bg-paper">
          Edit in your parent profile →
        </Link>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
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
                <th className="px-4 py-2.5 text-right font-medium">Gap / yr</th>
                {budget != null && (
                  <>
                    <th className="px-4 py-2.5 text-right font-medium">Your budget / yr</th>
                    <th className="px-4 py-2.5 text-right font-medium">Still to find / yr</th>
                  </>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {live.map((r) => {
                const short = Math.max(0, (r.gap ?? 0) - (budget ?? 0));
                return (
                  <tr key={r.id}>
                    <td className="px-4 py-2 font-medium">
                      <Link href={`/schools/${r.id}`} className="hover:text-brand">
                        {r.name}
                      </Link>
                    </td>
                    <td className="px-4 py-2 text-right tabular-nums">{money(r.gap)}</td>
                    {budget != null && (
                      <>
                        <td className="px-4 py-2 text-right tabular-nums text-muted">{money(budget)}</td>
                        <td className={`px-4 py-2 text-right font-semibold tabular-nums ${short ? "text-danger" : "text-good"}`}>
                          {short ? money(short) : "Covered ✓"}
                        </td>
                      </>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
      )}
      <p className="text-xs text-muted">
        Gap = cost of attendance − merit and need-based aid − outside scholarships won
        {savings.perYear ? <> − {money(savings.perYear)}/yr from the 529</> : null}. Loans don&apos;t count.
      </p>
    </div>
  );
}
