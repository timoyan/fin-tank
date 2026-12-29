import { defineConfig, defineTokens } from "@pandacss/dev";
import { buildFtRootVars, ftTokenValues } from "./theme/ft-token-values.js";
import { legacyClassGlobalCss } from "./theme/legacy-global-css.js";
import { recipes, slotRecipes } from "./theme/recipes.js";

const c = ftTokenValues.colors;
const s = ftTokenValues.spacing;
const r = ftTokenValues.radii;
const f = ftTokenValues.fontSizes;

const tokens = defineTokens({
  colors: {
    // Minimal CSS keywords (not a second palette — presets are disabled)
    transparent: { value: "transparent" },
    current: { value: "currentColor" },
    ft: {
      pageBg: { value: c.pageBg },
      surface: { value: c.surface },
      surfaceRaised: { value: c.surfaceRaised },
      rail: { value: c.rail },
      onRail: { value: c.onRail },
      glassBg: { value: c.glassBg },
      glassBorder: { value: c.glassBorder },
      border: { value: c.border },
      borderFaint: { value: c.borderFaint },
      borderMuted: { value: c.borderMuted },
      borderSubtle: { value: c.borderSubtle },
      hoverWash: { value: c.hoverWash },
      washSubtle: { value: c.washSubtle },
      overlayScrim: { value: c.overlayScrim },
      scrollbarThumb: { value: c.scrollbarThumb },
      scrollbarThumbHover: { value: c.scrollbarThumbHover },
      text: { value: c.text },
      textSecondary: { value: c.textSecondary },
      textDim: { value: c.textDim },
      textMuted: { value: c.textMuted },
      textFaint: { value: c.textFaint },
      accent: { value: c.accent },
      accentStrong: { value: c.accentStrong },
      accentText: { value: c.accentText },
      accentPale: { value: c.accentPale },
      accentSky: { value: c.accentSky },
      accentSoft: { value: c.accentSoft },
      accentBorder: { value: c.accentBorder },
      accentSoftStrong: { value: c.accentSoftStrong },
      focusRing: { value: c.focusRing },
      success: { value: c.success },
      successPale: { value: c.successPale },
      danger: { value: c.danger },
      dangerText: { value: c.dangerText },
      dangerRose: { value: c.dangerRose },
      dangerPale: { value: c.dangerPale },
      dangerSoft: { value: c.dangerSoft },
      dangerBorder: { value: c.dangerBorder },
      warning: { value: c.warning },
      warningText: { value: c.warningText },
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
    // CSS custom properties + legacy BEM (validated by Panda codegen, not tsc)
    ":root": buildFtRootVars() as never,
    ...(legacyClassGlobalCss as object),
  },
  outdir: "styled-system",
});
