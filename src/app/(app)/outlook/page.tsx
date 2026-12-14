import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { OUTLOOK_OPEN_TO_STUDENTS } from "@/lib/outlook-access";
import { outlookForStudent, outlookMoneyIssues } from "@/lib/outlook-privacy";
import { householdStudent } from "@/lib/profile";
import { daysFromToday, money, shortDate } from "@/lib/format";
import { familySupportFor, loadSchoolRows, type SchoolRow } from "@/lib/school-data";
import { Card } from "@/components/ui";
import { DueChip, DueText, PageHeader } from "@/components/brand";
import { NotAdvice } from "@/components/loan-cost";
import { URGENCY_STYLE, urgencyOf } from "@/lib/urgency";
import type { Recommendations } from "@/lib/recommendations-schema";
import { SchoolMark } from "../schools/tabs";
import { SchoolDrawer } from "./school-drawer";

type SchoolOutlook = Recommendations["schools"][number];

export const metadata = { title: "Aid outlook · Keep Your Kidneys" };

const k = (n: number | null | undefined) => (n == null ? "—" : `$${Math.round(n / 100) / 10}k`);

/**
 * One school's year on a shared scale: aid in hand | family support | student loan | aid still possible | gap left.
 * Fills are separated by a 2px surface gap; the hatched segment is "possible", not promised.
 */
function GapBar({ row, low, high, scale }: { row: SchoolRow; low: number | null; high: number | null; scale: number }) {
  const cost = row.costOfAttendance ?? 0;
  const aid = row.merit + row.needAid;
  const gapHigh = high ?? row.gap ?? Math.max(0, cost - aid);
  const gapLow = Math.min(low ?? gapHigh, gapHigh);
  const possible = Math.max(0, gapHigh - gapLow);
  const family = Math.min(row.support, Math.max(0, cost - aid));
  const loan = Math.min(row.studentLoan, Math.max(0, cost - aid - family));
  const pct = (n: number) => `${(n / scale) * 100}%`;
  return (
    <div
      className="flex h-3.5 w-full gap-[2px]"
      role="img"
      aria-label={`${row.name}: ${money(aid)} aid in hand${family ? `, ${money(family)} family support` : ""}${loan ? `, ${money(loan)} student loan` : ""}, up to ${money(possible)} more possible, ${money(gapLow)} to ${money(gapHigh)} left per year`}
    >
      {aid > 0 && <div className="h-full rounded-l-[4px] bg-good" style={{ width: pct(aid) }} title={`Aid in hand: ${money(aid)}/yr`} />}
      {family > 0 && <div className={`h-full bg-brand/60 ${aid > 0 ? "" : "rounded-l-[4px]"}`} style={{ width: pct(family) }} title={`Family support: ${money(family)}/yr`} />}
      {loan > 0 && <div className={`h-full bg-warn/45 ${aid > 0 || family > 0 ? "" : "rounded-l-[4px]"}`} style={{ width: pct(loan) }} title={`Student loan: ${money(loan)}/yr`} />}
      {possible > 0 && (
        <div
          className="h-full border border-good/60"
          style={{ width: pct(possible), background: "repeating-linear-gradient(135deg, var(--good-soft) 0 4px, transparent 4px 8px)" }}
          title={`Still possible: up to ${money(possible)}/yr`}
        />
      )}
      <div className={`h-full rounded-r-[4px] bg-ink/25 ${aid > 0 || family > 0 || loan > 0 || possible > 0 ? "" : "rounded-l-[4px]"}`} style={{ width: pct(gapLow) }} title={`Gap left: ${money(gapLow)}${gapLow !== gapHigh ? `–${money(gapHigh)}` : ""}/yr`} />
    </div>
  );
}

