import { defineGlobalStyles } from "@pandacss/dev";
import {
  arkInputBase,
  arkInputCompact,
  arkInputPlain,
  ftBtnBase,
  ftBtnGhost,
  ftBtnIcon,
  ftBtnMenu,
  ftBtnPanel,
  ftBtnPanelPrimary,
  ftHint,
  ftInlineFormPanel,
  ftSectionTitle,
  ftTextAccent,
  ftTextDanger,
  ftTextDim,
  ftTextFaint,
  ftTextMuted,
  ftTextSecondary,
  ftTextSuccess,
  glassPanelBase,
  glassPanelLight,
  settingsToolbarBtnBase,
  settingsToolbarBtnCancel,
  settingsToolbarBtnPrimary,
} from "./styles/primitives.js";

function omitConditions<T extends Record<string, unknown>>(
  style: T,
): Omit<T, `_${string}`> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(style)) {
    if (key.startsWith("_")) continue;
    out[key] = value;
  }
  return out as Omit<T, `_${string}`>;
}

/**
 * Legacy BEM / product class names — same style objects as recipes.
 * Existing `className="ft-btn ft-btn--ghost"` keeps working while new code
 * prefers `ftBtn({ visual: 'ghost' })` from styled-system/recipes.
 */
export const legacyClassGlobalCss = defineGlobalStyles({
  ".glass-panel": glassPanelBase,
  ".glass-panel-light": glassPanelLight,

  ".ft-btn": {
    ...omitConditions(ftBtnBase),
    "&:disabled": ftBtnBase._disabled,
  },
  ".ft-btn--icon": ftBtnIcon,
  ".ft-btn--ghost": ftBtnGhost,
  ".ft-btn--menu": {
    ...omitConditions(ftBtnMenu),
    '&[aria-expanded="true"]': ftBtnMenu._expanded,
  },
  ".ft-btn--panel": ftBtnPanel,
  ".ft-btn--panel-primary": ftBtnPanelPrimary,

  ".ark-input": {
    ...omitConditions(arkInputBase),
    "&:hover": arkInputBase._hover,
    "&:focus": arkInputBase._focus,
  },
  ".ark-input--compact": arkInputCompact,
  ".ark-input--plain": arkInputPlain,

  ".settings-toolbar-btn": settingsToolbarBtnBase,
  ".settings-toolbar-btn.primary": settingsToolbarBtnPrimary,
  ".settings-toolbar-btn.cancel": settingsToolbarBtnCancel,

  ".ft-inline-form-panel": ftInlineFormPanel,
  ".ft-section-title": ftSectionTitle,
  ".ft-hint": ftHint,

  ".ft-text-muted": ftTextMuted,
  ".ft-text-faint": ftTextFaint,
  ".ft-text-secondary": ftTextSecondary,
  ".ft-text-dim": ftTextDim,
  ".ft-text-danger": ftTextDanger,
  ".ft-text-success": ftTextSuccess,
  ".ft-text-accent": ftTextAccent,

  ".ft-hamburger": {
    position: "relative",
    display: "block",
    width: "18px",
    height: "14px",
  },
  ".ft-hamburger__bar": {
    position: "absolute",
    left: 0,
    width: "100%",
    height: "2px",
    borderRadius: "4px",
    background: "currentColor",
    transformOrigin: "center",
    transition:
      "transform 0.28s cubic-bezier(0.4, 0, 0.2, 1), opacity 0.2s ease",
    "&:nth-child(1)": { top: 0 },
    "&:nth-child(2)": { top: "6px" },
    "&:nth-child(3)": { top: "12px" },
  },
  '.ft-btn--menu[aria-expanded="true"] .ft-hamburger__bar:nth-child(1)': {
    transform: "translateY(6px) rotate(45deg)",
  },
  '.ft-btn--menu[aria-expanded="true"] .ft-hamburger__bar:nth-child(2)': {
    opacity: 0,
    transform: "scaleX(0.4)",
  },
  '.ft-btn--menu[aria-expanded="true"] .ft-hamburger__bar:nth-child(3)': {
    transform: "translateY(-6px) rotate(-45deg)",
  },
  "@media (prefers-reduced-motion: reduce)": {
    ".ft-btn--menu, .ft-hamburger__bar": {
      transition: "none",
    },
  },

  ".ft-menu-item": {
    display: "flex",
    alignItems: "center",
    width: "100%",
    height: "40px",
    minHeight: "40px",
    margin: 0,
    paddingInline: "12px",
    paddingBlock: 0,
    border: "none",
    borderRadius: "6px",
    background: "transparent",
    fontFamily: "inherit",
    fontSize: "0.85rem",
    fontWeight: "600",
    textAlign: "left",
    cursor: "pointer",
    boxSizing: "border-box",
    touchAction: "manipulation",
  },
});
