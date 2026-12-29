"use client";

import Link from "next/link";
import { Fragment, useMemo, useState, useTransition } from "react";
import type { ScholarshipStatus } from "@/db/enums";
import { money } from "@/lib/format";
import { IN_PROGRESS, SCHOLARSHIP_LABEL } from "@/lib/scholarship-status";
import { DueChip } from "@/components/brand";
import { setScholarshipStatus } from "./actions";
import { HelperChip } from "./helper";
import { DateStatusNote, Details, FitChip, VetChip, amountValue, askWon, useOpenFromHash, type Row, type SharedDoc } from "./shared";

// The scholarships the family is going for, like the Schools table: where each one stands, its
// deadline, and its "Apply" to-do on the game plan.

const STAGES: ScholarshipStatus[] = ["interested", "applying", "submitted", "won", "not_selected"];
const STAGE_STYLE: Partial<Record<ScholarshipStatus, string>> = {
  interested: "bg-paper text-ink",
  applying: "bg-accent-soft text-accent",
  submitted: "bg-brand-soft text-brand",
  won: "bg-good-soft text-good font-semibold",
  not_selected: "bg-paper text-muted",
};
const ORDER = (s: ScholarshipStatus) => STAGES.indexOf(s);

export function TrackedGrid({ rows, whose, role, docs, student }: { rows: Row[]; whose: string; role: string; docs: SharedDoc[]; student: string }) {
  const [open, setOpen] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState("");
  useOpenFromHash(
    rows.map((r) => r.id),
    setOpen,
  );

  const shown = useMemo(
    () =>
      [...rows].sort((a, b) => {
        const aOpen = IN_PROGRESS.includes(a.status) ? 0 : 1;
        const bOpen = IN_PROGRESS.includes(b.status) ? 0 : 1;
        return aOpen - bOpen || (aOpen === 0 ? (a.deadline ?? "9999").localeCompare(b.deadline ?? "9999") : ORDER(a.status) - ORDER(b.status)) || a.name.localeCompare(b.name);
      }),
    [rows],
  );

  const working = rows.filter((r) => IN_PROGRESS.includes(r.status));
  const submitted = rows.filter((r) => r.status === "submitted");
  const onTheLine = [...working, ...submitted].reduce((t, r) => t + amountValue(r), 0);
  const wonPerYear = rows.filter((r) => r.status === "won").reduce((t, r) => t + (r.wonAnnualAmount ?? 0), 0);
  const nextDue = working.map((r) => r.deadline).filter(Boolean).sort()[0];

  function move(r: Row, status: ScholarshipStatus) {
    let won: { annualAmount: number; years: number } | undefined;
    if (status === "won" && !(won = askWon(r))) return;
    if (status === "new" && !confirm(`Stop tracking ${r.name}? Its "Apply" to-do comes off the game plan.`)) return;
    start(async () => {
      const res = await setScholarshipStatus(r.id, status, won);
      setMsg(res.ok ? (status === "new" ? `${r.name} went back to the list below.` : "") : (res.error ?? ""));
    });
  }

  const tiles = [
    { label: "Working on", value: String(working.length), sub: nextDue ? <>next due <DueChip date={nextDue} /></> : "nothing due yet", tone: working.length ? "text-accent" : "text-muted/50" },
    { label: "On the line", value: onTheLine ? money(onTheLine) : "$0", sub: "up to, if every open one comes through", tone: onTheLine ? "" : "text-muted/50" },
    { label: "Submitted", value: String(submitted.length), sub: "waiting to hear", tone: submitted.length ? "text-brand" : "text-muted/50" },
    { label: "Won", value: wonPerYear ? `${money(wonPerYear)}/yr` : "$0", sub: "off the gap at every school", tone: wonPerYear ? "text-good" : "text-muted/50" },
  ];

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {tiles.map((t) => (
          <div key={t.label} className="rounded-2xl border border-line bg-surface p-4">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">{t.label}</p>
            <p className={`mt-1 font-display text-2xl font-bold tabular-nums sm:text-3xl ${t.tone}`}>{t.value}</p>
            <p className="mt-1 text-xs text-muted">{t.sub}</p>
          </div>
        ))}
      </div>

      {msg && <p className="text-sm text-good">{msg}</p>}

      <div className="overflow-x-auto rounded-2xl border border-line bg-surface">
        <table className="w-full min-w-[820px] text-left text-sm">
          <thead className="border-b border-line text-muted">
            <tr>
              <th className="px-3 py-2.5 font-medium">Scholarship</th>
              <th className="px-3 py-2.5 text-right font-medium">Amount</th>
              <th className="px-3 py-2.5 font-medium">Deadline</th>
              <th className="px-3 py-2.5 font-medium">Status</th>
              <th className="px-3 py-2.5 font-medium">Game plan</th>
              <th className="w-10 px-3 py-2.5" aria-label="Stop tracking" />
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {shown.map((r) => (
              <Fragment key={r.id}>
                <tr id={`s-${r.id}`} className={`cursor-pointer scroll-mt-24 hover:bg-paper/60 ${r.status === "not_selected" ? "opacity-60" : ""}`} onClick={() => setOpen(open === r.id ? null : r.id)}>
                  <td className="px-3 py-2.5">
                    <p className="font-medium">{r.name}</p>
                    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
                      <span>{r.provider}</span>
                      <FitChip r={r} />
                      {IN_PROGRESS.includes(r.status) && <VetChip r={r} docs={docs} />}
                      {IN_PROGRESS.includes(r.status) && r.helper && <HelperChip h={r.helper} />}
                    </p>
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    {r.status === "won" && r.wonAnnualAmount ? (
                      <span className="font-semibold text-good">
                        {money(r.wonAnnualAmount)}/yr × {r.wonYears}
                      </span>
                    ) : (
                      <span className="ml-auto line-clamp-2 max-w-[15rem]" title={r.amountText}>
                        {r.amountText || "—"}
                      </span>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5">
                    {r.deadline ? <DueChip date={r.deadline} /> : <span className="text-xs text-muted">{r.deadlineNote ? "see notes" : "—"}</span>}
                    {IN_PROGRESS.includes(r.status) && <DateStatusNote r={r} always />}
                  </td>
                  <td className="px-3 py-2.5" onClick={(e) => e.stopPropagation()}>
                    <select
                      value={r.status}
                      disabled={pending}
                      onChange={(e) => move(r, e.target.value as ScholarshipStatus)}
                      aria-label={`Status for ${r.name}`}
                      className={`rounded-full border-0 px-2.5 py-1 text-xs ${STAGE_STYLE[r.status] ?? ""}`}
                    >
                      {STAGES.map((s) => (
                        <option key={s} value={s}>
                          {SCHOLARSHIP_LABEL[s]}
                          {s === "won" ? " 🎉" : ""}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="px-3 py-2.5 text-xs">
                    {r.task ? (
                      r.task.done ? (
                        <span className="font-medium text-good">✓ Checked off</span>
                      ) : (
                        <Link href="/plan" onClick={(e) => e.stopPropagation()} className="font-medium text-brand hover:underline">
                          &ldquo;Apply&rdquo; is on the plan
                        </Link>
                      )
                    ) : (
                      <span className="text-muted">—</span>
                    )}
                  </td>
                  <td className="px-3 py-2.5 text-right" onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      disabled={pending}
                      onClick={() => move(r, "new")}
                      title="Stop tracking: back to the list below"
                      aria-label={`Stop tracking ${r.name}`}
                      className="rounded-md px-1.5 text-muted hover:bg-paper hover:text-danger"
                    >
                      ✕
                    </button>
                  </td>
                </tr>
                {open === r.id && <Details r={r} colSpan={6} role={role} docs={docs} student={student} />}
              </Fragment>
            ))}
            {shown.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-10 text-center">
                  <p className="font-display text-xl font-bold">Nothing tracked yet.</p>
                  <p className="mx-auto mt-1 max-w-md text-muted">
                    Pick the ones worth {whose} time from the list below with <strong className="text-ink">+ Track</strong>. Each one goes on
                    the game plan with its deadline.
                  </p>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
