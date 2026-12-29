"use client";

import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import type { Scholarship } from "@/db/schema";
import { DATE_STATUS_LABEL, docFor, isMine, stepDone, type VetItem } from "@/lib/scholarship-check-schema";
import type { HelperView } from "@/lib/scholarship-helper-schema";
import { ApplicationHelper } from "./helper";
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
  /** The application helper (helper.tsx): only for scholarships the family is going for. */
  helper: HelperView | null;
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

/** "2 steps left": open steps on a scholarship. */
export function VetChip({ r, docs }: { r: Row; docs: SharedDoc[] }) {
  const open = r.vetting.filter((v) => !stepDone(v, r, docs)).length;
  if (!open) return null;
  return (
    <span className="whitespace-nowrap rounded-full bg-accent-soft px-2 py-0.5 text-xs font-medium text-accent">
      {open} {open === 1 ? "step" : "steps"} left
    </span>
  );
}

/** A document a parent shared for scholarship applications (details only). */
export type SharedDoc = { id: string; docType: string; title: string; filename: string };

export const WHO_LABEL = { parent: "Parent", student: "Student", either: "Either of you" } as const;
export const DOCUMENTS_HREF = "/aid/special-circumstances/packets#documents";

/**
 * One step toward applying. Where the app can see the work itself (a shared document, a locked
 * date) the step shows what it found and the way to get there; otherwise there's a Done button.
 * `inRow` is the copy inside the scholarship's own row, where the date box is right below.
 */
export function Step({ r, item, role, docs, inRow }: { r: Row; item: VetItem; role: string; docs: SharedDoc[]; inRow?: boolean }) {
  const [pending, start] = useTransition();
  const done = stepDone(item, r, docs);
  const mine = isMine(item, role);
  const doc = docFor(item, docs);
  const set = (to: boolean) => start(async () => void (await setVetItem(r.id, item.id, to)));
  const link = "whitespace-nowrap font-semibold text-brand hover:underline";

  let action: React.ReactNode;
  if (doc) {
    action = (
      <a href={`/scholarships/documents/${doc.id}`} className={link}>
        On file · download
      </a>
    );
  } else if (item.auto?.startsWith("doc:")) {
    action =
      role === "student" ? (
        <span className="whitespace-nowrap text-muted">Waiting on a parent</span>
      ) : (
        <Link href={DOCUMENTS_HREF} className={link}>
          Add and share it →
        </Link>
      );
  } else if (item.auto === "date") {
    action = done ? (
      <span className="whitespace-nowrap text-good">Date locked</span>
    ) : inRow ? (
      <span className="whitespace-nowrap text-muted">Lock the date below</span>
    ) : (
      <a href={`#s-${r.id}`} className={link}>
        Lock the date →
      </a>
    );
  } else if (done) {
    action = (
      <span className="whitespace-nowrap text-muted">
        {item.doneBy || "Someone"} did this ·{" "}
        <button type="button" disabled={pending} onClick={() => set(false)} className="hover:text-ink hover:underline">
          undo
        </button>
      </span>
    );
  } else {
    action = (
      <button
        type="button"
        disabled={pending}
        onClick={() => set(true)}
        className={`whitespace-nowrap rounded-md border px-2 py-0.5 font-semibold transition disabled:opacity-50 ${mine ? "border-brand/50 text-brand hover:bg-brand hover:text-brand-ink" : "border-line text-muted hover:text-ink"}`}
      >
        {pending ? "Saving…" : "Done"}
      </button>
    );
  }

  return (
    <li className="flex items-start gap-2.5">
      <span
        aria-hidden
        className={`mt-1.5 inline-block h-2 w-2 shrink-0 rounded-full ${done ? "bg-good" : mine ? "bg-accent" : "border border-muted/60"}`}
      />
      <span className="min-w-0 flex-1">
        <span className={done ? "text-muted" : ""}>{item.text}</span>
        <span className="ml-1.5 whitespace-nowrap text-xs text-muted">{WHO_LABEL[item.who]}</span>
      </span>
      <span className="shrink-0 text-xs">{action}</span>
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
export function Details({ r, colSpan, role, docs, student = "the student" }: { r: Row; colSpan: number; role: string; docs: SharedDoc[]; student?: string }) {
  const [, start] = useTransition();
  return (
    <tr className="bg-paper/40">
      <td colSpan={colSpan} className="space-y-2 px-4 py-3 text-sm">
        {r.vetting.length > 0 && (
          <div className="rounded-xl border border-line bg-surface px-3 py-2.5">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">Before applying</p>
            <ul className="mt-1.5 space-y-1.5">
              {r.vetting.map((v) => (
                <Step key={v.id} r={r} item={v} role={role} docs={docs} inRow />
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
        {r.helper && <ApplicationHelper id={r.id} name={r.name} helper={r.helper} role={role} student={student} />}
      </td>
    </tr>
  );
}

/** Opens the row a link points at (#s-<id>, from today's one thing or the game plan). */
export function useOpenFromHash(ids: string[], open: (id: string) => void) {
  useEffect(() => {
    const go = () => {
      const id = window.location.hash.replace(/^#s-/, "");
      if (!id || !ids.includes(id)) return;
      open(id);
      requestAnimationFrame(() => document.getElementById(`s-${id}`)?.scrollIntoView({ block: "center" }));
    };
    go();
    window.addEventListener("hashchange", go);
    return () => window.removeEventListener("hashchange", go);
    // the ids only matter as they were on first load
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}
