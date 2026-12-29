import Link from "next/link";
import { Card } from "@/components/ui";
import { shortDate, todayIso } from "@/lib/format";
import type { SchoolPlan } from "@/lib/game-plan";
import { templateFor } from "@/lib/plan-templates";
import { timelineRows, type TimelineRow } from "@/lib/school-timeline";
import { Progress } from "../../plan-parts";
import { StepRow } from "../../step-row";
import { AddToTimeline, MilestoneRow } from "./milestone-row";
import { TimelineChart } from "./timeline-chart";
import { UseDates } from "./use-dates";

// One school's game plan in time, shown on the school's own page (/schools/[id]#game-plan): what to
// start now, the hard deadlines, what we're waiting to hear, a chart, then every milestone by month.

const monthOf = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
const keyDate = (r: TimelineRow) => (r.type === "expect" ? (r.start ?? r.date) : r.date);

function Glance({ title, empty, rows, tone }: { title: string; empty: string; rows: { id: string; title: string; when: string }[]; tone: string }) {
  return (
    <Card className="space-y-2">
      <h2 className={`text-xs font-semibold uppercase tracking-[0.14em] ${tone}`}>{title}</h2>
      {rows.length === 0 && <p className="text-sm text-muted">{empty}</p>}
      <ul className="space-y-2">
        {rows.slice(0, 4).map((r) => (
          <li key={r.id} className="text-sm leading-snug">
            <a href={`#${r.id}`} className="font-medium hover:text-brand">
              {r.title}
            </a>
            <span className="block text-muted">{r.when}</span>
          </li>
        ))}
      </ul>
      {rows.length > 4 && <p className="text-xs text-muted">and {rows.length - 4} more below</p>}
    </Card>
  );
}

export function SchoolTimeline({ plan }: { plan: SchoolPlan }) {
  const today = todayIso();
  const template = templateFor(plan);
  const rows = timelineRows(plan, template, today);
  const dated = rows.filter((r) => keyDate(r) && r.state !== "done" && r.state !== "heard");
  const finished = rows.filter((r) => r.state === "done" || r.state === "heard");
  const loose = rows.filter((r) => !keyDate(r) && r.state !== "done" && r.state !== "heard");
  const unplanned = plan.steps.filter((s) => s.state === "unplanned");
  const months = [...new Set(dated.map((r) => keyDate(r)!.slice(0, 7)))];
  const startNow = dated.filter((r) => r.state === "now" || r.state === "late");
  const hard = dated.filter((r) => r.firm && r.type !== "ahead");
  const waiting = dated.filter((r) => r.type === "expect");
  const built = dated.some((r) => r.type !== "ahead");

  return (
    <section id="game-plan" className="scroll-mt-6 space-y-6">
      <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
        <div className="min-w-0 flex-1 basis-72">
          <h2 className="font-display text-3xl font-bold tracking-tight">Game plan</h2>
          <p className="mt-1 text-muted">Every milestone here with the day to begin it, and when we expect to hear about money.</p>
          <div className="mt-3 max-w-md">
            <Progress done={plan.done} total={plan.total} />
          </div>
        </div>
        <Link href="/plan/schools" className="text-sm font-medium text-brand hover:underline">
          All schools&apos; plans
        </Link>
        <Link href={`/plan/schools/${plan.id}/walk`} className="rounded-lg bg-brand px-4 py-2.5 text-sm font-semibold text-brand-ink">
          {built ? "Walk through it again" : "Build this plan"}
        </Link>
      </div>

      {template && (unplanned.length > 0 || !built) && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-line bg-accent-soft px-4 py-3 text-sm">
          <p className="min-w-0 flex-1 basis-72 text-accent">
            We looked up {template.name}&apos;s dates for students entering {template.entering} (checked {shortDate(template.checkedOn)}). Go through them one at a time, or put them all on the plan and adjust.
          </p>
          <Link href={`/plan/schools/${plan.id}/walk`} className="font-semibold text-brand hover:underline">
            Walk me through it
          </Link>
          <UseDates schoolId={plan.id} />
        </div>
      )}
      {!template && !built && (
        <p className="rounded-xl border border-line bg-accent-soft px-4 py-3 text-sm text-accent">
          Nothing is dated here yet.{" "}
          <Link href={`/plan/schools/${plan.id}/walk`} className="font-semibold text-brand hover:underline">
            Build this plan
          </Link>{" "}
          takes each step in turn and asks for its deadline. Have the school&apos;s portal open.
        </p>
      )}

      {built && (
        <div className="grid gap-4 md:grid-cols-3">
          <Glance
            title="Start now"
            tone="text-danger"
            empty="Nothing needs starting today."
            rows={startNow.map((r) => ({ id: r.id, title: r.title, when: r.state === "late" ? `Was due ${shortDate(r.date)}` : `Due ${shortDate(r.date)}` }))}
          />
          <Glance title="Hard deadlines" tone="text-ink" empty="No hard deadlines on the plan yet." rows={hard.map((r) => ({ id: r.id, title: r.title, when: shortDate(r.date) }))} />
          <Glance
            title="Waiting to hear"
            tone="text-accent"
            empty="Nothing on the waiting list. Add when you expect the aid offer."
            rows={waiting.map((r) => ({ id: r.id, title: r.title, when: r.start && r.start !== r.date ? `${shortDate(r.start)} to ${shortDate(r.date)}` : shortDate(r.date) }))}
          />
        </div>
      )}

      <TimelineChart rows={rows} today={today} />

      {months.map((m) => (
        <section key={m}>
          <h3 className="font-display text-xl font-bold">{monthOf(`${m}-01`)}</h3>
          <ul className="mt-1 divide-y divide-line rounded-2xl border border-line bg-surface px-4">
            {dated
              .filter((r) => keyDate(r)!.startsWith(m))
              .map((r) => (
                <MilestoneRow key={r.id} schoolId={plan.id} row={r} />
              ))}
          </ul>
        </section>
      ))}

      {(unplanned.length > 0 || loose.length > 0) && (
        <section>
          <h3 className="font-display text-xl font-bold">Not on the calendar yet</h3>
          <ul className="mt-1 divide-y divide-line rounded-2xl border border-line bg-surface px-4">
            {loose.map((r) => (
              <MilestoneRow key={r.id} schoolId={plan.id} row={r} />
            ))}
            {unplanned.map((s) => (
              <StepRow key={s.key} schoolId={plan.id} step={s} />
            ))}
          </ul>
        </section>
      )}

      <AddToTimeline schoolId={plan.id} />

      {finished.length > 0 && (
        <details className="rounded-2xl border border-line bg-surface px-4">
          <summary className="cursor-pointer py-3 text-sm font-semibold">Done and heard ({finished.length})</summary>
          <ul className="divide-y divide-line border-t border-line">
            {finished.map((r) => (
              <MilestoneRow key={r.id} schoolId={plan.id} row={r} />
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
