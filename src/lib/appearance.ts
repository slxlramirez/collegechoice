/**
 * Appearance: two brand themes, each with light and dark modes, picked per person on Profile and
 * applied as data-theme / data-mode on <html> by the root layout. Tokens are in src/app/globals.css.
 */
export const THEMES = ["kidney", "stone"] as const;
export const COLOR_MODES = ["system", "light", "dark"] as const;
export type Theme = (typeof THEMES)[number];
export type ColorMode = (typeof COLOR_MODES)[number];

export const THEME_INFO: Record<Theme, { name: string; blurb: string }> = {
  kidney: { name: "Kidney", blurb: "Oat, plum and kidney pink. The original." },
  stone: { name: "Stone", blurb: "Limestone, graphite and cobalt. Same kidney, harder edges." },
};

export const MODE_LABEL: Record<ColorMode, string> = { system: "Match my device", light: "Light", dark: "Dark" };

export function asTheme(v: unknown): Theme {
  return THEMES.includes(v as Theme) ? (v as Theme) : "kidney";
}

export function asColorMode(v: unknown): ColorMode {
  return COLOR_MODES.includes(v as ColorMode) ? (v as ColorMode) : "system";
}
