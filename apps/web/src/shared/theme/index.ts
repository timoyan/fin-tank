import {
  DEFAULT_THEME_PRESET,
  ftThemePalettes,
  THEME_PRESETS,
  type ThemePreset,
} from "../../../theme/ft-token-values";

export { DEFAULT_THEME_PRESET, THEME_PRESETS, type ThemePreset };

export const THEME_STORAGE_KEY = "ft-theme";

type ThemeListener = (preset: ThemePreset) => void;

const listeners = new Set<ThemeListener>();
let activeTheme: ThemePreset = DEFAULT_THEME_PRESET;
let localSelectionVersion = 0;

export function isThemePreset(value: unknown): value is ThemePreset {
  return (
    typeof value === "string" &&
    (THEME_PRESETS as readonly string[]).includes(value)
  );
}

export function normalizeThemePreset(value: unknown): ThemePreset {
  return isThemePreset(value) ? value : DEFAULT_THEME_PRESET;
}

export function getStoredTheme(): ThemePreset {
  if (typeof window === "undefined") return DEFAULT_THEME_PRESET;
  try {
    return normalizeThemePreset(window.localStorage.getItem(THEME_STORAGE_KEY));
  } catch {
    return DEFAULT_THEME_PRESET;
  }
}

export function getActiveTheme(): ThemePreset {
  return activeTheme;
}

/** Monotonic version incremented on explicit local user selection (for race guarding). */
export function getLocalThemeSelectionVersion(): number {
  return localSelectionVersion;
}

function updateMetaThemeColor(preset: ThemePreset): void {
  if (typeof document === "undefined") return;
  const railColor = ftThemePalettes[preset].rail;
  let meta = document.querySelector<HTMLMetaElement>(
    'meta[name="theme-color"]',
  );
  if (!meta) {
    meta = document.createElement("meta");
    meta.name = "theme-color";
    document.head?.appendChild(meta);
  }
  meta.setAttribute("content", railColor);
}

export interface ApplyThemeOptions {
  /** Whether to write to `localStorage["ft-theme"]`. Defaults to `true`. */
  persistLocal?: boolean;
  /** Set `true` when triggered directly by a user interaction in the UI. */
  userInitiated?: boolean;
}

export function applyTheme(
  input: unknown,
  options: ApplyThemeOptions = {},
): ThemePreset {
  const { persistLocal = true, userInitiated = false } = options;
  const preset = normalizeThemePreset(input);

  if (userInitiated) {
    localSelectionVersion += 1;
  }

  activeTheme = preset;

  if (typeof document !== "undefined") {
    document.documentElement.dataset.theme = preset;
    updateMetaThemeColor(preset);
  }

  if (persistLocal && typeof window !== "undefined") {
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, preset);
    } catch {
      // Ignore storage quota/privacy mode failures.
    }
  }

  for (const listener of listeners) {
    listener(preset);
  }

  return preset;
}

export function subscribeTheme(listener: ThemeListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
