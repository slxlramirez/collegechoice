"use client";

import { useState, useTransition } from "react";
import { COLOR_MODES, MODE_LABEL, THEMES, THEME_INFO, type ColorMode, type Theme } from "@/lib/appearance";
import { ThemePreview, applyAppearance } from "@/components/theme-preview";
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
    applyAppearance(t, m);
    const data = new FormData();
    data.set("theme", t);
    data.set("colorMode", m);
    startSaving(() => saveAppearance(data));
  }

  return (
    <form className="space-y-5" onSubmit={(e) => e.preventDefault()}>
      <fieldset>
        <legend className="text-sm font-semibold">Theme</legend>
        <div className="mt-2 grid gap-3 sm:grid-cols-3">
          {THEMES.map((t) => (
            <label key={t} className="cursor-pointer">
              <input type="radio" name="theme" value={t} checked={theme === t} onChange={() => choose({ theme: t })} className="peer sr-only" />
              <ThemePreview theme={t} mode={mode} caption={THEME_INFO[t].name} />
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