// Parents and the student. The parts written about family income (the short version, need-based
// aid) are parents only, and family support counts in the student's numbers only when a parent
// shares it (see familySupportFor). A parent can preview exactly what the student sees (?as=student).
export default async function OutlookPage({ searchParams }: PageProps<"/outlook">) {
  const me = await requireUser();
  // students get a 404, not a hint, while the outlook is parents only
  if (me.role !== "parent" && !OUTLOOK_OPEN_TO_STUDENTS) notFound();
  const preview = me.role === "parent" && (await searchParams).as === "student";
  const viewer = preview ? { ...me, role: "student" as const } : me;
  const isParent = viewer.role === "parent"; // whose view this page renders
  const db = await getDb();
  const [latest, rows, support, student] = await Promise.all([
    db.query.recommendations.findFirst({ where: eq(schema.recommendations.householdId, me.householdId), orderBy: [desc(schema.recommendations.createdAt)] }),
    loadSchoolRows(me.householdId, viewer),
    familySupportFor(me.householdId, viewer),
    me.role === "parent" ? householdStudent(me.householdId) : null,
  ]);
  const who = { isParent, preview, studentFirst: student?.name.split(" ")[0] || "the student", shared: support.shared };

  if (!latest) {
    return (
      <div className="space-y-6">
        <Header who={who} />
        <Card className="text-muted">
          {isParent
            ? "The first outlook is written once the student profile and your family profile are in."
            : "Your first outlook is written once your profile and your parents' profile are in."}
        </Card>
      </div>
    );
  }

  // the student gets the outlook with family-money lines (and the parents-only parts) taken out
  const o = isParent ? latest.data : outlookForStudent(latest.data);
  const hiddenFromStudent = isParent ? outlookMoneyIssues(latest.data).length : 0;
  const byName = new Map(rows.map((r) => [r.name.toLowerCase(), r]));
  // The outlook's estimates count aid only; take family support and the student's loan off them too, like every other gap.
  const less = (n: number | null, by: number) => (n == null ? null : Math.max(0, n - by));
  const schools = o.schools
    .map((s) => ({ s, row: byName.get(s.school.toLowerCase()) }))
    .filter((x): x is { s: (typeof o.schools)[number]; row: SchoolRow } => !!x.row)
    .map(({ s, row }) => ({ row, s: { ...s, estimatedGapLow: less(s.estimatedGapLow, row.support + row.studentLoan), estimatedGapHigh: less(s.estimatedGapHigh, row.support + row.studentLoan) } }))
    .sort((a, b) => (a.s.estimatedGapLow ?? a.row.gap ?? 1e9) - (b.s.estimatedGapLow ?? b.row.gap ?? 1e9));
  const scale = Math.max(...schools.map((x) => x.row.costOfAttendance ?? 0), 1);
  const lowest = schools[0];
  const lever = [...schools].sort((a, b) => ((b.s.estimatedGapHigh ?? 0) - (b.s.estimatedGapLow ?? 0)) - ((a.s.estimatedGapHigh ?? 0) - (a.s.estimatedGapLow ?? 0)))[0];
  const nextDeadline = o.topScholarships.filter((t) => t.deadline && daysFromToday(t.deadline) >= 0).sort((a, b) => a.deadline!.localeCompare(b.deadline!))[0];
  const written = latest.createdAt.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "America/Chicago" });

  return (
    <div className="space-y-8">
      <Header written={written} who={who} hiddenFromStudent={hiddenFromStudent} />

      {/* the three numbers that matter */}
      <div className="grid gap-4 sm:grid-cols-3">
        <HeadlineCard to={lowest?.row.id}>
          <p className="text-xs font-medium uppercase tracking-wide text-muted">Best realistic gap</p>
          <p className="mt-1 font-display text-4xl font-bold tabular-nums">{k(lowest?.s.estimatedGapLow ?? lowest?.row.gap)}<span className="text-base text-muted">/yr</span></p>
          <p className="mt-1 truncate text-sm text-muted">
            {lowest?.row.name}
            {lowest?.s.estimatedGapLow != null && lowest.row.gap != null && lowest.row.gap !== lowest.s.estimatedGapLow && (
              <> · {k(lowest.row.gap)} today</>
            )}
          </p>
        </HeadlineCard>
        <HeadlineCard to={lever?.row.id}>
          <p className="text-xs font-medium uppercase tracking-wide text-muted">Biggest lever</p>
          <p className="mt-1 font-display text-4xl font-bold tabular-nums">
            −{k((lever?.s.estimatedGapHigh ?? 0) - (lever?.s.estimatedGapLow ?? 0))}<span className="text-base text-muted">/yr</span>
          </p>
          <p className="mt-1 truncate text-sm text-muted">{lever?.row.name}{lever?.s.actions[0] ? `: ${lever.s.actions[0]}` : ""}</p>
        </HeadlineCard>
        <Card>
          <p className="text-xs font-medium uppercase tracking-wide text-muted">Next scholarship deadline</p>
          {nextDeadline ? (
            <>
              <p className={`mt-1 font-display text-4xl font-bold ${URGENCY_STYLE[urgencyOf(nextDeadline.deadline)].text}`}>{shortDate(nextDeadline.deadline)}</p>
              <p className="mt-1 truncate text-sm text-muted">
                <DueText date={nextDeadline.deadline} /> · {nextDeadline.name}
              </p>
            </>
          ) : (
            <p className="mt-1 text-muted">None dated</p>
          )}
        </Card>
      </div>

      {/* written with family income in mind: parents only */}
      {isParent && (
        <details className="group rounded-2xl border border-line bg-surface px-6 py-4">
          <summary className="cursor-pointer list-none text-sm">
            <span className="font-semibold">The short version</span>
            <span className="ml-2 text-muted group-open:hidden">{o.summary.split(". ")[0]}.</span>
            <span className="ml-2 text-xs text-muted">· Parents only</span>
          </summary>
          <p className="mt-2 leading-relaxed text-muted">{o.summary}</p>
        </details>
      )}

      {/* comparison: every school on one scale */}
      <section>
        <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
          <h2 className="font-display text-2xl font-bold tracking-tight">The gap, school by school</h2>
          <div className="flex flex-wrap items-center gap-4 text-xs text-muted">
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-4 rounded-sm bg-good" />Aid in hand</span>
            {rows[0]?.support ? <span className="flex items-center gap-1.5"><span className="h-2.5 w-4 rounded-sm bg-brand/60" />Family support</span> : null}
            {rows[0]?.studentLoan ? <span className="flex items-center gap-1.5"><span className="h-2.5 w-4 rounded-sm bg-warn/45" />Student loan</span> : null}
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-4 rounded-sm border border-good/60" style={{ background: "repeating-linear-gradient(135deg, var(--good-soft) 0 3px, transparent 3px 6px)" }} />
              Still possible
            </span>
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-4 rounded-sm bg-ink/25" />Gap left</span>
          </div>
        </div>
        <Card padded={false} className="divide-y divide-line">
          {schools.map(({ s, row }) => (
            <a key={row.id} href={`#s-${row.id}`} aria-label={`${row.name}: open the outlook`} className="group grid items-center gap-x-4 gap-y-2 px-5 py-3.5 transition hover:bg-paper/60 sm:grid-cols-[14rem_1fr_9.5rem_1rem]">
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
              <span aria-hidden className="hidden text-muted transition group-hover:translate-x-0.5 group-hover:text-brand sm:block">›</span>
            </a>
          ))}
        </Card>
        <p className="mt-2 text-xs text-muted">
          Bars share one scale: the whole bar is the yearly cost of attendance. Click a school for why, and what to do next.
        </p>
      </section>

      <SchoolDrawer
        schools={schools.map(({ s, row }) => ({
          id: row.id,
          name: row.name.replace(/^The /, ""),
          detail: <SchoolDetail s={s} row={row} scale={scale} isParent={isParent} />,
        }))}
      />

      <section className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <div>
          <h2 className="mb-3 font-display text-2xl font-bold tracking-tight">Best scholarship bets</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {o.topScholarships.map((t, i) => (
              <Card key={i} className="!p-4">
                <div className="flex items-start justify-between gap-2">
                  <p className="font-semibold leading-snug">{t.name}</p>
                  <DueChip date={t.deadline} />
                </div>
                <p className="mt-1.5 text-sm text-muted">{t.why}</p>
              </Card>
            ))}
          </div>
          <Link href="/scholarships" className="mt-3 inline-block text-sm font-medium text-brand hover:underline">All scholarships →</Link>
        </div>
        <div>
          <h2 className="mb-3 font-display text-2xl font-bold tracking-tight">Watch out for</h2>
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
      <NotAdvice />
    </div>
  );
}

