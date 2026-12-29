import type React from "react";
import { ft } from "@/shared/ui/tokens";

/**
 * Shared inline control skins for drawers/panels that still need CSSProperties.
 * Prefer CSS classes / recipes (`.ark-input`, `.ft-btn--panel`, `ftBtn`／`arkInput` from `@/shared/ui/panda`,
 * `.ft-section-title`, `.ft-inline-form-panel`) when markup allows.
 */

/** Login / forgot / reset / change-password text fields. */
export const authFieldStyle: React.CSSProperties = {
  width: "100%",
  padding: "10px 12px",
  borderRadius: "var(--ft-radius-md)",
  border: "1px solid var(--ft-border-muted)",
  background: "var(--ft-glass-bg)",
  color: "var(--ft-text)",
  boxSizing: "border-box",
};

export const panelInputStyle: React.CSSProperties = {
  padding: ft.space3,
  borderRadius: ft.radiusSm,
  border: `1px solid ${ft.glassBorder}`,
  background: ft.overlayScrim,
  color: ft.text,
  width: "100%",
  boxSizing: "border-box",
  minHeight: 36,
};

export const panelBtnGhost: React.CSSProperties = {
  padding: `${ft.space2} ${ft.space4}`,
  borderRadius: ft.radiusSm,
  border: `1px solid ${ft.glassBorder}`,
  background: "transparent",
  color: ft.textDim,
  cursor: "pointer",
  fontSize: ft.fontMd,
  minHeight: 36,
  whiteSpace: "nowrap",
  fontFamily: "inherit",
};

export const panelBtnPrimary: React.CSSProperties = {
  ...panelBtnGhost,
  border: `1px solid ${ft.accentBorder}`,
  background: ft.accentSoft,
  color: ft.accentText,
  fontWeight: 600,
};

export const panelBtnCancel: React.CSSProperties = {
  ...panelBtnGhost,
  border: `1px solid ${ft.dangerBorder}`,
  background: ft.dangerSoft,
  color: ft.dangerPale,
  fontWeight: 600,
};

export const panelSectionTitle: React.CSSProperties = {
  margin: 0,
  fontSize: ft.fontSm,
  color: ft.textMuted,
  fontWeight: 600,
  letterSpacing: "0.02em",
};
