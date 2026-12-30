/**
 * Design token raw values — single source of truth.
 * Panda config maps these into theme tokens + `:root` / `[data-theme="..."]` `--ft-*` aliases.
 * Do not hard-code hex/rgba elsewhere; change values only here.
 */

export const THEME_PRESETS = [
  "water-drop",
  "deep-reservoir",
  "warm-paper",
] as const;

export type ThemePreset = (typeof THEME_PRESETS)[number];

export const DEFAULT_THEME_PRESET: ThemePreset = "water-drop";

export type FtColorPalette = {
  pageBg: string;
  surface: string;
  surfaceRaised: string;
  rail: string;
  onRail: string;
  glassBg: string;
  glassBorder: string;
  border: string;
  borderFaint: string;
  borderMuted: string;
  borderSubtle: string;
  hoverWash: string;
  washSubtle: string;
  overlayScrim: string;
  scrollbarThumb: string;
  scrollbarThumbHover: string;

  text: string;
  textSecondary: string;
  textDim: string;
  textMuted: string;
  textFaint: string;

  accent: string;
  accentStrong: string;
  accentText: string;
  accentPale: string;
  accentSky: string;
  accentSoft: string;
  accentBorder: string;
  accentSoftStrong: string;
  focusRing: string;

  success: string;
  successPale: string;
  danger: string;
  dangerText: string;
  dangerRose: string;
  dangerPale: string;
  dangerSoft: string;
  dangerBorder: string;
  warning: string;
  warningText: string;
};

export const ftThemePalettes = {
  "water-drop": {
    pageBg: "#e6f0f7",
    surface: "#ffffff",
    surfaceRaised: "#f0f6fb",
    rail: "#0f2438",
    onRail: "#eef5fb",
    glassBg: "#ffffff",
    glassBorder: "#bfd1e0",
    border: "#bfd1e0",
    borderFaint: "#d9e6f0",
    borderMuted: "#8ea8bf",
    borderSubtle: "#d9e6f0",
    hoverWash: "#e9f2f9",
    washSubtle: "#dfecf5",
    overlayScrim: "rgba(15, 36, 56, 0.45)",
    scrollbarThumb: "#8ea8bf",
    scrollbarThumbHover: "#6d8ba6",

    text: "#0f2438",
    textSecondary: "#254159",
    textDim: "#45627a",
    textMuted: "#45627a",
    textFaint: "#45627a",

    accent: "#0369a1",
    accentStrong: "#075985",
    accentText: "#0369a1",
    accentPale: "#0369a1",
    accentSky: "#0369a1",
    accentSoft: "#dff0fb",
    accentBorder: "#9ecbe8",
    accentSoftStrong: "#bae0f6",
    focusRing: "rgba(3, 105, 161, 0.35)",

    success: "#047857",
    successPale: "#047857",
    danger: "#b91c1c",
    dangerText: "#b91c1c",
    dangerRose: "#b91c1c",
    dangerPale: "#b91c1c",
    dangerSoft: "rgba(185, 28, 28, 0.12)",
    dangerBorder: "rgba(185, 28, 28, 0.45)",
    warning: "#92400e",
    warningText: "#92400e",
  },
  "deep-reservoir": {
    pageBg: "#d8e4e8",
    surface: "#f3f7f8",
    surfaceRaised: "#e5eef0",
    rail: "#122933",
    onRail: "#eaf2f4",
    glassBg: "#f3f7f8",
    glassBorder: "#b2c6cc",
    border: "#b2c6cc",
    borderFaint: "#d3e0e4",
    borderMuted: "#7f9aa3",
    borderSubtle: "#d3e0e4",
    hoverWash: "#e2ecef",
    washSubtle: "#d3e1e6",
    overlayScrim: "rgba(18, 41, 51, 0.48)",
    scrollbarThumb: "#7f9aa3",
    scrollbarThumbHover: "#5e7b85",

    text: "#122933",
    textSecondary: "#264552",
    textDim: "#40606d",
    textMuted: "#40606d",
    textFaint: "#40606d",

    accent: "#0f766e",
    accentStrong: "#115e59",
    accentText: "#115e59",
    accentPale: "#115e59",
    accentSky: "#0d6860",
    accentSoft: "#d9eceb",
    accentBorder: "#99c7c3",
    accentSoftStrong: "#b6dbd7",
    focusRing: "rgba(15, 118, 110, 0.35)",

    success: "#047857",
    successPale: "#047857",
    danger: "#9f1239",
    dangerText: "#9f1239",
    dangerRose: "#9f1239",
    dangerPale: "#9f1239",
    dangerSoft: "rgba(159, 18, 57, 0.12)",
    dangerBorder: "rgba(159, 18, 57, 0.45)",
    warning: "#92400e",
    warningText: "#92400e",
  },
  "warm-paper": {
    pageBg: "#d7c3ab",
    surface: "#f1e6d8",
    surfaceRaised: "#e4d3bf",
    rail: "#2c241e",
    onRail: "#f6f0e8",
    glassBg: "#f1e6d8",
    glassBorder: "#c4b09a",
    border: "#c4b09a",
    borderFaint: "#e3d2c0",
    borderMuted: "#a89078",
    borderSubtle: "#e3d2c0",
    hoverWash: "#e4d3bf",
    washSubtle: "#d7c3ab",
    overlayScrim: "rgba(36, 26, 20, 0.45)",
    scrollbarThumb: "#a89078",
    scrollbarThumbHover: "#8d7968",

    text: "#241910",
    textSecondary: "#3c2e24",
    textDim: "#5a4638",
    textMuted: "#5a4638",
    textFaint: "#5a4638",

    accent: "#2c241e",
    accentStrong: "#241910",
    accentText: "#2c241e",
    accentPale: "#2c241e",
    accentSky: "#3d322a",
    accentSoft: "#e4d3bf",
    accentBorder: "#c4b09a",
    accentSoftStrong: "#c4b09a",
    focusRing: "rgba(44, 36, 30, 0.35)",

    success: "#047857",
    successPale: "#047857",
    danger: "#9f2d2d",
    dangerText: "#9f2d2d",
    dangerRose: "#9f2d2d",
    dangerPale: "#9f2d2d",
    dangerSoft: "rgba(159, 45, 45, 0.12)",
    dangerBorder: "rgba(159, 45, 45, 0.45)",
    warning: "#92400e",
    warningText: "#92400e",
  },
} as const satisfies Record<ThemePreset, FtColorPalette>;

