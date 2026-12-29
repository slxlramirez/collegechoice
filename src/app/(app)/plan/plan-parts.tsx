import Link from "next/link";
import { Badge } from "@/components/ui";
import type { SchoolPlan } from "@/lib/game-plan";
import { STEP_PHASES } from "@/lib/game-plan-catalog";
import { shortDate } from "@/lib/format";
import { STATUS_LABELS, STATUS_TONES } from "@/lib/schools";
import { SchoolMark } from "../schools/tabs";
import { MoveButtons, RemoveNote } from "./plan-buttons";
import { StepRow } from "./step-row";

export function Progress({ done, total }: { done: number; total: number }) {
  return (
    <div className="flex items-center gap-2.5">
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-line" aria-hidden>
        <div className="h-full rounded-full bg-good" style={{ width: `${total ? Math.round((done / total) * 100) : 0}%` }} />
      </div>
      <span className="shrink-0 whitespace-nowrap text-xs font-medium tabular-nums text-muted">
        {done} of {total} done
      </span>
    </div>
  );
}

/** One school's whole plan: its place, how far along it is, and every step by phase. */
export function SchoolPlanCard({
  plan,
  place,
  open = false,
  move,
  compact = false,
  guide = false,
}: {
  plan: SchoolPlan;
  place: number; // where it's shown, from 1
  open?: boolean;
  move?: { first: boolean; last: boolean } | null; // null = this person can't change the order
  compact?: boolean; // beside the chat
  guide?: boolean; // the plan guide is on: offer it
}) {
  const others = plan.others.filter((t) => !t.done);
  return (
    <details open={open} name={compact ? "guide-plan" : undefined} id={`plan-${plan.id}`} className="group scroll-mt-6 rounded-2xl border border-line bg-surface">
      <summary className={`flex cursor-pointer list-none items-center gap-3 [&::-webkit-details-marker]:hidden ${compact ? "p-4" : "p-5 sm:gap-4"}`}>
        <span
          className={`shrink-0 text-center font-display font-bold tabular-nums ${compact ? "w-6 text-xl" : "w-8 text-3xl"} ${plan.rank ? "" : "text-muted/50"}`}
          aria-label={plan.rank ? `Number ${place}` : "Not in the order yet"}
        >
          {plan.rank ? place : "–"}
        </span>
        <SchoolMark id={plan.id} name={plan.name} image={plan.image} size={compact ? 28 : 40} />
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <span className={`font-semibold leading-tight ${compact ? "" : "text-lg"}`}>{plan.name}</span>
            <Badge tone={STATUS_TONES[plan.status]}>{STATUS_LABELS[plan.status]}</Badge>
          </div>
          <Progress done={plan.done} total={plan.total} />
          {!compact && plan.next && (
            <p className="truncate text-sm text-muted">
              Next: <span className="text-ink">{plan.next.title}</span>
              {plan.next.due && `, ${shortDate(plan.next.due)}`}
            </p>
          )}
        </div>
        <span aria-hidden className="shrink-0 text-muted transition group-open:rotate-180">
          ▾
        </span>
      </summary>
      <div className={`border-t border-line ${compact ? "px-4 pb-4" : "px-5 pb-5"}`}>
        {(plan.why || move || !compact) && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-4 text-sm">
            {plan.why && <p className="min-w-0 flex-1 basis-64 text-muted">Why it&apos;s here: &ldquo;{plan.why}&rdquo;</p>}
            {move && <MoveButtons schoolId={plan.id} name={plan.name} first={move.first} last={move.last} />}
            {!compact && (
              <Link href={`/plan/schools/${plan.id}`} className="font-semibold text-brand hover:underline">
                Timeline
              </Link>
            )}
            {guide && !compact && (
              <Link href={`/plan/guide?school=${plan.id}`} className="font-semibold text-brand hover:underline">
                Work on it with the guide
              </Link>
            )}
            {!compact && (
              <Link href={`/schools/${plan.id}`} className="font-medium text-brand hover:underline">
                School page
              </Link>
            )}
          </div>
        )}
        {STEP_PHASES.map((ph) => {
          const steps = plan.steps.filter((s) => s.phase === ph.key);
          if (!steps.length) return null;
          return (
            <section key={ph.key} className="mt-5">
              <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-accent">{ph.title}</h3>
              <ul className="divide-y divide-line">
                {steps.map((s) => (
                  <StepRow key={s.key} schoolId={plan.id} step={s} />
                ))}
              </ul>
            </section>
          );
        })}
        {others.length > 0 && (
          <section className="mt-5">
            <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-accent">Also on the list</h3>
            <ul className="mt-2 space-y-1.5 text-sm">
              {others.map((t) => (
                <li key={t.id} className="flex justify-between gap-3">
                  <span className="min-w-0">{t.title}</span>
                  <span className="shrink-0 text-muted">{t.dueDate ? shortDate(t.dueDate) : "no date"}</span>
                </li>
              ))}
            </ul>
            <Link href="/plan" className="mt-2 inline-block text-sm font-medium text-brand hover:underline">
              Change these by date
            </Link>
          </section>
        )}
        {plan.notes.length > 0 && (
          <section className="mt-5">
            <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-accent">Notes</h3>
            <ul className="mt-2 space-y-2 text-sm">
              {plan.notes.map((n) => (
                <li key={n.id}>
                  <p>{n.text}</p>
                  <p className="text-xs text-muted">
                    {n.by}, {shortDate(n.at.slice(0, 10))} · <RemoveNote schoolId={plan.id} noteId={n.id} />
                  </p>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </details>
  );
}
