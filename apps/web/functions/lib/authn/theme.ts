/** Valid account appearance theme presets (170-theme-presets). */
export const THEME_PRESETS = [
  "water-drop",
  "deep-reservoir",
  "warm-paper",
] as const;

export type ThemePreset = (typeof THEME_PRESETS)[number];

export const DEFAULT_THEME_PRESET: ThemePreset = "water-drop";

export function isThemePreset(value: unknown): value is ThemePreset {
  return (
    typeof value === "string" &&
    (THEME_PRESETS as readonly string[]).includes(value)
  );
}

export function normalizeThemePreset(value: unknown): ThemePreset {
  return isThemePreset(value) ? value : DEFAULT_THEME_PRESET;
}
