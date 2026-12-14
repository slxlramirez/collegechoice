"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { SCHOOL_STATUSES, type SchoolStatus } from "@/db/enums";
import type { SchoolRow } from "@/lib/school-data";
import { STATUS_LABELS } from "@/lib/schools";
import { money } from "@/lib/format";
import { SchoolMark } from "./tabs";
import { DueChip } from "@/components/brand";

type SortKey = "name" | "state" | "status" | "merit" | "needAid" | "cost" | "gap" | "deadline";

const STATUS_STYLE: Record<SchoolStatus, string> = {
  considering: "bg-paper text-muted",
  applying: "bg-accent-soft text-accent",
  applied: "bg-accent-soft text-accent",
  admitted: "bg-good-soft text-good font-semibold",
  committed: "bg-good text-surface font-semibold",
  waitlisted: "bg-warn-soft text-warn",
  denied: "bg-danger-soft text-danger",
};

function compare(a: SchoolRow, b: SchoolRow, key: SortKey): number {
  switch (key) {
    case "name":
      return a.name.localeCompare(b.name);
    case "state":
      return a.state.localeCompare(b.state) || a.name.localeCompare(b.name);
    case "status":
      return SCHOOL_STATUSES.indexOf(b.status) - SCHOOL_STATUSES.indexOf(a.status);
    case "merit":
      return b.merit - a.merit;
    case "needAid":
      return b.needAid - a.needAid;
    case "cost":
      return (a.costOfAttendance ?? Infinity) - (b.costOfAttendance ?? Infinity);
    case "gap":
      return (a.gap ?? Infinity) - (b.gap ?? Infinity);
    case "deadline":
      return (a.nextDeadline?.date ?? "9999").localeCompare(b.nextDeadline?.date ?? "9999");
  }
}

