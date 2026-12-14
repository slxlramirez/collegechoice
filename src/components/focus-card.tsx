import Link from "next/link";
import type { FocusCandidate } from "@/lib/focus";
import { completeFocus } from "@/app/(app)/focus-actions";

type Focus = { title: string; why: string; href: string; doneAt: Date | null } | null;

/** "If you do nothing else today, do this." The first thing on Home. */
export function FocusCard({ focus, next, streak }: { focus: Focus; next: FocusCandidate[]; streak: number }) {
  if (!focus) {
    return (
      <div className="rounded-2xl border border-line bg-surface p-6">
        <p className="text-xs font-semibold uppercase tracking-widest text-good">Today</p>
        <p className="mt-1 font-display text-2xl font-bold tracking-tight">Nothing urgent. Enjoy the day. 🌤️</p>
      </div>
    );
  }
  const done = !!focus.doneAt;
  return (
    <div className={`relative overflow-hidden rounded-2xl border p-6 sm:p-7 ${done ? "border-good/50 bg-good-soft/40" : "border-brand/50 bg-surface"}`}>
      <div aria-hidden className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-brand/10 blur-2xl" />
      <div className="relative flex flex-wrap items-center justify-between gap-2">
        <p className={`text-xs font-semibold uppercase tracking-widest ${done ? "text-good" : "text-accent"}`}>
          {done ? "Done for today" : "If you do nothing else today, do this"}
        </p>
        {streak > 0 && (
          <span className="rounded-full bg-accent-soft px-2.5 py-0.5 text-xs font-semibold text-accent" title="Days in a row you did your one thing">
            🔥 {streak}-day streak
          </span>
        )}
      </div>
      <p className={`relative mt-2 font-display text-2xl font-bold leading-snug tracking-tight sm:text-3xl ${done ? "text-muted line-through decoration-good/60" : ""}`}>{focus.title}</p>
      <p className="relative mt-2 max-w-2xl text-sm text-muted">{done ? "Nice. That's the most valuable thing you could have done today." : focus.why}</p>
      {!done ? (
        <div className="relative mt-5 flex flex-wrap items-center gap-3">
          <Link href={focus.href} className="rounded-lg bg-brand px-4 py-2.5 text-sm font-semibold text-brand-ink">
            Go do it →
          </Link>
          <form action={completeFocus}>
            <button type="submit" className="rounded-lg border border-line bg-surface px-4 py-2.5 text-sm font-semibold hover:border-good hover:text-good">
              ✓ Done
            </button>
          </form>
        </div>
      ) : (
        next.length > 0 && (
          <div className="relative mt-4">
            <p className="text-sm font-medium">Got energy left? Next up:</p>
            <ul className="mt-2 space-y-1.5">
              {next.map((n) => (
                <li key={n.key}>
                  <Link href={n.href} className="text-sm text-brand hover:underline">
                    {n.title} →
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )
      )}
    </div>
  );
}
