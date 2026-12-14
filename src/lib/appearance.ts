/**
 * Appearance: three brand themes (neutral, pink, blue), each with light and dark modes. Each person
 * picks theirs at first sign-in and on Profile; the root layout applies it as data-theme / data-mode
 * on <html>. Tokens are in src/app/globals.css.
 */
export const THEMES = ["neutral", "kidney", "stone"] as const;
export const COLOR_MODES = ["system", "light", "dark"] as const;
export type Theme = (typeof THEMES)[number];
export type ColorMode = (typeof COLOR_MODES)[number];

export const THEME_INFO: Record<Theme, { name: string; blurb: string }> = {
  neutral: { name: "Neutral", blurb: "Chalk, charcoal and taupe. Calm, and the default." },
  kidney: { name: "Kidney", blurb: "Oat, plum and kidney pink. Warm and playful." },
  stone: { name: "Stone", blurb: "Limestone, graphite and cobalt. Cool, with harder edges." },
};

export const MODE_LABEL: Record<ColorMode, string> = { system: "Match my device", light: "Light", dark: "Dark" };

export function asTheme(v: unknown): Theme {
  return THEMES.includes(v as Theme) ? (v as Theme) : "neutral";
}

export function asColorMode(v: unknown): ColorMode {
  return COLOR_MODES.includes(v as ColorMode) ? (v as ColorMode) : "system";
}
