import { requireParent } from "@/lib/auth";
import { money } from "@/lib/format";
import { getFamilyProfile } from "@/lib/profile";
import { loadSchoolRows } from "@/lib/school-data";
import { Card } from "@/components/ui";
import { FamilyForm } from "./family-form";

export const metadata = { title: "Finances · College Choice" };

export default async function FinancesPage() {
  const me = await requireParent();
  const [family, rows] = await Promise.all([getFamilyProfile(me.householdId), loadSchoolRows(me.householdId)]);
  const budget = family.annualBudget ?? null;
  const live = rows.filter((r) => r.status !== "denied" && r.gap != null).sort((a, b) => (a.gap ?? 0) - (b.gap ?? 0));

  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm font-medium uppercase tracking-widest text-accent">Parents only</p>
        <h1 className="mt-1 font-display text-3xl">Family finances</h1>
        <p className="mt-1 max-w-2xl text-muted">
          Students can&apos;t open this page, and nothing on it appears anywhere in their view. It&apos;s used to pick merit over
          need-based scholarships, to match employer and affiliation scholarships, and for the aid outlook.
        </p>
      </div>

      {budget != null && live.length > 0 && (
        <Card padded={false} className="overflow-x-auto">
          <table className="w-full min-w-[520px] text-left text-sm">
            <thead className="border-b border-line text-muted">
              <tr>
                <th className="px-4 py-2.5 font-medium">School</th>
                <th className="px-4 py-2.5 text-right font-medium">Gap / yr</th>
                <th className="px-4 py-2.5 text-right font-medium">Your budget / yr</th>
                <th className="px-4 py-2.5 text-right font-medium">Still to find / yr</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {live.map((r) => {
                const short = Math.max(0, (r.gap ?? 0) - budget);
                return (
                  <tr key={r.id}>
                    <td className="px-4 py-2 font-medium">{r.name}</td>
                    <td className="px-4 py-2 text-right tabular-nums">{money(r.gap)}</td>
                    <td className="px-4 py-2 text-right tabular-nums text-muted">{money(budget)}</td>
                    <td className={`px-4 py-2 text-right font-semibold tabular-nums ${short ? "text-danger" : "text-good"}`}>
                      {short ? money(short) : "Covered ✓"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
      )}

      <Card className="max-w-3xl">
        <h2 className="mb-4 font-semibold">Your family profile</h2>
        <FamilyForm initial={family} />
      </Card>
    </div>
  );
}
