"use client";

import { useEffect, useState, useTransition } from "react";
import type { Scholarship } from "@/db/schema";
import { DATE_STATUS_LABEL, isMine, type VetItem } from "@/lib/scholarship-check-schema";
import { confirmScholarshipDate, saveScholarshipNotes, setVetItem } from "./actions";

// Pieces both scholarship tables use: the "Going for" grid and the list of everything found.

export type Row = Pick<
  Scholarship,
  | "id" | "name" | "provider" | "url" | "amountText" | "amountMin" | "amountMax" | "renewable" | "deadline" | "deadlineNote"
  | "level" | "region" | "eligibility" | "requirements" | "meritBased" | "needBased" | "fields" | "restrictions"
  | "status" | "fit" | "fitReason" | "wonAnnualAmount" | "wonYears" | "notes"
  | "dateStatus" | "dateSourceUrl" | "dateCheckedAt" | "vetting"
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

const DATE_STATUS_CLS = { unchecked: "text-muted", confirmed: "text-good", estimated: "text-accent", unknown: "text-accent" } as const;

/** Under the due date: whether that date is locked down. Quiet for rows nobody has checked unless `always`. */
export function DateStatusNote({ r, always }: { r: Row; always?: boolean }) {
  if (r.dateStatus === "unchecked" && !always) return null;
  return (
    <span className={`block whitespace-nowrap text-xs ${DATE_STATUS_CLS[r.dateStatus]}`}>
      {r.dateStatus === "confirmed" ? "✓ " : ""}
      {DATE_STATUS_LABEL[r.dateStatus]}
    </span>
  );
}

/** "2 to check": open checklist items on a scholarship. */
export function VetChip({ r }: { r: Row }) {
  const open = r.vetting.filter((v) => !v.done).length;
  if (!open) return null;
  return <span className="whitespace-nowrap rounded-full bg-accent-soft px-2 py-0.5 text-xs font-medium text-accent">{open} to check</span>;
}

export const WHO_LABEL = { parent: "Parent", student: "Student", either: "Either of you" } as const;

/** One checklist item with its box. `name` adds which scholarship it's for (the card at the top). */
export function VetLine({ r, item, role, showName }: { r: Row; item: VetItem; role: string; showName?: boolean }) {
  const [pending, start] = useTransition();
  return (
    <li className="flex items-start gap-2">
      <input
        type="checkbox"
        checked={item.done}
        disabled={pending}
        onChange={(e) => {
          const done = e.target.checked;
          start(async () => void (await setVetItem(r.id, item.id, done)));
        }}
        aria-label={item.text}
        className="mt-1"
      />
      <span>
        <span className={item.done ? "text-muted line-through" : ""}>{item.text}</span>{" "}
        <span className={`whitespace-nowrap text-xs ${isMine(item, role) && !item.done ? "font-semibold text-accent" : "text-muted"}`}>
          · {item.done ? `${item.doneBy || "Someone"} checked` : WHO_LABEL[item.who]}
        </span>
        {showName && (
          <a href={`#s-${r.id}`} className="ml-1 whitespace-nowrap text-xs text-brand hover:underline">
            {r.name}
          </a>
        )}
      </span>
    </li>
  );
}

/** Where the date stands, the page it came from, and a way for the family to lock it themselves. */
function DateCheck({ r }: { r: Row }) {
  const [date, setDate] = useState(r.deadline ?? "");
  const [err, setErr] = useState("");
  const [pending, start] = useTransition();
  const checked = r.dateCheckedAt ? new Date(r.dateCheckedAt).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "";
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <span className={`font-medium ${DATE_STATUS_CLS[r.dateStatus]}`}>{DATE_STATUS_LABEL[r.dateStatus]}</span>
      {checked && <span className="text-xs text-muted">checked {checked}</span>}
      {r.dateSourceUrl && (
        <a href={r.dateSourceUrl} target="_blank" rel="noopener noreferrer" className="text-xs text-brand hover:underline">
          where the date came from ↗
        </a>
      )}
      {r.dateStatus !== "confirmed" && !["submitted", "won", "not_selected"].includes(r.status) && (
        <span className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-muted">Seen it on the official page?</span>
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} aria-label={`Confirmed deadline for ${r.name}`} className="rounded-md border border-line bg-surface px-2 py-1" />
          <button
            type="button"
            disabled={pending || !date}
            onClick={() => start(async () => setErr((await confirmScholarshipDate(r.id, date)).error ?? ""))}
            className="rounded-md border border-brand/50 px-2 py-1 font-semibold text-brand hover:bg-brand hover:text-brand-ink disabled:opacity-50"
          >
            {pending ? "Saving…" : "Lock this date"}
          </button>
          {err && <span className="text-danger">{err}</span>}
        </span>
      )}
    </div>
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
export function Details({ r, colSpan, role }: { r: Row; colSpan: number; role: string }) {
  const [, start] = useTransition();
  return (
    <tr className="bg-paper/40">
      <td colSpan={colSpan} className="space-y-2 px-4 py-3 text-sm">
        {r.vetting.length > 0 && (
          <div className="rounded-lg border border-accent/40 bg-accent-soft/50 px-3 py-2">
            <p className="font-medium">Check before applying</p>
            <ul className="mt-1 space-y-1">
              {r.vetting.map((v) => (
                <VetLine key={v.id} r={r} item={v} role={role} />
              ))}
            </ul>
          </div>
        )}
        <DateCheck r={r} />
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
