import type { ColorMode, Theme } from "@/lib/appearance";
import { Wordmark } from "./ui";

/**
 * A small slice of the app drawn in one theme and mode, whatever the page itself is set to (it carries
 * its own data-theme/data-mode). Used by the welcome steps and Profile → Appearance. Put it inside a
 * label after a `peer` radio to get the selected border.
 */
export function ThemePreview({ theme, mode, caption }: { theme: Theme; mode: ColorMode; caption?: string }) {
  return (
    <div
      data-theme={theme}
      data-mode={mode}
      className="overflow-hidden rounded-2xl border-2 border-line bg-paper text-ink transition peer-checked:border-brand peer-focus-visible:ring-2 peer-focus-visible:ring-brand peer-focus-visible:ring-offset-2"
    >
      <div className="flex items-center justify-between gap-2 border-b border-line bg-surface px-4 py-3">
        <Wordmark className="text-base" />
        <span className="shrink-0 rounded-md bg-brand px-2.5 py-1 text-xs font-semibold text-brand-ink">Go do it →</span>
      </div>
      <div className="flex items-end justify-between gap-3 px-4 py-3">
        <div>
          {caption && <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-accent">{caption}</p>}
          <p className="font-display text-2xl font-bold tabular-nums text-danger">$26,840</p>
        </div>
        <div className="flex gap-1" aria-hidden>
          {["bg-due-overdue", "bg-due-week", "bg-due-month", "bg-due-later", "bg-good"].map((c) => (
            <span key={c} className={`h-5 w-2.5 rounded-sm ${c}`} />
          ))}
        </div>
      </div>
    </div>
  );
}

/** Applies a theme and mode to the whole page right away (the server copy is saved separately). */
export function applyAppearance(theme: Theme, mode: ColorMode) {
  document.documentElement.setAttribute("data-theme", theme);
  document.documentElement.setAttribute("data-mode", mode);
}
