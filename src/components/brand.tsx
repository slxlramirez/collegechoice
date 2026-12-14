import type { ReactNode } from "react";
import { shortDate } from "@/lib/format";
import { URGENCY_LABEL, URGENCY_STYLE, relativeDue, urgencyOf, type Urgency } from "@/lib/urgency";

/**
 * Logo colors, per theme (the live components read the --logo-* tokens in globals.css; these are the
 * same values for docs and static files). The favicon, home-screen icon and emails always use Kidney.
 * The art is also in src/app/icon.svg and public/brand/*.svg.
 */
export const LOGO = {
  neutral: { kidney: "#9F7E69", shine: "#D4C0B2", cap: "#262625", capOnDark: "#ECECEA", tile: "#262625" },
  kidney: { kidney: "#DD5D83", shine: "#F7A9C0", cap: "#4A1D45", capOnDark: "#FFF4E8", tile: "#4A1D45" },
  stone: { kidney: "#3F7CC4", shine: "#A6C8EE", cap: "#1E2A36", capOnDark: "#E7ECF1", tile: "#1E2A36" },
} as const;

function KidneyArt({ cap, kidney, shine }: { cap: string; kidney: string; shine: string }) {
  return (
    <>
      <g transform="rotate(-6 30 38)">
        <path
          d="M30 15C17.5 15 10 26 10 39C10 52 17.5 61 29.5 61C38.5 61 44.5 56 44.5 49C44.5 43.5 38.5 41.5 38.5 37.5C38.5 33.5 44.5 31.5 44.5 25.5C44.5 19 38.5 15 30 15Z"
          fill={kidney}
        />
        <path d="M19.5 27C16.8 31 15.5 35.5 15.5 40C15.5 43.5 16.2 46.8 17.6 49.6C18.6 43.5 20.2 36.5 23.6 30.2C22.6 28.6 21.2 27.5 19.5 27Z" fill={shine} />
      </g>
      <g transform="rotate(-12 31 14)">
        <path d="M22.5 15.5V20.5C22.5 23.3 39.5 23.3 39.5 20.5V15.5Z" fill={cap} />
        <path d="M12 14 31 7.5 50 14 31 20.5Z" fill={cap} stroke={cap} strokeWidth="1.2" strokeLinejoin="round" />
        <path d="M31 14H47.5V23.5" fill="none" stroke={cap} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        <rect x="45.6" y="22.5" width="3.8" height="6" rx="1.4" fill={cap} />
      </g>
    </>
  );
}

/**
 * The mark: a kidney in a mortarboard. It made it to graduation, and it's still yours.
 * Colors follow the theme (latte in Neutral, pink in Kidney, cobalt in Stone) and the cap follows the ground
 * (dark on light, light on dark). `onDark` is for the logo on the theme's brand tile.
 * Don't recolor the kidney, take off the cap, add a face, or rotate or stretch it.
 */
export function LogoMark({ className = "h-8 w-8", title, onDark = false }: { className?: string; title?: string; onDark?: boolean }) {
  return (
    <svg viewBox="0 0 64 64" className={className} role={title ? "img" : undefined} aria-hidden={title ? undefined : true}>
      {title && <title>{title}</title>}
      <KidneyArt
        cap={onDark ? "var(--logo-tile-cap)" : "var(--logo-cap)"}
        kidney={onDark ? "var(--logo-tile-kidney)" : "var(--logo-kidney)"}
        shine={onDark ? "var(--logo-tile-shine)" : "var(--logo-shine)"}
      />
    </svg>
  );
}

/** The app icon: the mark on the theme's tile (Charcoal, Plum or Graphite). For favicons, home screens, avatars. */
export function LogoTile({ className = "h-8 w-8", title }: { className?: string; title?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} role={title ? "img" : undefined} aria-hidden={title ? undefined : true}>
      {title && <title>{title}</title>}
      <rect width="64" height="64" rx="15" fill="var(--logo-tile)" />
      <g transform="translate(32 34) scale(.86) translate(-30 -36)">
        <KidneyArt cap="var(--logo-tile-cap)" kidney="var(--logo-tile-kidney)" shine="var(--logo-tile-shine)" />
      </g>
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
        <h1 className="mt-1 font-display font-soft text-4xl font-bold leading-[1.05] tracking-tight sm:text-5xl">{title}</h1>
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
