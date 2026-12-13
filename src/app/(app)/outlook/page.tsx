import { desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireParent } from "@/lib/auth";
import { money, shortDate } from "@/lib/format";
import { Card } from "@/components/ui";

export const metadata = { title: "Aid outlook · College Choice" };

// Parents only: it reasons about family income and budget.
export default async function OutlookPage() {
  const me = await requireParent();
  const db = await getDb();
  const latest = await db.query.recommendations.findFirst({
    where: eq(schema.recommendations.householdId, me.householdId),
    orderBy: [desc(schema.recommendations.createdAt)],
  });
  const fmt = (d: Date) => d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "America/Chicago" });

  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm font-medium uppercase tracking-widest text-accent">Parents only</p>
        <h1 className="mt-1 font-display text-3xl">Aid outlook</h1>
        <p className="mt-1 max-w-2xl text-muted">
          What we think each school will end up giving, what&apos;s still possible, and the moves that close the gap fastest.
          {latest && <> Written {fmt(latest.createdAt)}.</>}
        </p>
      </div>

      {!latest ? (
        <Card className="text-muted">
          The first outlook is written once the student profile and your family profile are in. It weighs merit over
          need-based aid if that&apos;s what you picked.
        </Card>
      ) : (
        <>
          <Card className="border-brand/40">
            <p className="leading-relaxed">{latest.data.summary}</p>
          </Card>

          <div className="grid gap-4 lg:grid-cols-2">
            {latest.data.schools.map((s) => (
              <Card key={s.school} className="space-y-3">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h2 className="font-semibold">{s.school}</h2>
                  {(s.estimatedGapLow != null || s.estimatedGapHigh != null) && (
                    <p className="text-sm">
                      Likely gap{" "}
                      <strong className="tabular-nums">
                        {s.estimatedGapLow != null && s.estimatedGapHigh != null && s.estimatedGapLow !== s.estimatedGapHigh
                          ? `${money(s.estimatedGapLow)}–${money(s.estimatedGapHigh)}`
                          : money(s.estimatedGapLow ?? s.estimatedGapHigh)}
                      </strong>
                      /yr
                    </p>
                  )}
                </div>
                <p className="text-sm">{s.outlook}</p>
                <p className="text-sm"><span className="font-medium">More merit:</span> <span className="text-muted">{s.likelyMoreMerit}</span></p>
                <p className="text-sm"><span className="font-medium">Need-based:</span> <span className="text-muted">{s.needAidOutlook}</span></p>
                {s.actions.length > 0 && (
                  <ul className="list-disc space-y-1 pl-5 text-sm">
                    {s.actions.map((a, i) => <li key={i}>{a}</li>)}
                  </ul>
                )}
              </Card>
            ))}
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <h2 className="font-semibold">Best scholarship bets</h2>
              <ul className="mt-2 divide-y divide-line">
                {latest.data.topScholarships.map((t, i) => (
                  <li key={i} className="py-2 text-sm">
                    <p className="font-medium">{t.name}{t.deadline && <span className="font-normal text-muted"> · due {shortDate(t.deadline)}</span>}</p>
                    <p className="text-muted">{t.why}</p>
                  </li>
                ))}
              </ul>
            </Card>
            <Card>
              <h2 className="font-semibold">Watch out for</h2>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-muted">
                {latest.data.watchOuts.map((w, i) => <li key={i}>{w}</li>)}
              </ul>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