export function SchoolsTable({ rows }: { rows: SchoolRow[] }) {
  const [sort, setSort] = useState<{ key: SortKey; flip: boolean }>({ key: "status", flip: false });
  const [query, setQuery] = useState("");
  const [state, setState] = useState("");
  const [status, setStatus] = useState<"" | SchoolStatus | "in">("");

  const states = useMemo(() => [...new Set(rows.map((r) => r.state).filter(Boolean))].sort(), [rows]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = rows.filter(
      (r) =>
        (!q || `${r.name} ${r.program} ${r.city}`.toLowerCase().includes(q)) &&
        (!state || r.state === state) &&
        (!status || (status === "in" ? r.status === "admitted" || r.status === "committed" : r.status === status)),
    );
    list.sort((a, b) => compare(a, b, sort.key) * (sort.flip ? -1 : 1) || a.name.localeCompare(b.name));
    return list;
  }, [rows, query, state, status, sort]);

  const th = (key: SortKey, label: string, className = "") => {
    const on = sort.key === key;
    return (
      <th className={`px-3 py-2.5 font-medium ${className}`} aria-sort={on ? (sort.flip ? "descending" : "ascending") : undefined}>
        <button
          type="button"
          onClick={() => setSort((s) => ({ key, flip: s.key === key ? !s.flip : false }))}
          className={`inline-flex items-center gap-1 whitespace-nowrap hover:text-ink ${on ? "text-ink" : ""}`}
        >
          {label}
          <span className="text-xs">{on ? (sort.flip ? "▲" : "▼") : ""}</span>
        </button>
      </th>
    );
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search schools"
          aria-label="Search schools"
          className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm outline-none focus:border-brand sm:w-56"
        />
        <select
          value={state}
          onChange={(e) => setState(e.target.value)}
          aria-label="Filter by state"
          className="rounded-lg border border-line bg-surface px-3 py-2 text-sm"
        >
          <option value="">All states</option>
          {states.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value as typeof status)}
          aria-label="Filter by status"
          className="rounded-lg border border-line bg-surface px-3 py-2 text-sm"
        >
          <option value="">Any status</option>
          <option value="in">Admitted or committed</option>
          {SCHOOL_STATUSES.map((s) => (
            <option key={s} value={s}>
              {STATUS_LABELS[s]}
            </option>
          ))}
        </select>
        {(query || state || status) && (
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setState("");
              setStatus("");
            }}
            className="text-sm text-muted hover:text-ink"
          >
            Clear
          </button>
        )}
        <span className="ml-auto text-sm text-muted">
          {shown.length} of {rows.length}
        </span>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-line bg-surface">
        <table className="w-full min-w-[840px] text-left text-sm">
          <thead className="border-b border-line text-muted">
            <tr>
              <th className="w-14 px-3 py-2.5" aria-label="Logo" />
              {th("name", "School")}
              {th("state", "State")}
              {th("status", "Status")}
              {th("merit", "Merit aid", "text-right")}
              {th("needAid", "Financial aid", "text-right")}
              {th("cost", "Cost / yr", "text-right")}
              {th("gap", "Gap / yr", "text-right")}
              {th("deadline", "Next deadline")}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {shown.map((r) => (
              <tr key={r.id} className="hover:bg-paper/60">
                <td className="px-3 py-2">
                  <Link href={`/schools/${r.id}`} tabIndex={-1}>
                    <SchoolMark id={r.id} name={r.name} image={r.image} />
                  </Link>
                </td>
                <td className="px-3 py-2">
                  <Link href={`/schools/${r.id}`} className="font-medium hover:text-brand">
                    {r.name}
                  </Link>
                  {r.legacy && (
                    <span className="ml-2 rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-semibold text-accent" title="A parent graduated here: mark legacy on the application">
                      Legacy
                    </span>
                  )}
                  <div className="text-xs text-muted">
                    {r.program || r.city}
                    {(r.researchStatus === "pending" || r.researchStatus === "running") && (
                      <span className="ml-1 text-accent">· researching…</span>
                    )}
                  </div>
                </td>
                <td className="px-3 py-2">{r.state}</td>
                <td className="px-3 py-2">
                  <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs ${STATUS_STYLE[r.status]}`}>
                    {STATUS_LABELS[r.status]}
                  </span>
                </td>
                <td className={`px-3 py-2 text-right tabular-nums ${r.merit ? "text-good" : "text-muted"}`}>
                  {r.merit ? money(r.merit) : "—"}
                </td>
                <td className={`px-3 py-2 text-right tabular-nums ${r.needAid ? "text-good" : "text-muted"}`}>
                  {r.needAid ? money(r.needAid) : "—"}
                </td>
                <td className="px-3 py-2 text-right tabular-nums text-muted">{money(r.costOfAttendance)}</td>
                <td className="px-3 py-2 text-right font-semibold tabular-nums">{money(r.gap)}</td>
                <td className="px-3 py-2">
                  {r.nextDeadline ? (
                    <span title={r.nextDeadline.title}>
                      <DueChip date={r.nextDeadline.date} />
                      <span className="mt-1 line-clamp-1 block text-xs text-muted">{r.nextDeadline.title}</span>
                    </span>
                  ) : (
                    <span className="text-muted">—</span>
                  )}
                </td>
              </tr>
            ))}
            {shown.length === 0 && (
              <tr>
                <td colSpan={9} className="px-3 py-8 text-center text-muted">
                  {rows.length ? "No schools match those filters." : "No schools yet. Add the first one."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-muted">
        <strong className="text-ink">Gap</strong> is what&apos;s left to close each year: the published cost of attendance minus
        merit aid and financial aid. Aid comes from award letters (entered on a school&apos;s page or forwarded to the Inbox).
        Financial aid counts need-based grants and work-study. Loans in award letters aren&apos;t added; the student&apos;s planned loan is.
        {rows[0]?.support ? <> It also subtracts {money(rows[0].support)}/yr of family support.</> : null}
        {rows[0]?.studentLoan ? <> And {money(rows[0].studentLoan)}/yr of the student&apos;s planned loan (after the fee).</> : null}
      </p>
    </div>
  );
}
