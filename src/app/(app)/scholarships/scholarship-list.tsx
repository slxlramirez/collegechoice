"use client";

import { Fragment, useMemo, useState, useTransition } from "react";
import type { Scholarship } from "@/db/schema";
import type { ScholarshipStatus } from "@/db/enums";
import { daysFromToday, money, shortDate } from "@/lib/format";
import { recheckMatches, saveScholarshipNotes, setScholarshipStatus } from "./actions";

type Row = Pick<
  Scholarship,
  | "id" | "name" | "provider" | "url" | "amountText" | "amountMin" | "amountMax" | "renewable" | "deadline" | "deadlineNote"
  | "level" | "region" | "eligibility" | "requirements" | "meritBased" | "needBased" | "fields" | "restrictions"
  | "status" | "fit" | "fitReason" | "wonAnnualAmount" | "wonYears" | "notes"
>;

const STATUS: { key: ScholarshipStatus; label: string }[] = [
  { key: "new", label: "New" },
  { key: "interested", label: "Interested" },
  { key: "applying", label: "Applying" },
  { key: "submitted", label: "Submitted" },
  { key: "won", label: "Won 🎉" },
  { key: "not_selected", label: "Not selected" },
  { key: "not_eligible", label: "Not eligible" },
  { key: "skipped", label: "Skip" },
];
const FIT_STYLE = {
  strong: { label: "Strong fit", cls: "bg-good-soft text-good" },
  possible: { label: "Possible", cls: "bg-accent-soft text-accent" },
  unlikely: { label: "Unlikely", cls: "bg-paper text-muted" },
  unknown: { label: "—", cls: "text-muted" },
} as const;
const FIT_RANK = { strong: 0, possible: 1, unknown: 2, unlikely: 3 } as const;
type Sort = "fit" | "deadline" | "amount" | "name";

function amountValue(r: Row) {
  return r.amountMax ?? r.amountMin ?? 0;
}

