import type React from "react";
import { panelBtnGhost, panelInputStyle } from "@/shared/ui/panelControlStyles";
import { ft } from "@/shared/ui/tokens";

export { todayLocalYmd } from "@/shared/model/finance/scheduleTime";

export const inputStyle = panelInputStyle;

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

export const btnGhost: React.CSSProperties = {
  ...panelBtnGhost,
  padding: `${ft.space1} ${ft.space3}`,
  fontSize: ft.fontSm,
  minHeight: undefined,
};
