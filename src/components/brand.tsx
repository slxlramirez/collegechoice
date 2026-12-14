import type { ReactNode } from "react";
import { shortDate } from "@/lib/format";
import { URGENCY_LABEL, URGENCY_STYLE, relativeDue, urgencyOf, type Urgency } from "@/lib/urgency";

/** Logo colors are fixed (they don't follow dark mode): Collegiate Navy, Ivory, and Pennant Gold for navy grounds. */
export const LOGO = { navy: "#1E3A5F", ivory: "#F6F4EF", gold: "#F2A541" } as const;

/**
 * The mark: a C that opens into a rising check. The choice gets made, and things go up from there.
 * Keep the tile; don't recolor it, rotate it, or set it on a busy photo.
 */
export function LogoMark({ className = "h-8 w-8", title }: { className?: string; title?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} role={title ? "img" : undefined} aria-hidden={title ? undefined : true}>
      {title && <title>{title}</title>}
      <rect width="64" height="64" rx="15" fill={LOGO.navy} />
      <path d="M41.2 43.2 A16 16 0 1 1 41.2 20.8" fill="none" stroke={LOGO.ivory} strokeWidth="7" strokeLinecap="round" />
      <path d="M25 32.5 L32 39.5 L50 18" fill="none" stroke={LOGO.gold} strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** Small uppercase label above a title. */
export function Eyebrow({ children, className = "text-accent" }: { children: ReactNode; className?: string }) {
  return <p className={`text-xs font-semibold uppercase tracking-[0.14em] ${className}`}>{children}</p>;
}

/** The top of every page: eyebrow, a big bold serif title, one or two lines of why. */
export function PageHeader({ eyebrow, title, lede, aside }: { eyebrow?: ReactNode; title: ReactNode; lede?: ReactNode; aside?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
      <div className="min-w-0">
        {eyebrow && <Eyebrow>{eyebrow}</Eyebrow>}
        <h1 className="mt-1 font-display text-4xl font-bold leading-[1.05] tracking-tight sm:text-5xl">{title}</h1>
        {lede && <p className="mt-3 max-w-2xl text-base text-muted">{lede}</p>}
      </div>
      {aside}
    </div>
  );
}

/** A section title inside a page: serif, bold, with an optional count and a color dot. */
export function SectionTitle({ children, count, tone, aside }: { children: ReactNode; count?: number; tone?: string; aside?: ReactNode }) {
  return (
    <div className="mb-3 flex items-baseline justify-between gap-3">
      <h2 className={`flex items-center gap-2.5 font-display text-2xl font-bold tracking-tight ${tone ?? ""}`}>
        {children}
        {count != null && <span className="rounded-full border border-line bg-surface px-2 py-0.5 font-sans text-xs font-semibold text-muted tabular-nums">{count}</span>}
      </h2>
      {aside}
    </div>
  );
}

/**
 * The calendar tile: month on a strip in the date's urgency color, the day big below it.
 * Dates are always shown with words too (see DueText), so color is never the only signal.
 */
export function DateTile({ date, done = false, size = "md" }: { date: string | null | undefined; done?: boolean; size?: "md" | "lg" }) {
  const u = urgencyOf(date, done);
  const s = URGENCY_STYLE[u];
  const w = size === "lg" ? "w-16" : "w-[52px]";
  if (!date) {
    return (
      <div className={`${w} shrink-0 overflow-hidden rounded-xl border border-dashed border-line text-center`} aria-label="No date yet">
        <div className="py-0.5 text-[10px] font-semibold uppercase tracking-wider text-muted">Date</div>
        <div className={`pb-1 font-display ${size === "lg" ? "text-3xl" : "text-2xl"} font-bold leading-none text-muted/60`}>?</div>
      </div>
    );
  }
  const d = new Date(`${date}T12:00:00`);
  const month = d.toLocaleDateString("en-US", { month: "short" });
  const otherYear = d.getFullYear() !== new Date().getFullYear();
  return (
    <div className={`${w} shrink-0 overflow-hidden rounded-xl border bg-surface text-center ${s.ring} ${done ? "opacity-70" : ""}`} aria-label={`${shortDate(date)}, ${URGENCY_LABEL[u]}`}>
      <div className={`py-0.5 text-[10px] font-bold uppercase tracking-wider ${s.fill}`}>
        {month}
        {otherYear && ` '${String(d.getFullYear()).slice(2)}`}
      </div>
      <div className={`pb-1 pt-0.5 font-display ${size === "lg" ? "text-3xl" : "text-2xl"} font-bold leading-none tabular-nums ${done ? "text-muted" : "text-ink"}`}>
        {d.getDate()}
      </div>
    </div>
  );
}

/** "in 3 days" / "2 days overdue" in the urgency color. */
export function DueText({ date, done = false, className = "" }: { date: string | null | undefined; done?: boolean; className?: string }) {
  if (!date) return <span className={`text-muted ${className}`}>No date yet</span>;
  if (done) return <span className={`text-muted ${className}`}>{shortDate(date)}</span>;
  const u = urgencyOf(date);
  return <span className={`font-semibold ${URGENCY_STYLE[u].text} ${className}`}>{relativeDue(date)}</span>;
}

/**
 * A pill: "in 3 days · Dec 15", tinted by urgency. For deadlines shown as information (application
 * rounds, scholarship deadlines), so a date that has passed goes quiet instead of red.
 */
export function DueChip({ date }: { date: string | null | undefined }) {
  if (!date) return null;
  const u: Urgency = urgencyOf(date);
  if (u === "overdue") {
    return <span className="whitespace-nowrap rounded-full bg-paper px-2 py-0.5 text-xs font-medium text-muted">passed · <span className="line-through">{shortDate(date)}</span></span>;
  }
  return (
    <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums ${URGENCY_STYLE[u].soft}`}>
      {relativeDue(date)} · {shortDate(date)}
    </span>
  );
}
