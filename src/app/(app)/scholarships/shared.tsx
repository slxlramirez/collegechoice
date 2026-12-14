"use client";

import { useEffect, useTransition } from "react";
import type { Scholarship } from "@/db/schema";
import { saveScholarshipNotes } from "./actions";

// Pieces both scholarship tables use: the "Going for" grid and the list of everything found.

export type Row = Pick<
  Scholarship,
  | "id" | "name" | "provider" | "url" | "amountText" | "amountMin" | "amountMax" | "renewable" | "deadline" | "deadlineNote"
  | "level" | "region" | "eligibility" | "requirements" | "meritBased" | "needBased" | "fields" | "restrictions"
  | "status" | "fit" | "fitReason" | "wonAnnualAmount" | "wonYears" | "notes"
> & {
  /** Its "Apply" to-do on the game plan, if it has one. */
  task: { done: boolean } | null;
};

export const FIT_STYLE = {
  strong: { label: "Strong fit", cls: "bg-good-soft text-good" },
  possible: { label: "Possible", cls: "bg-accent-soft text-accent" },
  unlikely: { label: "Unlikely", cls: "bg-paper text-muted" },
  unknown: { label: "—", cls: "text-muted" },
} as const;

export function FitChip({ r }: { r: Row }) {
  return (
    <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${FIT_STYLE[r.fit].cls}`} title={r.fitReason}>
      {FIT_STYLE[r.fit].label}
    </span>
  );
}

export const amountValue = (r: Row) => r.amountMax ?? r.amountMin ?? 0;

/** Asks for the yearly amount and years when a scholarship is won. Undefined = they cancelled. */
export function askWon(r: Row): { annualAmount: number; years: number } | undefined {
  const amt = Number(prompt(`Congrats! How much per year is ${r.name}? (dollars)`, String(r.amountMin ?? ""))?.replace(/[$,\s]/g, ""));
  if (!amt) return;
  const yrs = Number(prompt("For how many years? (1 if it's one-time)", r.renewable ? "4" : "1"));
  if (!yrs) return;
  return { annualAmount: amt, years: yrs };
}

/** The expanded row: who can apply, what it needs, the official page and the family's notes. */
export function Details({ r, colSpan }: { r: Row; colSpan: number }) {
  const [, start] = useTransition();
  return (
    <tr className="bg-paper/40">
      <td colSpan={colSpan} className="space-y-2 px-4 py-3 text-sm">
        {r.fitReason && (
          <p>
            <span className="font-medium">Fit:</span> {r.fitReason}
          </p>
        )}
        <p>
          <span className="font-medium">Who can apply:</span> {r.eligibility}
        </p>
        {r.restrictions.length > 0 && (
          <p>
            <span className="font-medium">Limits:</span> {r.restrictions.join("; ")}
          </p>
        )}
        {r.requirements.length > 0 && (
          <p>
            <span className="font-medium">You&apos;ll need:</span> {r.requirements.join(", ")}
          </p>
        )}
        {r.deadlineNote && (
          <p>
            <span className="font-medium">Deadline:</span> {r.deadlineNote}
          </p>
        )}
        <p className="flex flex-wrap gap-4">
          <a href={r.url} target="_blank" rel="noopener noreferrer" className="font-medium text-brand hover:underline">
            Official page ↗
          </a>
          <span className="text-muted">
            {r.fields.join(", ")}
            {r.renewable ? " · renewable" : ""}
          </span>
        </p>
        <textarea
          defaultValue={r.notes}
          maxLength={2000}
          rows={2}
          placeholder="Notes (essay prompt, who's writing the rec letter…)"
          onBlur={(e) => e.target.value !== r.notes && start(() => saveScholarshipNotes(r.id, e.target.value))}
          className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm outline-none focus:border-brand"
        />
      </td>
    </tr>
  );
}

/** Opens the row a link points at (#s-<id>, from today's one thing or the game plan). */
export function useOpenFromHash(ids: string[], open: (id: string) => void) {
  useEffect(() => {
    const id = window.location.hash.replace(/^#s-/, "");
    if (!id || !ids.includes(id)) return;
    open(id);
    requestAnimationFrame(() => document.getElementById(`s-${id}`)?.scrollIntoView({ block: "center" }));
    // only on first load
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}
