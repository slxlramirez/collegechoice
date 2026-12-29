import Link from "next/link";
import type { Role } from "@/db/schema";
import { PHASE_LABEL, type Rock, type RockPhase } from "@/lib/big-rocks";
import { URGENCY_STYLE, type Urgency } from "@/lib/urgency";
import { DateTile } from "./brand";

// The chip borrows the date scale's colors (brand guide: always with a word, never color alone).
const PHASE_TONE: Record<RockPhase, Urgency> = { late: "overdue", news: "overdue", now: "week", soon: "month", ahead: "later", undated: "none" };
const COUNT = ["", "One", "Two", "Three"];

function ownerWords(owner: Rock["owner"], role: Role): string {
  if (owner === "both") return "Both of you";
  if (owner === role) return "Yours";
  return owner === "parent" ? "A parent's" : "The student's";
}

/**
 * Home, right under today's one thing: the three biggest rocks ahead of the family, weighed by what
 * they cost to miss (lib/big-rocks.ts), each with when to begin and why it's on the list.
 */
export function BigRocks({ rocks, role }: { rocks: Rock[]; role: Role }) {
  if (!rocks.length) return null;
  return (
    <section>
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-display text-2xl font-bold tracking-tight">{COUNT[rocks.length] ?? rocks.length} to watch</h2>
        <p className="text-sm text-muted">The big ones coming, by what they cost to miss. Not just what&apos;s due next.</p>
      </div>
      <ol className="grid gap-4 lg:grid-cols-3">
        {rocks.map((r) => (
          <li key={r.theme} className="flex">
            <Link href={r.href} className="flex w-full flex-col rounded-2xl border border-line bg-surface p-5 transition hover:border-brand/50">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-semibold ${URGENCY_STYLE[PHASE_TONE[r.phase]].soft}`}>{PHASE_LABEL[r.phase]}</span>
                  <h3 className="mt-2 font-display text-xl font-bold leading-snug tracking-tight">{r.title}</h3>
                </div>
                {r.phase !== "news" && <DateTile date={r.lead.due} />}
              </div>
              <p className="mt-2 text-sm">{r.when}</p>
              {r.also && <p className="mt-1 text-sm text-muted">{r.also}</p>}
              {r.why && <p className="mt-3 border-t border-line pt-3 text-sm text-muted">{r.why}</p>}
              <p className="mt-auto flex items-center justify-between gap-2 pt-4 text-xs text-muted">
                <span>{ownerWords(r.owner, role)}</span>
                <span className="font-semibold text-brand">Open →</span>
              </p>
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}
