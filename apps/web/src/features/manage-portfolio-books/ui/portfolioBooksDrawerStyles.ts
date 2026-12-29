import type React from "react";
import {
  panelBtnGhost,
  panelBtnPrimary,
  panelInputStyle,
  panelSectionTitle,
} from "@/shared/ui/panelControlStyles";
import { ft } from "@/shared/ui/tokens";

export { todayLocalYmd } from "@/shared/model/finance/scheduleTime";

export const inputStyle = panelInputStyle;
export const btnGhost: React.CSSProperties = {
  ...panelBtnGhost,
  padding: `${ft.space1} ${ft.space3}`,
  fontSize: ft.fontSm,
  minHeight: undefined,
};
export const btnPrimary = panelBtnPrimary;
export const sectionTitle = panelSectionTitle;

export const closeBtnStyle: React.CSSProperties = {
  background: "transparent",
  border: `1px solid ${ft.dangerBorder}`,
  color: ft.dangerPale,
  borderRadius: ft.radiusSm,
  padding: `${ft.space1} ${ft.space4}`,
  cursor: "pointer",
  fontSize: ft.fontMd,
  fontWeight: 600,
  whiteSpace: "nowrap",
};

export const backBtnStyle: React.CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  minHeight: 44,
  padding: `${ft.space2} ${ft.space4}`,
  borderRadius: 8,
  border: `1px solid ${ft.borderMuted}`,
  background: ft.glassBg,
  color: ft.accentPale,
  fontSize: "0.8rem",
  fontWeight: 600,
  cursor: "pointer",
  boxSizing: "border-box",
  flexShrink: 0,
};

export const manageBtnStyle: React.CSSProperties = {
  flexShrink: 0,
  alignSelf: "flex-start",
  padding: `${ft.space3} ${ft.space5}`,
  borderRadius: ft.radiusMd,
  border: `1px solid ${ft.borderMuted}`,
  background: ft.glassBg,
  color: ft.accentPale,
  fontSize: "0.8rem",
  fontWeight: 600,
  cursor: "pointer",
  boxSizing: "border-box",
};

export function tabBtnStyle(active: boolean): React.CSSProperties {
  return {
    appearance: "none",
    background: "transparent",
    border: "none",
    borderBottom: active
      ? `2px solid ${ft.accentStrong}`
      : "2px solid transparent",
    color: active ? ft.accentText : ft.textFaint,
    cursor: "pointer",
    fontSize: "0.8rem",
    fontWeight: 500,
    padding: "0.55rem 0.75rem",
    marginBottom: -1,
    whiteSpace: "nowrap",
    fontFamily: "inherit",
  };
}
