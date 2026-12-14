import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { at, clusterByDay, daysBetween, monthsBetween, phaseState, type Bar, type BarStyle, type Lane, type Mark } from "@/lib/roadmap";
import type { Roadmap } from "@/lib/roadmap-data";
import { LogoMark } from "@/components/brand";
import { SchoolMark } from "../schools/tabs";
import { ChartScroller } from "./chart-scroller";
import { lead, markLook } from "./marks";

// The roadmap chart: one row per school (plus what's been done, scholarships and family to-dos) on
// a single time axis from the family's first day to just past Decision Day. Bars are the stretches
// (applying, waiting on a decision, comparing offers); dots are the moments. A line marks today.
// Server-rendered; hover or focus any dot or bar for the details, and the list below has them all.

/** The lane-label column: narrower on phones so more of the season shows. Set as --label on the chart. */
const LABEL_W = "var(--label)";

const short = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", month: "short", day: "numeric" });
const pct = (p: number) => `${(p * 100).toFixed(3)}%`;

const BAR: Record<BarStyle, { cls: string; style?: CSSProperties; legend: string }> = {
  applying: { cls: "border border-accent/50 bg-accent-soft", legend: "Applying" },
  applied: { cls: "border border-brand/25 bg-brand-soft", legend: "Applied" },
  waiting: {
    cls: "border border-muted/40",
    style: { backgroundImage: "repeating-linear-gradient(135deg, color-mix(in srgb, var(--muted) 45%, transparent) 0 1.5px, transparent 1.5px 6px)" },
    legend: "Waiting on a decision",
  },
  projected: { cls: "border border-dashed border-muted/60", legend: "If you apply" },
  deciding: { cls: "border border-good/50 bg-good-soft", legend: "Admitted: compare offers" },
  waitlisted: { cls: "border border-warn/50 bg-warn-soft", legend: "Waitlisted" },
  committed: { cls: "bg-good", legend: "Committed" },
  denied: { cls: "border border-line bg-paper", legend: "Not admitted" },
};

/** A hover/focus card. Positioned so it stays inside the chart near the edges. */
function Tip({ p, below, children }: { p: number; below?: boolean; children: ReactNode }) {
  const x = p < 0.18 ? "left-0" : p > 0.82 ? "right-0" : "left-1/2 -translate-x-1/2";
  return (
    <span
      aria-hidden
      className={`pointer-events-none invisible absolute z-40 w-max max-w-72 rounded-lg bg-ink px-3 py-2 text-left text-xs leading-snug text-paper opacity-0 shadow-lg transition-opacity group-hover:visible group-hover:opacity-100 group-focus-visible:visible group-focus-visible:opacity-100 ${x} ${below ? "top-full mt-1" : "bottom-full mb-1"}`}
    >
      {children}
    </span>
  );
}

function TipLines({ marks }: { marks: Mark[] }) {
  const first = marks[0].date;
  const last = marks.at(-1)!.date;
  const oneDay = first === last;
  return (
    <>
      <span className="block font-semibold">{oneDay ? short(first) : `${short(first)} – ${short(last)}`}</span>
      {marks.slice(0, 6).map((m) => (
        <span key={m.id} className="mt-1 block">
          <span className="font-medium">
            {!oneDay && <span className="tabular-nums text-paper/70">{short(m.date)} · </span>}
            {m.title}
          </span>
          {m.sub && <span className="block text-paper/70">{m.sub}</span>}
        </span>
      ))}
      {marks.length > 6 && <span className="mt-1 block text-paper/70">and {marks.length - 6} more</span>}
    </>
  );
}

/** Marks a few days apart become one dot (for the summary lane, where they'd otherwise pile up). */
function clusterNear(marks: Mark[], gapDays: number): Mark[][] {
  const out: Mark[][] = [];
  for (const m of [...marks].sort((a, b) => a.date.localeCompare(b.date))) {
    const last = out.at(-1);
    if (last && daysBetween(last[0].date, m.date) < gapDays) last.push(m);
    else out.push([m]);
  }
  return out;
}