export function ScholarshipList({ rows, meritDefault, aiOn }: { rows: Row[]; meritDefault: boolean; aiOn: boolean }) {
  const [q, setQ] = useState("");
  const [meritOnly, setMeritOnly] = useState(meritDefault);
  const [show, setShow] = useState<"open" | "mine" | "all" | "closed">("open");
  const [level, setLevel] = useState("");
  const [sort, setSort] = useState<Sort>("fit");
  const [open, setOpen] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState("");

  const shown = useMemo(() => {
    const term = q.trim().toLowerCase();
    const list = rows.filter((r) => {
      if (term && !`${r.name} ${r.provider} ${r.eligibility} ${r.fields.join(" ")}`.toLowerCase().includes(term)) return false;
      if (meritOnly && r.needBased && !r.meritBased) return false;
      if (level && r.level !== level) return false;
      const closed = r.status === "not_eligible" || r.status === "skipped" || r.status === "not_selected";
      const passed = !!r.deadline && daysFromToday(r.deadline) < 0;
      if (show === "open") return !closed && r.status !== "won" && !passed;
      if (show === "mine") return ["interested", "applying", "submitted", "won"].includes(r.status);
      if (show === "closed") return closed || passed;
      return true;
    });
    list.sort((a, b) => {
      if (sort === "deadline") return (a.deadline ?? "9999").localeCompare(b.deadline ?? "9999");
      if (sort === "amount") return amountValue(b) - amountValue(a);
      if (sort === "name") return a.name.localeCompare(b.name);
      return FIT_RANK[a.fit] - FIT_RANK[b.fit] || (a.deadline ?? "9999").localeCompare(b.deadline ?? "9999");
    });
    return list;
  }, [rows, q, meritOnly, show, level, sort]);

  const won = rows.filter((r) => r.status === "won").reduce((t, r) => t + (r.wonAnnualAmount ?? 0), 0);
  const counts = { strong: rows.filter((r) => r.fit === "strong" && r.status === "new").length };

  function changeStatus(r: Row, status: ScholarshipStatus) {
    let wonArgs: { annualAmount: number; years: number } | undefined;
    if (status === "won") {
      const amt = Number(prompt(`Congrats! How much per year is ${r.name}? (dollars)`, String(r.amountMin ?? ""))?.replace(/[$,\s]/g, ""));
      if (!amt) return;
      const yrs = Number(prompt("For how many years? (1 if it's one-time)", r.renewable ? "4" : "1"));
      if (!yrs) return;
      wonArgs = { annualAmount: amt, years: yrs };
    }
    start(async () => {
      const res = await setScholarshipStatus(r.id, status, wonArgs);
      setMsg(res.ok ? (status === "applying" ? `Added "Apply: ${r.name}" to the game plan.` : "") : (res.error ?? ""));
    });
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search (engineering, robotics, Bexar…)"
          aria-label="Search scholarships"
          className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm outline-none focus:border-brand sm:w-72"
        />
        <select value={show} onChange={(e) => setShow(e.target.value as typeof show)} aria-label="Show" className="rounded-lg border border-line bg-surface px-3 py-2 text-sm">
          <option value="open">Open to apply</option>
          <option value="mine">On our list</option>
          <option value="closed">Closed / skipped</option>
          <option value="all">Everything</option>
        </select>
        <select value={level} onChange={(e) => setLevel(e.target.value)} aria-label="Level" className="rounded-lg border border-line bg-surface px-3 py-2 text-sm">
          <option value="">Local to national</option>
          <option value="local">Local</option>
          <option value="county">County</option>
          <option value="state">Texas</option>
          <option value="national">National</option>
          <option value="school">College-specific</option>
        </select>
        <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label="Sort" className="rounded-lg border border-line bg-surface px-3 py-2 text-sm">
          <option value="fit">Best fit first</option>
          <option value="deadline">Soonest deadline</option>
          <option value="amount">Biggest first</option>
          <option value="name">A–Z</option>
        </select>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={meritOnly} onChange={(e) => setMeritOnly(e.target.checked)} /> Merit only
        </label>
        <span className="ml-auto text-sm text-muted">
          {shown.length} of {rows.length}
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-3 text-sm">
        {won > 0 && <span className="rounded-full bg-good-soft px-3 py-1 font-medium text-good">Won so far: {money(won)}/yr, closing the gap at every school</span>}
        {counts.strong > 0 && <span className="text-muted">{counts.strong} strong fits not looked at yet</span>}
        {aiOn && (
          <button
            type="button"
            disabled={pending}
            onClick={() => start(async () => setMsg(`Re-checked ${(await recheckMatches()).checked} against the profile.`))}
            className="text-brand hover:underline"
          >
            {pending ? "Checking…" : "Re-check fits"}
          </button>
        )}
        {msg && <span className="text-good">{msg}</span>}
      </div>

      <div className="overflow-x-auto rounded-2xl border border-line bg-surface">
        <table className="w-full min-w-[820px] text-left text-sm">
          <thead className="border-b border-line text-muted">
            <tr>
              <th className="px-3 py-2.5 font-medium">Fit</th>
              <th className="px-3 py-2.5 font-medium">Scholarship</th>
              <th className="px-3 py-2.5 text-right font-medium">Amount</th>
              <th className="px-3 py-2.5 font-medium">Deadline</th>
              <th className="px-3 py-2.5 font-medium">Where</th>
              <th className="px-3 py-2.5 font-medium">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {shown.map((r) => {
              const d = r.deadline ? daysFromToday(r.deadline) : null;
              return (
                <Fragment key={r.id}>
                  <tr className="cursor-pointer hover:bg-paper/60" onClick={() => setOpen(open === r.id ? null : r.id)}>
                    <td className="px-3 py-2">
                      <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${FIT_STYLE[r.fit].cls}`} title={r.fitReason}>
                        {FIT_STYLE[r.fit].label}
                      </span>
                    </td>
                    <td className="px-3 py-2">
                      <p className="font-medium">{r.name}</p>
                      <p className="text-xs text-muted">
                        {r.provider}
                        {r.needBased && !r.meritBased && <span className="ml-1 text-accent">· need-based</span>}
                      </p>
                    </td>
                    <td className="px-3 py-2 text-right">{r.amountText || "—"}</td>
                    <td className="whitespace-nowrap px-3 py-2">
                      {r.deadline ? (
                        <span className={d! < 0 ? "text-muted line-through" : d! <= 21 ? "font-semibold text-accent" : ""}>{shortDate(r.deadline)}</span>
                      ) : (
                        <span className="text-xs text-muted">{r.deadlineNote ? "see notes" : "—"}</span>
                      )}
                    </td>
                    <td className="px-3 py-2 text-xs text-muted">{r.region}</td>
                    <td className="px-3 py-2" onClick={(e) => e.stopPropagation()}>
                      <select
                        value={r.status}
                        disabled={pending}
                        onChange={(e) => changeStatus(r, e.target.value as ScholarshipStatus)}
                        aria-label={`Status for ${r.name}`}
                        className={`rounded-lg border border-line bg-surface px-2 py-1 text-xs ${r.status === "won" ? "font-semibold text-good" : ""}`}
                      >
                        {STATUS.map((s) => (
                          <option key={s.key} value={s.key}>
                            {s.label}
                          </option>
                        ))}
                      </select>
                      {r.status === "won" && r.wonAnnualAmount && <p className="mt-0.5 text-xs text-good">{money(r.wonAnnualAmount)}/yr × {r.wonYears}</p>}
                    </td>
                  </tr>
                  {open === r.id && (
                    <tr className="bg-paper/40">
                      <td colSpan={6} className="space-y-2 px-4 py-3 text-sm">
                        {r.fitReason && <p><span className="font-medium">Fit:</span> {r.fitReason}</p>}
                        <p><span className="font-medium">Who can apply:</span> {r.eligibility}</p>
                        {r.restrictions.length > 0 && <p><span className="font-medium">Limits:</span> {r.restrictions.join("; ")}</p>}
                        {r.requirements.length > 0 && <p><span className="font-medium">You&apos;ll need:</span> {r.requirements.join(", ")}</p>}
                        {r.deadlineNote && <p><span className="font-medium">Deadline:</span> {r.deadlineNote}</p>}
                        <p className="flex flex-wrap gap-4">
                          <a href={r.url} target="_blank" rel="noopener noreferrer" className="font-medium text-brand hover:underline">Official page ↗</a>
                          <span className="text-muted">{r.fields.join(", ")}{r.renewable ? " · renewable" : ""}</span>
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
                  )}
                </Fragment>
              );
            })}
            {shown.length === 0 && (
              <tr>
                <td colSpan={6} className="px-3 py-8 text-center text-muted">
                  {rows.length ? "Nothing matches those filters." : "The scholarship search is still running. They'll show up here."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
