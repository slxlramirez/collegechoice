"use client";

import { useState, useTransition } from "react";
import { COLOR_MODES, MODE_LABEL, THEMES, THEME_INFO, type ColorMode, type Theme } from "@/lib/appearance";
import { Wordmark } from "@/components/ui";
import { saveAppearance } from "./appearance-actions";

/**
 * Profile → Appearance. Each theme card is a live preview (it carries its own data-theme/data-mode),
 * and a change applies to the page at once, then saves for this person.
 */
export function AppearanceForm({ theme: initialTheme, colorMode: initialMode }: { theme: Theme; colorMode: ColorMode }) {
  const [theme, setTheme] = useState(initialTheme);
  const [mode, setMode] = useState(initialMode);
  const [saving, startSaving] = useTransition();

  function choose(next: { theme?: Theme; mode?: ColorMode }) {
    const t = next.theme ?? theme;
    const m = next.mode ?? mode;
    setTheme(t);
    setMode(m);
    document.documentElement.setAttribute("data-theme", t);
    document.documentElement.setAttribute("data-mode", m);
    const data = new FormData();
    data.set("theme", t);
    data.set("colorMode", m);
    startSaving(() => saveAppearance(data));
  }

  return (
    <form className="space-y-5" onSubmit={(e) => e.preventDefault()}>
      <fieldset>
        <legend className="text-sm font-semibold">Theme</legend>
        <div className="mt-2 grid gap-3 sm:grid-cols-2">
          {THEMES.map((t) => (
            <label key={t} className="cursor-pointer">
              <input type="radio" name="theme" value={t} checked={theme === t} onChange={() => choose({ theme: t })} className="peer sr-only" />
              <div
                data-theme={t}
                data-mode={mode}
                className="overflow-hidden rounded-2xl border-2 border-line bg-paper text-ink transition peer-checked:border-brand peer-focus-visible:ring-2 peer-focus-visible:ring-brand peer-focus-visible:ring-offset-2"
              >
                <div className="flex items-center justify-between border-b border-line bg-surface px-4 py-3">
                  <Wordmark className="text-base" />
                  <span className="rounded-md bg-brand px-2.5 py-1 text-xs font-semibold text-brand-ink">Go do it →</span>
                </div>
                <div className="flex items-end justify-between gap-3 px-4 py-3">
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-accent">{THEME_INFO[t].name}</p>
                    <p className="font-display text-2xl font-bold tabular-nums text-danger">$26,840</p>
                  </div>
                  <div className="flex gap-1" aria-hidden>
                    {["bg-due-overdue", "bg-due-week", "bg-due-month", "bg-due-later", "bg-good"].map((c) => (
                      <span key={c} className={`h-5 w-2.5 rounded-sm ${c}`} />
                    ))}
                  </div>
                </div>
              </div>
              <p className="mt-1.5 text-sm">
                <span className="font-semibold">{THEME_INFO[t].name}</span> <span className="text-muted">· {THEME_INFO[t].blurb}</span>
              </p>
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="text-sm font-semibold">Light or dark</legend>
        <div className="mt-2 inline-flex rounded-full border border-line bg-paper p-1">
          {COLOR_MODES.map((m) => (
            <label key={m} className="cursor-pointer">
              <input type="radio" name="colorMode" value={m} checked={mode === m} onChange={() => choose({ mode: m })} className="peer sr-only" />
              <span className="block rounded-full px-3.5 py-1.5 text-sm font-medium text-muted transition peer-checked:bg-surface peer-checked:text-ink peer-checked:shadow-sm peer-focus-visible:ring-2 peer-focus-visible:ring-brand">
                {MODE_LABEL[m]}
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <p className="text-xs text-muted" aria-live="polite">
        {saving ? "Saving…" : "Just for you. Everyone in the family picks their own."}
      </p>
    </form>
  );
}
