import Link from "next/link";
import type { User } from "@/db/schema";
import type { FocusCandidate } from "@/lib/focus";
import { namesList } from "@/lib/scholarship-notices";
import { addFocusScholarship } from "@/app/(app)/focus-actions";
import { FocusAddButton } from "./focus-add-button";

type Focus = { key: string; title: string; why: string; href: string; doneAt: Date | null } | null;

/** For a "Decide on X" scholarship pick: who hears about it once it's on the board, and whether they have. */
export type ScholarshipPick = { notify: Pick<User, "name" | "role">[]; addedByMe: boolean; emailSent: boolean };

/**
 * "If you do nothing else today, do this." The first thing on Home. A scholarship to decide on gets
 * "Add to scholarships" (onto the board and the game plan, and the family gets an email); anything
 * else links to where it gets done. There's no Done here: the card turns done when the thing does.
 */
export function FocusCard({ focus, next, streak, scholarship }: { focus: Focus; next: FocusCandidate[]; streak: number; scholarship?: ScholarshipPick | null }) {
  if (!focus) {
    return (
      <div className="rounded-2xl border border-line bg-surface p-6">
        <p className="text-xs font-semibold uppercase tracking-widest text-good">Today</p>
        <p className="mt-1 font-display text-2xl font-bold tracking-tight">Nothing urgent. Enjoy the day. 🌤️</p>
      </div>
    );
  }
  const done = !!focus.doneAt;
  const who = scholarship ? namesList(scholarship.notify) : "";
  const many = (scholarship?.notify.length ?? 0) > 1;
  const doneNote =
    scholarship?.addedByMe
      ? `It's on the scholarship board and the game plan.${who ? (scholarship.emailSent ? ` ${who} got an email about it.` : ` ${who} ${many ? "get" : "gets"} an email about it in a couple of minutes.`) : ""}`
      : "Nice. That's the most valuable thing you could have done today.";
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
      <p className="relative mt-2 max-w-2xl text-sm text-muted">{done ? doneNote : focus.why}</p>
      {!done ? (
        scholarship ? (
          <div className="relative mt-5">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <form action={addFocusScholarship}>
                <FocusAddButton />
              </form>
              <Link href={focus.href} className="text-sm font-semibold text-brand hover:underline">
                See the details first
              </Link>
            </div>
            <p className="mt-2 text-xs text-muted">
              Goes on the scholarship board and the game plan{who ? `, and ${who} ${many ? "get" : "gets"} an email about it` : ""}.
            </p>
          </div>
        ) : (
          <div className="relative mt-5 flex flex-wrap items-center gap-x-4 gap-y-2">
            <Link href={focus.href} className="rounded-lg bg-brand px-4 py-2.5 text-sm font-semibold text-brand-ink">
              Go do it →
            </Link>
            {focus.key.startsWith("task:") && <p className="text-xs text-muted">Check it off when it&apos;s done, and this card follows.</p>}
          </div>
        )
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
