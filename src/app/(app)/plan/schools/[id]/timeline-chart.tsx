import type { CSSProperties } from "react";
import { shortDate } from "@/lib/format";
import { chartSpan, daysApart, type TimelineRow } from "@/lib/school-timeline";

// One school's plan on a time axis: a bar from the day to begin to the day it's due, a hatched
// window for news we're waiting on, and a line at today. Server-rendered; the list under it has
// every detail in words, so the chart is never the only place something is said.

const HATCH: CSSProperties = { backgroundImage: "repeating-linear-gradient(135deg, color-mix(in srgb, var(--accent) 55%, transparent) 0 1.5px, transparent 1.5px 6px)" };
const pct = (p: number) => `${(Math.min(1, Math.max(0, p)) * 100).toFixed(2)}%`;

export function TimelineChart({ rows, today }: { rows: TimelineRow[]; today: string }) {
  const shown = rows.filter((r) => r.state !== "done" && r.state !== "heard" && r.date);
  if (!shown.length) return null;
  const { from, to, months } = chartSpan(shown, today);
  const total = daysApart(from, to);
  const at = (iso: string) => daysApart(from, iso) / total;
  const grid = (
    <div aria-hidden className="pointer-events-none absolute inset-0">
      {months.map((m) => (
        <span key={m.iso} className="absolute inset-y-0 border-l border-line" style={{ left: pct(at(m.iso)) }} />
      ))}
      <span className="absolute inset-y-0 z-10 border-l-2 border-accent" style={{ left: pct(at(today)) }} />
    </div>
  );
  return (
    <div className="overflow-x-auto rounded-2xl border border-line bg-surface [scrollbar-width:thin]">
      <div className="min-w-[720px] p-4">
        <div className="flex">
          <div className="w-52 shrink-0" />
          <div className="relative h-11 flex-1">
            {months.map((m) => (
              <span key={m.iso} className="absolute bottom-1 pl-1.5 text-xs font-semibold uppercase tracking-wider text-muted" style={{ left: pct(at(m.iso)) }}>
                {m.label}
              </span>
            ))}
            <span className="absolute top-0 z-10 -translate-x-1/2 rounded-full bg-accent px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-surface" style={{ left: pct(at(today)) }}>
              Today
            </span>
          </div>
        </div>
        <ul>
          {shown.map((r) => {
            const end = at(r.date!);
            const start = r.start && r.start < r.date! ? at(r.start) : end;
            const news = r.type === "expect";
            const ahead = r.type === "ahead";
            const late = r.state === "late" || r.state === "overdue_news";
            const label = news
              ? `${r.title}: expected ${r.start && r.start !== r.date ? `${shortDate(r.start)} to ` : ""}${shortDate(r.date)}`
              : `${r.title}: ${r.start && r.start !== r.date ? `begin ${shortDate(r.start)}, ` : ""}due ${shortDate(r.date)}${r.firm ? ", hard deadline" : ""}`;
            return (
              <li key={r.id} className="flex items-center border-t border-line/60 first:border-t-0">
                <a href={`#${r.id}`} title={label} className={`w-52 shrink-0 truncate py-1.5 pr-3 text-sm hover:text-brand ${ahead ? "text-muted" : news ? "italic" : "font-medium"}`}>
                  {r.title}
                </a>
                <div className="relative h-8 flex-1" role="img" aria-label={label}>
                  {grid}
                  <span
                    className={`absolute top-1/2 h-3 -translate-y-1/2 rounded-full ${
                      news ? "border border-accent/60" : ahead ? "border border-dashed border-muted/70" : late ? "bg-danger-soft" : r.state === "now" ? "bg-brand/45" : "bg-brand-soft"
                    }`}
                    style={{ left: pct(start), width: `max(${pct(end - start)}, 6px)`, ...(news ? HATCH : {}) }}
                  />
                  {!news && (
                    <span
                      className={`absolute top-1/2 z-20 -translate-x-1/2 -translate-y-1/2 ${r.firm ? "h-3 w-3 rotate-45 rounded-[2px]" : "h-3 w-3 rounded-full"} ${
                        ahead ? "border-2 border-muted bg-surface" : late ? "bg-danger" : r.firm ? "bg-ink" : "bg-brand"
                      }`}
                      style={{ left: pct(end) }}
                    />
                  )}
                </div>
              </li>
            );
          })}
        </ul>
        <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 border-t border-line pt-3 text-xs text-muted">
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-7 rounded-full bg-brand-soft" />
            <span className="-ml-3 h-2.5 w-2.5 rounded-full bg-brand" /> Begin → due
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rotate-45 rounded-[2px] bg-ink" /> The school&apos;s hard deadline
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-7 rounded-full border border-accent/60" style={HATCH} /> When we expect to hear
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-7 rounded-full border border-dashed border-muted/70" /> Only if you say yes
          </span>
        </div>
      </div>
    </div>
  );
}
