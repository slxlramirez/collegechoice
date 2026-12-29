"use client";

import { Fragment, useMemo, useState, useTransition } from "react";
import type { ScholarshipStatus } from "@/db/enums";
import { daysFromToday } from "@/lib/format";
import { DISMISSED, SCHOLARSHIP_LABEL } from "@/lib/scholarship-status";
import { recheckMatches, setScholarshipStatus } from "./actions";
import { DueChip } from "@/components/brand";
import { DateStatusNote, Details, FitChip, amountValue, useOpenFromHash, type Row, type SharedDoc } from "./shared";

// Everything research found that the family isn't tracking yet. "+ Track" moves one up into the
// "Going for" grid (and onto the game plan); "Skip" sets it aside.

const FIT_RANK = { strong: 0, possible: 1, unknown: 2, unlikely: 3 } as const;
type Sort = "fit" | "deadline" | "amount" | "name";

export function ScholarshipList({ rows, found, meritDefault, aiOn, role, docs }: { rows: Row[]; found: number; meritDefault: boolean; aiOn: boolean; role: string; docs: SharedDoc[] }) {
  const [q, setQ] = useState("");
  const [meritOnly, setMeritOnly] = useState(meritDefault);
  const [show, setShow] = useState<"open" | "all" | "closed">("open");
  const [level, setLevel] = useState("");
  const [sort, setSort] = useState<Sort>("fit");
  const [open, setOpen] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState("");
  useOpenFromHash(
    rows.map((r) => r.id),
    setOpen,
  );

  const shown = useMemo(() => {
    const term = q.trim().toLowerCase();
    const list = rows.filter((r) => {
      if (term && !`${r.name} ${r.provider} ${r.eligibility} ${r.fields.join(" ")}`.toLowerCase().includes(term)) return false;
      if (meritOnly && r.needBased && !r.meritBased) return false;
      if (level && r.level !== level) return false;
      const closed = DISMISSED.includes(r.status) || (!!r.deadline && daysFromToday(r.deadline) < 0);
      if (show === "open") return !closed;
      if (show === "closed") return closed;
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

  const strongNew = rows.filter((r) => r.fit === "strong" && r.status === "new" && !(r.deadline && daysFromToday(r.deadline) < 0)).length;

  function move(r: Row, status: ScholarshipStatus) {
    setBusy(r.id);
    start(async () => {
      const res = await setScholarshipStatus(r.id, status);
      setBusy(null);
      setMsg(
        !res.ok
          ? (res.error ?? "")
          : status === "interested"
            ? `${r.name} moved up to "Going for", and "Apply: ${r.name}" is on the game plan.${res.notified ? ` ${res.notified} will get an email about it in a couple of minutes.` : ""}`
            : status === "skipped"
              ? `Skipped ${r.name}. Find it under "Skipped or closed".`
              : "",
      );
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
          <option value="closed">Skipped or closed</option>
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
        {strongNew > 0 && <span className="text-muted">{strongNew} strong fits still to decide on</span>}
        {aiOn && (
          <button
            type="button"
            disabled={pending}
            onClick={() => start(async () => setMsg(`Re-checked ${(await recheckMatches()).checked} against the profile.`))}
            className="text-brand hover:underline"
          >
            {pending && !busy ? "Checking…" : "Re-check fits"}
          </button>
        )}
        {msg && <span className="text-good">{msg}</span>}
      </div>

      <div className="overflow-x-auto rounded-2xl border border-line bg-surface">
        <table className="w-full min-w-[820px] text-left text-sm">
          <thead className="border-b border-line text-muted">
            <tr>
              <th className="w-24 px-3 py-2.5 font-medium">Track</th>
              <th className="px-3 py-2.5 font-medium">Fit</th>
              <th className="px-3 py-2.5 font-medium">Scholarship</th>
              <th className="px-3 py-2.5 text-right font-medium">Amount</th>
              <th className="px-3 py-2.5 font-medium">Deadline</th>
              <th className="px-3 py-2.5 font-medium">Where</th>
              <th className="w-20 px-3 py-2.5" aria-label="Skip" />
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {shown.map((r) => {
              const dismissed = DISMISSED.includes(r.status);
              const passed = !!r.deadline && daysFromToday(r.deadline) < 0;
              return (
                <Fragment key={r.id}>
                  <tr id={`s-${r.id}`} className={`cursor-pointer scroll-mt-24 hover:bg-paper/60 ${dismissed || passed ? "text-muted" : ""}`} onClick={() => setOpen(open === r.id ? null : r.id)}>
                    <td className="px-3 py-2" onClick={(e) => e.stopPropagation()}>
                      {!dismissed && !passed && (
                        <button
                          type="button"
                          disabled={pending}
                          onClick={() => move(r, "interested")}
                          title="Going for it: move it up and put it on the game plan"
                          className="whitespace-nowrap rounded-lg border border-brand/50 px-2.5 py-1 text-xs font-semibold text-brand transition hover:bg-brand hover:text-brand-ink disabled:opacity-50"
                        >
                          {busy === r.id ? "Adding…" : "+ Track"}
                        </button>
                      )}
                    </td>
                    <td className="px-3 py-2">
                      <FitChip r={r} />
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
                      {r.deadline ? <DueChip date={r.deadline} /> : <span className="text-xs text-muted">{r.deadlineNote ? "see notes" : "—"}</span>}
                      <DateStatusNote r={r} />
                    </td>
                    <td className="px-3 py-2 text-xs text-muted">{r.region}</td>
                    <td className="px-3 py-2 text-right" onClick={(e) => e.stopPropagation()}>
                      {dismissed ? (
                        <span className="whitespace-nowrap text-xs">
                          {SCHOLARSHIP_LABEL[r.status]} ·{" "}
                          <button type="button" disabled={pending} onClick={() => move(r, "new")} className="text-brand hover:underline">
                            Restore
                          </button>
                        </span>
                      ) : (
                        !passed && (
                          <button
                            type="button"
                            disabled={pending}
                            onClick={() => move(r, "skipped")}
                            title="Not for us: set it aside"
                            className="rounded-md px-2 py-1 text-xs text-muted hover:bg-paper hover:text-ink"
                          >
                            Skip
                          </button>
                        )
                      )}
                    </td>
                  </tr>
                  {open === r.id && <Details r={r} colSpan={7} role={role} docs={docs} />}
                </Fragment>
              );
            })}
            {shown.length === 0 && (
              <tr>
                <td colSpan={7} className="px-3 py-8 text-center text-muted">
                  {rows.length ? "Nothing matches those filters." : found ? "You're tracking every one we found." : "The scholarship search is still running. They'll show up here."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
