/**
 * CSS custom-property references for inline styles that cannot use a class.
 * Values are defined in `theme/ft-token-values.ts` and emitted as `--ft-*`
 * by Panda (`styled-system/styles.css`). Prefer recipes from `@/shared/ui/panda`
 * when markup can use a class.
 */
export const ft = {
  pageBg: "var(--ft-page-bg)",
  surface: "var(--ft-surface)",
  surfaceRaised: "var(--ft-surface-raised)",
  glassBg: "var(--ft-glass-bg)",
  glassBorder: "var(--ft-glass-border)",
  border: "var(--ft-border)",
  borderFaint: "var(--ft-border-faint)",
  borderMuted: "var(--ft-border-muted)",
  borderSubtle: "var(--ft-border-subtle)",
  hoverWash: "var(--ft-hover-wash)",
  washSubtle: "var(--ft-wash-subtle)",
  overlayScrim: "var(--ft-overlay-scrim)",
  scrollbarThumb: "var(--ft-scrollbar-thumb)",
  scrollbarThumbHover: "var(--ft-scrollbar-thumb-hover)",

  text: "var(--ft-text)",
  textSecondary: "var(--ft-text-secondary)",
  textDim: "var(--ft-text-dim)",
  textMuted: "var(--ft-text-muted)",
  textFaint: "var(--ft-text-faint)",

  accent: "var(--ft-accent)",
  accentStrong: "var(--ft-accent-strong)",
  accentText: "var(--ft-accent-text)",
  accentPale: "var(--ft-accent-pale)",
  accentSky: "var(--ft-accent-sky)",
  accentSoft: "var(--ft-accent-soft)",
  accentBorder: "var(--ft-accent-border)",
  accentSoftStrong: "var(--ft-accent-soft-strong)",
  focusRing: "var(--ft-focus-ring)",

  success: "var(--ft-success)",
  successPale: "var(--ft-success-pale)",
  danger: "var(--ft-danger)",
  dangerText: "var(--ft-danger-text)",
  dangerRose: "var(--ft-danger-rose)",
  dangerPale: "var(--ft-danger-pale)",
  dangerSoft: "var(--ft-danger-soft)",
  dangerBorder: "var(--ft-danger-border)",
  warning: "var(--ft-warning)",
  warningText: "var(--ft-warning-text)",

  space1: "var(--ft-space-1)",
  space2: "var(--ft-space-2)",
  space3: "var(--ft-space-3)",
  space4: "var(--ft-space-4)",
  space5: "var(--ft-space-5)",
  space6: "var(--ft-space-6)",
  space7: "var(--ft-space-7)",

  radiusSm: "var(--ft-radius-sm)",
  radiusMd: "var(--ft-radius-md)",
  radiusLg: "var(--ft-radius-lg)",
  radiusXl: "var(--ft-radius-xl)",

  fontXs: "var(--ft-font-xs)",
  fontSm: "var(--ft-font-sm)",
  fontMd: "var(--ft-font-md)",
  fontBase: "var(--ft-font-base)",
  fontLg: "var(--ft-font-lg)",
  fontXl: "var(--ft-font-xl)",

  controlH: "var(--ft-control-h)",
  touchMin: "var(--ft-touch-min)",
} as const;

export type FtToken = (typeof ft)[keyof typeof ft];