/** A headline number that opens its school's drawer. */
function HeadlineCard({ to, children }: { to: string | undefined; children: ReactNode }) {
  if (!to) return <Card>{children}</Card>;
  return (
    <a href={`#s-${to}`} className="group block rounded-2xl border border-line bg-surface p-6 transition hover:border-brand/40 hover:shadow-sm">
      {children}
    </a>
  );
}

const range = (low: number | null, high: number | null) =>
  low != null && high != null && low !== high ? `${k(low)}–${k(high)}` : k(low ?? high);

/** What the drawer shows for one school: the numbers, why, and what to do. */
function SchoolDetail({ s, row, scale, isParent }: { s: SchoolOutlook; row: SchoolRow; scale: number; isParent: boolean }) {
  const aid = row.merit + row.needAid;
  const stat = (label: string, value: string, tone = "") => (
    <div className="rounded-xl bg-paper px-3 py-2.5">
      <p className="text-[11px] font-medium uppercase tracking-wide text-muted">{label}</p>
      <p className={`mt-0.5 font-display text-xl tabular-nums ${tone}`}>{value}</p>
    </div>
  );
  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <SchoolMark id={row.id} name={row.name} image={row.image} size={48} />
        <div className="min-w-0">
          <h2 className="font-display text-2xl font-bold leading-tight tracking-tight">{row.name}</h2>
          <Link href={`/schools/${row.id}`} className="text-sm font-medium text-brand hover:underline">
            School page →
          </Link>
        </div>
      </div>

      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {stat("Cost / yr", k(row.costOfAttendance))}
          {stat("Aid in hand", k(aid), "text-good")}
          {stat("Gap today", k(row.gap))}
          {stat("Best realistic", k(s.estimatedGapLow ?? row.gap), "text-brand")}
        </div>
        <GapBar row={row} low={s.estimatedGapLow} high={s.estimatedGapHigh} scale={scale} />
        <p className="text-xs text-muted">
          Gap left: {range(s.estimatedGapLow, row.gap)}/yr{row.support ? <>, after {money(row.support)}/yr of family support</> : null}
          {row.studentLoan ? <>{row.support ? " and" : ", after"} {money(row.studentLoan)}/yr of student loan</> : null}. The hatched part is aid
          that&apos;s possible, not promised.
        </p>
      </div>

      <section>
        <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">The outlook</h3>
        <p className="mt-1.5 leading-relaxed">{s.outlook || "More once the next award letters are in."}</p>
      </section>

      <div className={`grid gap-2 ${isParent ? "sm:grid-cols-2" : ""}`}>
        {s.likelyMoreMerit && (
          <div className="rounded-xl bg-good-soft/60 p-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-good">More merit</p>
            <p className="mt-1 text-sm">{s.likelyMoreMerit}</p>
          </div>
        )}
        {/* reasons from the family's income band: parents only */}
        {isParent && (
          <div className="rounded-xl bg-paper p-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted">Need-based · parents only</p>
            <p className="mt-1 text-sm">{s.needAidOutlook}</p>
          </div>
        )}
      </div>

      {s.actions.length > 0 && (
        <section>
          <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">What to do</h3>
          <ol className="mt-2 space-y-2">
            {s.actions.map((a, i) => (
              <li key={i} className="flex gap-2.5 text-sm">
                <span className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${i === 0 ? "bg-brand text-brand-ink" : "bg-paper text-muted"}`}>{i + 1}</span>
                <span className={i === 0 ? "font-medium" : ""}>{a}</span>
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}

type Who = { isParent: boolean; preview: boolean; studentFirst: string; shared: boolean };

function Header({ written, who, hiddenFromStudent = 0 }: { written?: string; who: Who; hiddenFromStudent?: number }) {
  const hidden = hiddenFromStudent
    ? ` ${hiddenFromStudent} line${hiddenFromStudent === 1 ? "" : "s"} below mention${hiddenFromStudent === 1 ? "s" : ""} family money, so ${who.studentFirst}'s view ${OUTLOOK_OPEN_TO_STUDENTS ? "leaves" : "will leave"} ${hiddenFromStudent === 1 ? "it" : "them"} out.`
    : "";
  return (
    <PageHeader
      eyebrow={
        who.preview
          ? `Preview: what ${who.studentFirst} sees`
          : who.isParent
            ? OUTLOOK_OPEN_TO_STUDENTS
              ? `Shared with ${who.studentFirst}`
              : "Parents only"
            : "Paying for college"
      }
      aside={
        who.preview ? (
          <Link href="/outlook" className="rounded-lg border border-line bg-surface px-4 py-2.5 text-sm font-semibold hover:bg-paper">
            ← Back to your view
          </Link>
        ) : who.isParent ? (
          <Link href="/outlook?as=student" className="rounded-lg border border-line bg-surface px-4 py-2.5 text-sm font-semibold hover:bg-paper">
            Preview {who.studentFirst}&apos;s view
          </Link>
        ) : undefined
      }
      title="Aid outlook"
      lede={
        <>
          What each school will likely end up costing, what&apos;s still possible, and the moves that close the gap fastest.
          {written && <> Updated {written}.</>}
          {who.isParent && OUTLOOK_OPEN_TO_STUDENTS && (
            <>
              {" "}
              {who.studentFirst} sees this page too, without the parts marked parents only
              {who.shared ? " and with family support as one combined number." : " and without family support (share it from your profile)."}
              {hidden}
            </>
          )}
          {who.isParent && !OUTLOOK_OPEN_TO_STUDENTS && hidden && <> {who.studentFirst} can&apos;t open this page yet.{hidden}</>}
          {who.preview && (
            <>
              {" "}
              This is exactly what {who.studentFirst} {OUTLOOK_OPEN_TO_STUDENTS ? "sees" : "would see once the outlook is opened to students"}.
            </>
          )}
        </>
      }
    />
  );
}
