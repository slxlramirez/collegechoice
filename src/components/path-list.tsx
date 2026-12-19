import Link from "next/link";
import type { PathStep } from "@/lib/parent-path";

/** The parent's path (src/lib/parent-path.ts): numbered steps that check themselves off. */
export function PathList({ steps }: { steps: PathStep[] }) {
  return (
    <ol className="divide-y divide-line rounded-2xl border border-line bg-surface">
      {steps.map((s, i) => (
        <li key={s.key}>
          <Link href={s.href} className="flex items-start gap-4 px-5 py-4 transition hover:bg-paper">
            <span
              className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold ${s.done ? "bg-good-soft text-good" : "border border-line bg-paper font-display"}`}
              aria-label={s.done ? "Done" : `Step ${i + 1}`}
            >
              {s.done ? "✓" : i + 1}
            </span>
            <span className="min-w-0 flex-1">
              <span className={`block font-semibold ${s.done ? "text-muted line-through decoration-1" : ""}`}>{s.title}</span>
              <span className="block text-sm text-muted">{s.note ? <span className="font-medium text-accent">{s.note}. </span> : null}{s.why}</span>
            </span>
            <span className="mt-1 text-muted" aria-hidden>
              →
            </span>
          </Link>
        </li>
      ))}
    </ol>
  );
}
