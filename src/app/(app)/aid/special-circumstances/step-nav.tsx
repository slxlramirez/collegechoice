"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export type Step = { href: string; also?: string; label: string; note: string; done: boolean; state?: "waiting" | "attention" }; // waiting: on a review, not on them

/** The steps across the top of Special circumstances, each with where it stands. */
export function StepNav({ steps }: { steps: Step[] }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Steps" className="grid gap-2 sm:grid-cols-3 xl:grid-cols-6">
      {steps.map((s, i) => {
        const active = pathname.startsWith(s.href) || Boolean(s.also && pathname.startsWith(s.also));
        return (
          <Link
            key={s.href}
            href={s.href}
            aria-current={active ? "step" : undefined}
            className={`rounded-xl border px-3 py-2.5 transition ${active ? "border-brand bg-brand-soft/50" : "border-line bg-surface hover:border-brand/40"}`}
          >
            <span className="flex items-center gap-2 text-sm font-semibold">
              <span
                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${s.done ? "bg-good text-white" : s.state ? "bg-accent text-surface" : active ? "bg-brand text-brand-ink" : "bg-paper text-muted"}`}
              >
                {s.done ? "✓" : s.state === "waiting" ? "…" : s.state === "attention" ? "!" : i + 1}
              </span>
              {s.label}
            </span>
            <span className={`mt-0.5 block pl-7 text-xs ${s.state && !s.done ? "font-semibold text-accent" : "text-muted"}`}>{s.note}</span>
          </Link>
        );
      })}
    </nav>
  );
}