export const ftTokenValues = {
  colors: ftThemePalettes[DEFAULT_THEME_PRESET],
  spacing: {
    1: "4px",
    2: "6px",
    3: "8px",
    4: "10px",
    5: "12px",
    6: "16px",
    7: "1rem",
  },
  radii: {
    sm: "6px",
    md: "8px",
    lg: "12px",
    xl: "16px",
  },
  fontSizes: {
    xs: "0.65rem",
    sm: "0.7rem",
    md: "0.75rem",
    base: "0.85rem",
    lg: "0.9rem",
    xl: "1.05rem",
  },
  sizes: {
    controlH: "40px",
    touchMin: "44px",
  },
  zIndex: {
    menu: "20",
    shell: "30",
    overlay: "2000",
    drawer: "2001",
    dialog: "2100",
    portal: "3000",
  },
} as const;

/** kebab `--ft-*` color variable map for a given theme preset. */
export function buildFtColorVars(preset: ThemePreset): Record<string, string> {
  const c = ftThemePalettes[preset];
  return {
    "--ft-page-bg": c.pageBg,
    "--ft-surface": c.surface,
    "--ft-surface-raised": c.surfaceRaised,
    "--ft-rail": c.rail,
    "--ft-on-rail": c.onRail,
    "--ft-glass-bg": c.glassBg,
    "--ft-glass-border": c.glassBorder,
    "--ft-border": c.border,
    "--ft-border-faint": c.borderFaint,
    "--ft-border-muted": c.borderMuted,
    "--ft-border-subtle": c.borderSubtle,
    "--ft-hover-wash": c.hoverWash,
    "--ft-wash-subtle": c.washSubtle,
    "--ft-overlay-scrim": c.overlayScrim,
    "--ft-scrollbar-thumb": c.scrollbarThumb,
    "--ft-scrollbar-thumb-hover": c.scrollbarThumbHover,
    "--ft-text": c.text,
    "--ft-text-secondary": c.textSecondary,
    "--ft-text-dim": c.textDim,
    "--ft-text-muted": c.textMuted,
    "--ft-text-faint": c.textFaint,
    "--ft-accent": c.accent,
    "--ft-accent-strong": c.accentStrong,
    "--ft-accent-text": c.accentText,
    "--ft-accent-pale": c.accentPale,
    "--ft-accent-sky": c.accentSky,
    "--ft-accent-soft": c.accentSoft,
    "--ft-accent-border": c.accentBorder,
    "--ft-accent-soft-strong": c.accentSoftStrong,
    "--ft-focus-ring": c.focusRing,
    "--ft-success": c.success,
    "--ft-success-pale": c.successPale,
    "--ft-danger": c.danger,
    "--ft-danger-text": c.dangerText,
    "--ft-danger-rose": c.dangerRose,
    "--ft-danger-pale": c.dangerPale,
    "--ft-danger-soft": c.dangerSoft,
    "--ft-danger-border": c.dangerBorder,
    "--ft-warning": c.warning,
    "--ft-warning-text": c.warningText,
  };
}

/** kebab `--ft-*` name → raw value (emitted on `:root` by Panda using default preset). */
export function buildFtRootVars(): Record<string, string> {
  const s = ftTokenValues.spacing;
  const r = ftTokenValues.radii;
  const f = ftTokenValues.fontSizes;
  const z = ftTokenValues.zIndex;
  return {
    ...buildFtColorVars(DEFAULT_THEME_PRESET),
    "--ft-space-1": s[1],
    "--ft-space-2": s[2],
    "--ft-space-3": s[3],
    "--ft-space-4": s[4],
    "--ft-space-5": s[5],
    "--ft-space-6": s[6],
    "--ft-space-7": s[7],
    "--ft-radius-sm": r.sm,
    "--ft-radius-md": r.md,
    "--ft-radius-lg": r.lg,
    "--ft-radius-xl": r.xl,
    "--ft-font-xs": f.xs,
    "--ft-font-sm": f.sm,
    "--ft-font-md": f.md,
    "--ft-font-base": f.base,
    "--ft-font-lg": f.lg,
    "--ft-font-xl": f.xl,
    "--ft-control-h": ftTokenValues.sizes.controlH,
    "--ft-touch-min": ftTokenValues.sizes.touchMin,
    "--ft-z-menu": z.menu,
    "--ft-z-shell": z.shell,
    "--ft-z-overlay": z.overlay,
    "--ft-z-drawer": z.drawer,
    "--ft-z-dialog": z.dialog,
    "--ft-z-portal": z.portal,
  };
}
