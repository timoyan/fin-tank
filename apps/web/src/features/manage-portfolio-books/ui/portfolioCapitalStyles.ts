import type React from "react";
import { panelBtnGhost, panelInputStyle } from "@/shared/ui/panelControlStyles";
import { ft } from "@/shared/ui/tokens";

export { todayLocalYmd } from "@/shared/model/finance/scheduleTime";

export const inputStyle = panelInputStyle;

export const btnGhost: React.CSSProperties = {
  ...panelBtnGhost,
  padding: `${ft.space1} ${ft.space3}`,
  fontSize: ft.fontSm,
  minHeight: undefined,
};

export { capitalKindLabel as kindLabel } from "./portfolioCapitalLabels";
