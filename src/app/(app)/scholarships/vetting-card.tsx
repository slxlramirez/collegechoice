"use client";

import { isMine } from "@/lib/scholarship-check-schema";
import { DueChip } from "@/components/brand";
import { VetLine, type Row } from "./shared";

// "Needs a look": the scholarships being worked on whose date isn't locked down, or that have
// something only the family can settle. The person looking sees their own items first.

export function VettingCard({ rows, role, student }: { rows: Row[]; role: string; student: string }) {
  if (!rows.length) return null;
  const open = rows.flatMap((r) => r.vetting.filter((v) => !v.done).map((item) => ({ r, item })));
  const mine = open.filter((x) => isMine(x.item, role));
  const theirs = open.filter((x) => !isMine(x.item, role));
  const dates = rows.filter((r) => r.dateStatus === "estimated" || r.dateStatus === "unknown");
  const other = role === "student" ? "a parent" : student;

  return (
    <div className="mb-3 space-y-3 rounded-2xl border border-accent/40 bg-accent-soft/60 p-4 text-sm">
      <p className="font-display text-lg font-bold">
        {rows.length} {rows.length === 1 ? "needs" : "need"} a look before applying
      </p>
      {mine.length > 0 && (
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-accent">For you</p>
          <ul className="mt-1 space-y-1">
            {mine.map(({ r, item }) => (
              <VetLine key={`${r.id}-${item.id}`} r={r} item={item} role={role} showName />
            ))}
          </ul>
        </div>
      )}
      {theirs.length > 0 && (
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">For {other}</p>
          <ul className="mt-1 space-y-1">
            {theirs.map(({ r, item }) => (
              <VetLine key={`${r.id}-${item.id}`} r={r} item={item} role={role} showName />
            ))}
          </ul>
        </div>
      )}
      {dates.length > 0 && (
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">Dates not locked down</p>
          <ul className="mt-1 space-y-1">
            {dates.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-x-2">
                <a href={`#s-${r.id}`} className="font-medium text-brand hover:underline">
                  {r.name}
                </a>
                {r.deadline ? (
                  <span className="text-muted">
                    our best guess is <DueChip date={r.deadline} />
                  </span>
                ) : (
                  <span className="text-muted">no date found yet</span>
                )}
              </li>
            ))}
          </ul>
          <p className="mt-1 text-xs text-muted">Open the row to see what the page says. Once the official page shows the date, lock it there.</p>
        </div>
      )}
    </div>
  );
}
