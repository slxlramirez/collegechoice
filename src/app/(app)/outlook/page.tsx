import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireParent } from "@/lib/auth";
import { daysFromToday, money, shortDate } from "@/lib/format";
import { loadSchoolRows, type SchoolRow } from "@/lib/school-data";
import { Card } from "@/components/ui";
import { SchoolMark } from "../schools/tabs";

export const metadata = { title: "Aid outlook · College Choice" };

const k = (n: number | null | undefined) => (n == null ? "—" : `$${Math.round(n / 100) / 10}k`);

/** Days-left chip: red inside a week, amber inside a month. */
function Due({ date }: { date: string | null }) {
  if (!date) return null;
  const d = daysFromToday(date);
  const tone = d < 0 ? "bg-paper text-muted line-through" : d <= 7 ? "bg-danger-soft text-danger" : d <= 30 ? "bg-accent-soft text-accent" : "bg-paper text-muted";
  return (
    <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold ${tone}`}>
      {d < 0 ? "passed" : d === 0 ? "today" : d === 1 ? "tomorrow" : `${d} days`} · {shortDate(date)}
    </span>
  );
}

/**
 * One school's year on a shared scale: aid in hand | aid still possible | gap left.
 * Fills are separated by a 2px surface gap; the hatched segment is "possible", not promised.
 */
function GapBar({ row, low, high, scale }: { row: SchoolRow; low: number | null; high: number | null; scale: number }) {
  const cost = row.costOfAttendance ?? 0;
  const aid = row.merit + row.needAid;
  const gapHigh = high ?? row.gap ?? Math.max(0, cost - aid);
  const gapLow = Math.min(low ?? gapHigh, gapHigh);
  const possible = Math.max(0, gapHigh - gapLow);
  const pct = (n: number) => `${(n / scale) * 100}%`;
  return (
    <div className="flex h-3.5 w-full gap-[2px]" role="img" aria-label={`${row.name}: ${money(aid)} aid in hand, up to ${money(possible)} more possible, ${money(gapLow)} to ${money(gapHigh)} left per year`}>
      {aid > 0 && <div className="h-full rounded-l-[4px] bg-good" style={{ width: pct(aid) }} title={`Aid in hand: ${money(aid)}/yr`} />}
      {possible > 0 && (
        <div
          className="h-full border border-good/60"
          style={{ width: pct(possible), background: "repeating-linear-gradient(135deg, var(--good-soft) 0 4px, transparent 4px 8px)" }}
          title={`Still possible: up to ${money(possible)}/yr`}
        />
      )}
      <div className={`h-full rounded-r-[4px] bg-ink/25 ${aid > 0 || possible > 0 ? "" : "rounded-l-[4px]"}`} style={{ width: pct(gapLow) }} title={`Gap left: ${money(gapLow)}${gapLow !== gapHigh ? `–${money(gapHigh)}` : ""}/yr`} />
    </div>
  );
}

// Parents only: it reasons about family income and budget.
export default async function OutlookPage() {
  const me = await requireParent();
  const db = await getDb();
  const [latest, rows] = await Promise.all([
    db.query.recommendations.findFirst({ where: eq(schema.recommendations.householdId, me.householdId), orderBy: [desc(schema.recommendations.createdAt)] }),
    loadSchoolRows(me.householdId),
  ]);

  if (!latest) {
    return (
      <div className="space-y-6">
        <Header />
        <Card className="text-muted">The first outlook is written once the student profile and your family profile are in.</Card>
      </div>
    );
  }

  const o = latest.data;
  const byName = new Map(rows.map((r) => [r.name.toLowerCase(), r]));
  const schools = o.schools
    .map((s) => ({ s, row: byName.get(s.school.toLowerCase()) }))
    .filter((x): x is { s: (typeof o.schools)[number]; row: SchoolRow } => !!x.row)
    .sort((a, b) => (a.s.estimatedGapLow ?? a.row.gap ?? 1e9) - (b.s.estimatedGapLow ?? b.row.gap ?? 1e9));
  const scale = Math.max(...schools.map((x) => x.row.costOfAttendance ?? 0), 1);
  const lowest = schools[0];
  const lever = [...schools].sort((a, b) => ((b.s.estimatedGapHigh ?? 0) - (b.s.estimatedGapLow ?? 0)) - ((a.s.estimatedGapHigh ?? 0) - (a.s.estimatedGapLow ?? 0)))[0];
  const nextDeadline = o.topScholarships.filter((t) => t.deadline && daysFromToday(t.deadline) >= 0).sort((a, b) => a.deadline!.localeCompare(b.deadline!))[0];
  const written = latest.createdAt.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "America/Chicago" });

  return (
    <div className="space-y-8">
      <Header written={written} />

      {/* the three numbers that matter */}
      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <p className="text-xs font-medium uppercase tracking-wide text-muted">Smallest gap now</p>
          <p className="mt-1 font-display text-3xl tabular-nums">{k(lowest?.s.estimatedGapLow ?? lowest?.row.gap)}<span className="text-base text-muted">/yr</span></p>
          <p className="mt-1 truncate text-sm text-muted">{lowest?.row.name}</p>
        </Card>
        <Card>
          <p className="text-xs font-medium uppercase tracking-wide text-muted">Biggest lever</p>
          <p className="mt-1 font-display text-3xl tabular-nums">
            −{k((lever?.s.estimatedGapHigh ?? 0) - (lever?.s.estimatedGapLow ?? 0))}<span className="text-base text-muted">/yr</span>
          </p>
          <p className="mt-1 truncate text-sm text-muted">{lever?.row.name}: {lever?.s.actions[0]}</p>
        </Card>
        <Card>
          <p className="text-xs font-medium uppercase tracking-wide text-muted">Next scholarship deadline</p>
          {nextDeadline ? (
            <>
              <p className="mt-1 font-display text-3xl">{shortDate(nextDeadline.deadline)}</p>
              <p className="mt-1 truncate text-sm text-muted">{nextDeadline.name}</p>
            </>
          ) : (
            <p className="mt-1 text-muted">None dated</p>
          )}
        </Card>
      </div>

      <details className="group rounded-2xl border border-line bg-surface px-6 py-4">
        <summary className="cursor-pointer list-none text-sm">
          <span className="font-semibold">The short version</span>
          <span className="ml-2 text-muted group-open:hidden">{o.summary.split(". ")[0]}.</span>
        </summary>
        <p className="mt-2 leading-relaxed text-muted">{o.summary}</p>
      </details>

      {/* comparison: every school on one scale */}
      <section>
        <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
          <h2 className="font-display text-2xl">The gap, school by school</h2>
          <div className="flex flex-wrap items-center gap-4 text-xs text-muted">
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-4 rounded-sm bg-good" />Aid in hand</span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-4 rounded-sm border border-good/60" style={{ background: "repeating-linear-gradient(135deg, var(--good-soft) 0 3px, transparent 3px 6px)" }} />
              Still possible
            </span>
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-4 rounded-sm bg-ink/25" />Gap left</span>
          </div>
        </div>
        <Card padded={false} className="divide-y divide-line">
          {schools.map(({ s, row }) => (
            <a key={row.id} href={`#s-${row.id}`} className="grid items-center gap-x-4 gap-y-2 px-5 py-3.5 transition hover:bg-paper/60 sm:grid-cols-[14rem_1fr_9.5rem]">
              <span className="flex min-w-0 items-center gap-3">
                <SchoolMark id={row.id} name={row.name} image={row.image} size={28} />
                <span className="truncate text-sm font-medium">{row.name.replace(/^The /, "").replace(/ \(UTSA\)$/, "")}</span>
              </span>
              <GapBar row={row} low={s.estimatedGapLow} high={s.estimatedGapHigh} scale={scale} />
              <span className="whitespace-nowrap text-right text-sm font-semibold tabular-nums">
                {s.estimatedGapLow != null && s.estimatedGapHigh != null && s.estimatedGapLow !== s.estimatedGapHigh
                  ? `${k(s.estimatedGapLow)}–${k(s.estimatedGapHigh)}`
                  : k(s.estimatedGapLow ?? s.estimatedGapHigh ?? row.gap)}
                <span className="font-normal text-muted">/yr</span>
              </span>
            </a>
          ))}
        </Card>
        <p className="mt-2 text-xs text-muted">Bars share one scale: the whole bar is the yearly cost of attendance. Hover a segment for the amount.</p>
      </section>

      {/* per-school detail */}
      <section className="grid gap-4 lg:grid-cols-2">
        {schools.map(({ s, row }) => (
          <Card key={row.id} id={`s-${row.id}`} className="scroll-mt-24 space-y-4">
            <div className="flex items-start gap-3">
              <SchoolMark id={row.id} name={row.name} image={row.image} size={40} />
              <div className="min-w-0 flex-1">
                <Link href={`/schools/${row.id}`} className="font-semibold hover:text-brand">{row.name}</Link>
                <p className="text-sm text-muted">
                  Cost {k(row.costOfAttendance)} · aid {k(row.merit + row.needAid)} · gap{" "}
                  <strong className="text-ink">
                    {s.estimatedGapLow !== s.estimatedGapHigh ? `${k(s.estimatedGapLow)}–${k(s.estimatedGapHigh)}` : k(s.estimatedGapHigh)}
                  </strong>
                </p>
              </div>
            </div>
            <p className="text-sm leading-relaxed">{s.outlook}</p>
            <div className="grid gap-2 sm:grid-cols-2">
              <div className="rounded-xl bg-good-soft/60 p-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-good">More merit</p>
                <p className="mt-1 text-sm">{s.likelyMoreMerit}</p>
              </div>
              <div className="rounded-xl bg-paper p-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted">Need-based</p>
                <p className="mt-1 text-sm">{s.needAidOutlook}</p>
              </div>
            </div>
            {s.actions.length > 0 && (
              <ol className="space-y-1.5">
                {s.actions.map((a, i) => (
                  <li key={i} className="flex gap-2.5 text-sm">
                    <span className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${i === 0 ? "bg-brand text-brand-ink" : "bg-paper text-muted"}`}>{i + 1}</span>
                    <span className={i === 0 ? "font-medium" : ""}>{a}</span>
                  </li>
                ))}
              </ol>
            )}
          </Card>
        ))}
      </section>

      <section className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <div>
          <h2 className="mb-3 font-display text-2xl">Best scholarship bets</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {o.topScholarships.map((t, i) => (
              <Card key={i} className="!p-4">
                <div className="flex items-start justify-between gap-2">
                  <p className="font-semibold leading-snug">{t.name}</p>
                  <Due date={t.deadline} />
                </div>
                <p className="mt-1.5 text-sm text-muted">{t.why}</p>
              </Card>
            ))}
          </div>
          <Link href="/scholarships" className="mt-3 inline-block text-sm font-medium text-brand hover:underline">All scholarships →</Link>
        </div>
        <div>
          <h2 className="mb-3 font-display text-2xl">Watch out for</h2>
          <Card className="!p-4">
            <ul className="space-y-3">
              {o.watchOuts.map((w, i) => (
                <li key={i} className="flex gap-2.5 text-sm">
                  <span aria-hidden className="mt-0.5">⚠️</span>
                  <span>{w}</span>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </section>
    </div>
  );
}

function Header({ written }: { written?: string }) {
  return (
    <div>
      <p className="text-sm font-medium uppercase tracking-widest text-accent">Parents only</p>
      <h1 className="mt-1 font-display text-3xl">Aid outlook</h1>
      <p className="mt-1 max-w-2xl text-muted">
        What each school will likely end up costing, what&apos;s still possible, and the moves that close the gap fastest.
        {written && <> Updated {written}.</>}
      </p>
    </div>
  );
}