/** One day's marks on a lane: the most urgent one's look, a count when there are more. */
function Dot({ marks, p, below, journey }: { marks: Mark[]; p: number; below?: boolean; journey?: boolean }) {
  const m = lead(marks);
  const look = markLook(m);
  const many = marks.length > 1;
  const size = journey ? Math.min(22, 16 + (marks.length - 1)) : m.kind === "milestone" ? 18 : 16;
  const label = `${short(marks[0].date)}: ${marks.map((x) => x.title).join("; ")}`;
  const body = (
    <>
      <span
        className={`flex items-center justify-center rounded-full text-[10px] font-bold leading-none ring-2 ring-surface transition group-hover:scale-110 ${journey && many ? "bg-good text-white" : look.cls}`}
        style={{ width: size, height: size }}
      >
        {journey && many ? marks.length : look.glyph}
      </span>
      {!journey && many && (
        <span className="absolute -right-0.5 -top-0.5 rounded-full bg-ink px-1 text-[9px] font-bold leading-[13px] text-paper ring-2 ring-surface tabular-nums">{marks.length}</span>
      )}
      <Tip p={p} below={below}>
        <TipLines marks={marks} />
      </Tip>
    </>
  );
  const cls = "group absolute top-1/2 flex h-7 w-7 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full outline-none hover:z-30 focus-visible:z-30 focus-visible:ring-2 focus-visible:ring-brand";
  const href = marks.length === 1 ? m.href : undefined;
  return href ? (
    <Link href={href} className={cls} style={{ left: pct(p) }} aria-label={label}>
      {body}
    </Link>
  ) : (
    <span tabIndex={0} className={cls} style={{ left: pct(p) }} aria-label={label}>
      {body}
    </span>
  );
}

function BarMark({ bar, range, below }: { bar: Bar; range: Roadmap["range"]; below?: boolean }) {
  const a = at(bar.start, range);
  const b = at(bar.end, range);
  if (b - a <= 0) return null;
  const look = BAR[bar.style];
  return (
    <span
      tabIndex={0}
      className="group absolute top-1/2 flex h-6 -translate-y-1/2 items-center outline-none hover:z-20 focus-visible:z-20"
      style={{ left: pct(a), width: pct(b - a) }}
      aria-label={`${bar.label}, ${short(bar.start)} to ${short(bar.end)}`}
    >
      <span className={`block h-2.5 w-full rounded-full ${look.cls} group-hover:brightness-95 group-focus-visible:ring-2 group-focus-visible:ring-brand`} style={look.style} />
      {b - a >= 0.09 && (
        <span aria-hidden className="absolute bottom-full left-0 max-w-full truncate pl-3.5 pr-1 text-[10px] font-medium leading-none text-muted">
          {bar.label}
        </span>
      )}
      <Tip p={(a + b) / 2} below={below}>
        <span className="block font-semibold">{bar.label}</span>
        <span className="block text-paper/70">
          {short(bar.start)} → {short(bar.end)}
        </span>
      </Tip>
    </span>
  );
}

