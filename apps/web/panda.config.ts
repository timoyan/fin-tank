import { defineConfig, defineTokens } from "@pandacss/dev";
import {
  buildFtColorVars,
  buildFtRootVars,
  ftTokenValues,
} from "./theme/ft-token-values.js";
import { legacyClassGlobalCss } from "./theme/legacy-global-css.js";
import { recipes, slotRecipes } from "./theme/recipes.js";

const s = ftTokenValues.spacing;
const r = ftTokenValues.radii;
const f = ftTokenValues.fontSizes;

const tokens = defineTokens({
  colors: {
    // Minimal CSS keywords (not a second palette — presets are disabled)
    transparent: { value: "transparent" },
    current: { value: "currentColor" },
    ft: {
      pageBg: { value: "var(--ft-page-bg)" },
      surface: { value: "var(--ft-surface)" },
      surfaceRaised: { value: "var(--ft-surface-raised)" },
      rail: { value: "var(--ft-rail)" },
      onRail: { value: "var(--ft-on-rail)" },
      glassBg: { value: "var(--ft-glass-bg)" },
      glassBorder: { value: "var(--ft-glass-border)" },
      border: { value: "var(--ft-border)" },
      borderFaint: { value: "var(--ft-border-faint)" },
      borderMuted: { value: "var(--ft-border-muted)" },
      borderSubtle: { value: "var(--ft-border-subtle)" },
      hoverWash: { value: "var(--ft-hover-wash)" },
      washSubtle: { value: "var(--ft-wash-subtle)" },
      overlayScrim: { value: "var(--ft-overlay-scrim)" },
      scrollbarThumb: { value: "var(--ft-scrollbar-thumb)" },
      scrollbarThumbHover: { value: "var(--ft-scrollbar-thumb-hover)" },
      text: { value: "var(--ft-text)" },
      textSecondary: { value: "var(--ft-text-secondary)" },
      textDim: { value: "var(--ft-text-dim)" },
      textMuted: { value: "var(--ft-text-muted)" },
      textFaint: { value: "var(--ft-text-faint)" },
      accent: { value: "var(--ft-accent)" },
      accentStrong: { value: "var(--ft-accent-strong)" },
      accentText: { value: "var(--ft-accent-text)" },
      accentPale: { value: "var(--ft-accent-pale)" },
      accentSky: { value: "var(--ft-accent-sky)" },
      accentSoft: { value: "var(--ft-accent-soft)" },
      accentBorder: { value: "var(--ft-accent-border)" },
      accentSoftStrong: { value: "var(--ft-accent-soft-strong)" },
      focusRing: { value: "var(--ft-focus-ring)" },
      success: { value: "var(--ft-success)" },
      successPale: { value: "var(--ft-success-pale)" },
      danger: { value: "var(--ft-danger)" },
      dangerText: { value: "var(--ft-danger-text)" },
      dangerRose: { value: "var(--ft-danger-rose)" },
      dangerPale: { value: "var(--ft-danger-pale)" },
      dangerSoft: { value: "var(--ft-danger-soft)" },
      dangerBorder: { value: "var(--ft-danger-border)" },
      warning: { value: "var(--ft-warning)" },
      warningText: { value: "var(--ft-warning-text)" },
    },
  },
  spacing: {
    "0": { value: "0" },
    ft: {
      "1": { value: s[1] },
      "2": { value: s[2] },
      "3": { value: s[3] },
      "4": { value: s[4] },
      "5": { value: s[5] },
      "6": { value: s[6] },
      "7": { value: s[7] },
    },
  },
  radii: {
    ft: {
      sm: { value: r.sm },
      md: { value: r.md },
      lg: { value: r.lg },
      xl: { value: r.xl },
    },
  },
  fontSizes: {
    ft: {
      xs: { value: f.xs },
      sm: { value: f.sm },
      md: { value: f.md },
      base: { value: f.base },
      lg: { value: f.lg },
      xl: { value: f.xl },
    },
  },
  sizes: {
    ft: {
      controlH: { value: ftTokenValues.sizes.controlH },
      touchMin: { value: ftTokenValues.sizes.touchMin },
    },
  },
  zIndex: {
    ft: {
      menu: { value: ftTokenValues.zIndex.menu },
      shell: { value: ftTokenValues.zIndex.shell },
      overlay: { value: ftTokenValues.zIndex.overlay },
      drawer: { value: ftTokenValues.zIndex.drawer },
      dialog: { value: ftTokenValues.zIndex.dialog },
      portal: { value: ftTokenValues.zIndex.portal },
    },
  },
});

export default defineConfig({
  // No @pandacss/preset-base — only fin-tank `ft` tokens (constitution VI).
  presets: [],
  // App already has layout reset; avoid conflicting preflight.
  preflight: false,
  jsxFramework: "react",
  include: ["./src/**/*.{js,jsx,ts,tsx}"],
  exclude: [],
  theme: {
    tokens,
    recipes,
    slotRecipes,
  },
  conditions: {
    extend: {
      touch: "@media (pointer: coarse)",
    },
  },
  globalCss: {
    // CSS custom properties + theme preset overrides + legacy BEM
    ":root": buildFtRootVars() as never,
    '[data-theme="water-drop"]': buildFtColorVars("water-drop") as never,
    '[data-theme="deep-reservoir"]': buildFtColorVars(
      "deep-reservoir",
    ) as never,
    '[data-theme="warm-paper"]': buildFtColorVars("warm-paper") as never,
    ...(legacyClassGlobalCss as object),
  },
  outdir: "styled-system",
});
