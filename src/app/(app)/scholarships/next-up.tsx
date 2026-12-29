"use client";

import Link from "next/link";
import { useState } from "react";
import { daysFromToday } from "@/lib/format";
import { isMine, stepDone } from "@/lib/scholarship-check-schema";
import { DueChip } from "@/components/brand";
import { DOCUMENTS_HREF, Step, type Row, type SharedDoc } from "./shared";

// "Next up": the scholarships being worked on, soonest first, each with the steps still open before
// applying. Steps the app can see for itself (a shared document, a locked date) close on their own;
// the rest have a Done button. The person looking sees their own steps unless they ask for everyone's.

const SOON_DAYS = 14;

export function NextUp({ rows, role, student, docs }: { rows: Row[]; role: string; student: string; docs: SharedDoc[] }) {
  const [everyone, setEveryone] = useState(false);
  if (!rows.length) return null;

  const items = rows
    .map((r) => {
      const open = r.vetting.filter((v) => !stepDone(v, r, docs));
      const dateOpen = r.dateStatus === "estimated" || r.dateStatus === "unknown";
      // a date nobody has a step for still needs locking
      const bareDate = dateOpen && !r.vetting.some((v) => v.auto === "date");
      return { r, open, mine: open.filter((v) => isMine(v, role)), bareDate, total: r.vetting.length, done: r.vetting.length - open.length };
    })
    .filter((x) => x.open.length > 0 || x.bareDate)
    .sort((a, b) => (a.r.deadline ?? "9999").localeCompare(b.r.deadline ?? "9999") || a.r.name.localeCompare(b.r.name));
  if (!items.length) return null;

  const shown = items.filter((x) => everyone || x.mine.length > 0 || x.bareDate);
  const isSoon = (r: Row) => !!r.deadline && daysFromToday(r.deadline) <= SOON_DAYS;
  const soon = shown.filter((x) => isSoon(x.r));
  const later = shown.filter((x) => !isSoon(x.r));
  const myCount = items.reduce((t, x) => t + x.mine.length, 0);
  const other = role === "student" ? "your parents" : student;
  const tab = (on: boolean) => `rounded-md px-2.5 py-1 text-xs font-semibold transition ${on ? "bg-paper text-ink" : "text-muted hover:text-ink"}`;

  const block = ({ r, open, mine, bareDate, total, done }: (typeof items)[number]) => {
    const steps = everyone ? open : mine;
    return (
      <li key={r.id} className="grid gap-x-4 gap-y-1.5 px-4 py-3 sm:grid-cols-[11rem_1fr]">
        <div className="flex items-start gap-2 sm:flex-col sm:gap-1">
          {r.deadline ? <DueChip date={r.deadline} /> : <span className="rounded-full bg-paper px-2 py-0.5 text-xs font-medium text-muted">no date yet</span>}
          {r.dateStatus !== "confirmed" && r.deadline && <span className="text-xs text-accent">our best guess</span>}
        </div>
        <div className="min-w-0">
          <p className="flex flex-wrap items-baseline gap-x-2">
            <a href={`#s-${r.id}`} className="font-medium hover:text-brand">
              {r.name}
            </a>
            {total > 0 && (
              <span className="text-xs text-muted">
                {done} of {total} ready
              </span>
            )}
          </p>
          <ul className="mt-1.5 space-y-1.5 text-sm">
            {steps.map((v) => (
              <Step key={v.id} r={r} item={v} role={role} docs={docs} />
            ))}
            {bareDate && (
              <li className="flex items-start gap-2.5">
                <span aria-hidden className="mt-1.5 inline-block h-2 w-2 shrink-0 rounded-full bg-accent" />
                <span className="min-w-0 flex-1">
                  {r.deadline ? "This date isn't posted for 2027 yet. Lock it once the official page shows it." : "No date found yet. Lock one once the official page shows it."}
                  <span className="ml-1.5 whitespace-nowrap text-xs text-muted">Either of you</span>
                </span>
                <a href={`#s-${r.id}`} className="shrink-0 whitespace-nowrap text-xs font-semibold text-brand hover:underline">
                  Lock the date →
                </a>
              </li>
            )}
          </ul>
        </div>
      </li>
    );
  };

  return (
    <div className="mb-4 overflow-hidden rounded-2xl border border-line bg-surface text-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3">
        <div>
          <p className="font-display text-lg font-bold">Next up</p>
          <p className="text-xs text-muted">
            {myCount > 0 ? `${myCount} ${myCount === 1 ? "step" : "steps"} for you across ${items.length} ${items.length === 1 ? "scholarship" : "scholarships"}` : `Nothing waiting on you. ${items.length} still have steps for ${other}.`}
            {" · "}soonest first
          </p>
        </div>
        <div className="flex items-center gap-1 rounded-lg border border-line p-0.5" role="group" aria-label="Whose steps to show">
          <button type="button" onClick={() => setEveryone(false)} aria-pressed={!everyone} className={tab(!everyone)}>
            Mine
          </button>
          <button type="button" onClick={() => setEveryone(true)} aria-pressed={everyone} className={tab(everyone)}>
            Everyone&apos;s
          </button>
        </div>
      </div>

      {shown.length === 0 && <p className="px-4 py-4 text-muted">You&apos;re clear. Switch to Everyone&apos;s to see what {other} still {role === "student" ? "have" : "has"} open.</p>}
      {soon.length > 0 && (
        <>
          <p className="bg-paper/60 px-4 py-1.5 text-xs font-semibold uppercase tracking-[0.14em] text-accent">Due in the next two weeks</p>
          <ul className="divide-y divide-line">{soon.map(block)}</ul>
        </>
      )}
      {later.length > 0 && (
        <details open={soon.length === 0} className="group border-t border-line first:border-t-0">
          <summary className="flex cursor-pointer list-none items-center justify-between bg-paper/60 px-4 py-1.5 text-xs font-semibold uppercase tracking-[0.14em] text-muted">
            <span>Later · {later.length}</span>
            <span className="normal-case tracking-normal text-brand group-open:hidden">Show</span>
            <span className="hidden normal-case tracking-normal text-brand group-open:inline">Hide</span>
          </summary>
          <ul className="divide-y divide-line">{later.map(block)}</ul>
        </details>
      )}

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-line px-4 py-2.5 text-xs">
        <span className="font-semibold text-muted">Shared documents</span>
        {docs.length === 0 && <span className="text-muted">{role === "student" ? "None yet. A parent can share one (a redacted tax return, say) for you to attach." : "None yet."}</span>}
        {docs.map((d) => (
          <a key={d.id} href={`/scholarships/documents/${d.id}`} className="font-medium text-brand hover:underline">
            {d.title || d.filename} ↓
          </a>
        ))}
        {role !== "student" && (
          <Link href={DOCUMENTS_HREF} className="ml-auto font-semibold text-brand hover:underline">
            {docs.length ? "Manage" : "Add one once, use it for every scholarship →"}
          </Link>
        )}
      </div>
    </div>
  );
}