function LaneLabel({ lane, badges }: { lane: Lane; badges: Roadmap["badges"] }) {
  const badge = lane.schoolId ? badges.get(lane.schoolId) : undefined;
  const inner = (
    <>
      {badge ? (
        <SchoolMark id={badge.id} name={badge.name} image={badge.image} size={24} />
      ) : (
        <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-xs font-bold ${lane.kind === "journey" ? "bg-good text-white" : lane.kind === "scholarships" ? "bg-accent-soft text-accent" : "bg-paper text-muted"}`}>
          {lane.kind === "journey" ? "✓" : lane.kind === "scholarships" ? "★" : "•"}
        </span>
      )}
      <span className="min-w-0">
        <span className="block truncate text-[13px] font-semibold leading-tight">{lane.label}</span>
        {lane.sub && (
          <span className={`block truncate text-[11px] leading-tight ${lane.status === "admitted" || lane.status === "committed" ? "font-semibold text-good" : lane.status === "waitlisted" ? "text-warn" : "text-muted"}`}>
            {lane.sub}
          </span>
        )}
      </span>
    </>
  );
  const cls = "sticky left-0 z-20 flex min-w-0 items-center gap-2 border-r border-line bg-surface px-2.5 sm:px-3";
  return lane.schoolId ? (
    <Link href={`/schools/${lane.schoolId}`} className={`${cls} hover:text-brand`} data-lane-label>
      {inner}
    </Link>
  ) : (
    <div className={cls} data-lane-label>
      {inner}
    </div>
  );
}

export function RoadmapChart({ map, aheadCount }: { map: Roadmap; aheadCount: number }) {
  const { range, today, phases, lanes, badges, decisionDay } = map;
  const x = (iso: string) => at(iso, range);
  const tx = x(today);
  const dx = x(decisionDay);
  const months = monthsBetween(range.start, range.end).filter((m) => m >= range.start);
  const shownPhases = phases.filter((p) => p.end >= range.start && p.start <= range.end);
  const grid = { gridTemplateColumns: `${LABEL_W} minmax(0, 1fr)` };
  const inRange = (m: Mark) => m.date && m.date >= range.start && m.date <= range.end;

  return (
    <section aria-label="Roadmap: every school and deadline from your first day to Decision Day" className="overflow-hidden rounded-2xl border border-line bg-surface">
      <ChartScroller todayAt={tx} labelSelector="[data-lane-label]">
        <div className="relative min-w-[720px] [--label:8.5rem] sm:min-w-[780px] sm:[--label:11.5rem]">
          {/* behind everything: the stretches of the season, month lines, and the past washed out */}
          <div aria-hidden className="pointer-events-none absolute inset-y-0 right-0" style={{ left: LABEL_W }}>
            {shownPhases.map((p, i) => {
              const a = x(p.start < range.start ? range.start : p.start);
              const b = x(p.end > range.end ? range.end : p.end);
              return i % 2 === 1 ? <div key={p.key} className="absolute inset-y-0 bg-paper/70" style={{ left: pct(a), width: pct(b - a) }} /> : null;
            })}
            {months.map((m) => (
              <div key={m} className="absolute inset-y-0 w-px bg-line/70" style={{ left: pct(x(m)) }} />
            ))}
            <div className="absolute inset-y-0 left-0 bg-ink/[0.035]" style={{ width: pct(tx) }} />
          </div>

          {/* a strip for the Today and May 1 flags, then the season, then months */}
          <div className="relative grid" style={grid}>
            <div className="sticky left-0 z-20 border-r border-line bg-surface" />
            <div className="h-6" />
          </div>
          <div className="relative grid border-b border-line" style={grid}>
            <div className="sticky left-0 z-20 flex items-end border-r border-line bg-surface px-2.5 pb-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted sm:px-3">The season</div>
            <div className="relative h-10">
              {shownPhases.map((p) => {
                const a = x(p.start < range.start ? range.start : p.start);
                const b = x(p.end > range.end ? range.end : p.end);
                const st = phaseState(p, today);
                return (
                  <div key={p.key} className="absolute inset-y-0 overflow-hidden px-2 pt-1.5" style={{ left: pct(a), width: pct(b - a) }} title={`${p.title}: ${short(p.start)} – ${short(p.end)}. ${p.blurb}`}>
                    <p className={`truncate text-xs font-semibold leading-tight ${st === "now" ? "text-accent" : st === "done" ? "text-muted" : "text-ink"}`}>
                      <span className="tabular-nums">{p.n}</span> · {p.title}
                    </p>
                    <p className="truncate text-[10px] leading-tight text-muted">{st === "now" ? "You are here" : st === "done" ? "Behind you" : `from ${short(p.start)}`}</p>
                  </div>
                );
              })}
            </div>
          </div>
          <div className="relative grid" style={grid}>
            <div className="sticky left-0 z-20 border-r border-line bg-surface" />
            <div className="relative h-6">
              {months.map((m) => {
                const d = new Date(`${m}T12:00:00Z`);
                return (
                  <span key={m} className="absolute top-1 whitespace-nowrap pl-1.5 text-[11px] font-medium text-muted" style={{ left: pct(x(m)) }}>
                    {d.toLocaleDateString("en-US", { timeZone: "UTC", month: "short" })}
                    {d.getUTCMonth() === 0 && <span className="text-muted/70"> &rsquo;{String(d.getUTCFullYear()).slice(2)}</span>}
                  </span>
                );
              })}
            </div>
          </div>

          {/* the lanes */}
          {lanes.map((lane, i) => {
            const journey = lane.kind === "journey";
            const clusters = journey ? clusterNear(lane.marks.filter(inRange), Math.max(3, Math.ceil(daysBetween(range.start, range.end) / 30))) : clusterByDay(lane.marks.filter(inRange));
            const below = i < 1;
            return (
              <div key={lane.id} className={`relative grid border-t border-line/70 ${lane.faded ? "opacity-55" : ""}`} style={grid}>
                <LaneLabel lane={lane} badges={badges} />
                <div className={`relative ${lane.kind === "journey" ? "h-14" : "h-12"}`}>
                  {lane.kind === "journey" && tx < dx && (
                    <div className="absolute top-1/2 flex -translate-y-1/2 items-center" style={{ left: pct(tx), width: pct(dx - tx) }}>
                      <span className="h-0 flex-1 border-t-2 border-dashed border-line" />
                      <span className="mx-2 whitespace-nowrap rounded-full border border-line bg-surface px-2 py-0.5 text-[11px] font-medium text-muted">
                        {aheadCount ? `${aheadCount} thing${aheadCount === 1 ? "" : "s"} to do or know before May 1` : "Nothing dated ahead yet"}
                      </span>
                      <span className="h-0 flex-1 border-t-2 border-dashed border-line" />
                    </div>
                  )}
                  {lane.bars.map((b) => (
                    <BarMark key={b.id} bar={b} range={range} below={below} />
                  ))}
                  {clusters.map((ms) => (
                    <Dot key={`${lane.id}:${ms[0].date}`} marks={ms} p={x(ms[0].date)} below={below} journey={journey} />
                  ))}
                  {lane.kind === "journey" && clusters.length === 0 && (
                    <span className="absolute top-1/2 -translate-y-1/2 pl-3 text-xs text-muted" style={{ left: 0, maxWidth: pct(tx) }}>
                      Check things off and they land here.
                    </span>
                  )}
                </div>
              </div>
            );
          })}

          {/* on top: today, and Decision Day */}
          <div aria-hidden className="pointer-events-none absolute inset-y-0 right-0 z-10" style={{ left: LABEL_W }}>
            <div className="absolute inset-y-0 w-0.5 -translate-x-1/2 bg-accent" style={{ left: pct(tx) }}>
              <span className="absolute left-1/2 top-[3px] -translate-x-1/2 whitespace-nowrap rounded-full bg-accent px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-brand-ink">
                Today
              </span>
            </div>
            {dx > 0 && dx <= 1 && (
              <div className="absolute inset-y-0 w-0.5 -translate-x-1/2 bg-brand" style={{ left: pct(dx) }}>
                <span className="absolute left-1/2 top-[3px] flex -translate-x-1/2 items-center gap-1 whitespace-nowrap rounded-full bg-brand py-0.5 pl-1 pr-2 text-[10px] font-bold uppercase tracking-wider text-brand-ink">
                  <LogoMark className="h-3.5 w-3.5" onDark />
                  May 1
                </span>
              </div>
            )}
          </div>
        </div>
      </ChartScroller>
      <Legend lanes={lanes} />
    </section>
  );
}

function Legend({ lanes }: { lanes: Lane[] }) {
  const styles = new Set(lanes.flatMap((l) => l.bars.map((b) => b.style)));
  const kinds = new Set(lanes.flatMap((l) => l.marks.map((m) => m.kind)));
  const swatch = (cls: string, glyph: string, round = true) => (
    <span className={`flex h-4 w-4 items-center justify-center text-[9px] font-bold ${round ? "rounded-full" : "rounded"} ${cls}`}>{glyph}</span>
  );
  const items: { key: string; show: boolean; el: ReactNode; text: string }[] = [
    { key: "done", show: true, el: swatch("bg-good text-white", "✓"), text: "Done" },
    { key: "task", show: kinds.has("task"), el: swatch("border-2 border-due-month bg-surface", ""), text: "To-do (color = how soon)" },
    { key: "overdue", show: kinds.has("task"), el: swatch("border-2 border-due-overdue bg-surface text-due-overdue", "!"), text: "Overdue" },
    { key: "deadline", show: kinds.has("deadline"), el: swatch("bg-due-week-soft text-due-week", "⚑"), text: "Application deadline" },
    { key: "aid", show: kinds.has("aid_deadline"), el: swatch("bg-due-later-soft text-due-later", "$"), text: "Aid priority date" },
    { key: "decision", show: kinds.has("decision"), el: swatch("border-2 border-brand bg-surface text-brand", "✉"), text: "Decision expected" },
    { key: "scholarship", show: kinds.has("scholarship"), el: swatch("bg-accent-soft text-accent", "★"), text: "Scholarship" },
  ];
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line px-4 py-3 text-xs text-muted">
      {items
        .filter((i) => i.show)
        .map((i) => (
          <span key={i.key} className="inline-flex items-center gap-1.5">
            {i.el}
            {i.text}
          </span>
        ))}
      {(Object.keys(BAR) as BarStyle[])
        .filter((s) => styles.has(s))
        .map((s) => (
          <span key={s} className="inline-flex items-center gap-1.5">
            <span className={`block h-2.5 w-6 rounded-full ${BAR[s].cls}`} style={BAR[s].style} />
            {BAR[s].legend}
          </span>
        ))}
      <span className="ml-auto hidden text-muted/80 sm:inline">Hover or tab to any dot or bar for details</span>
    </div>
  );
}
