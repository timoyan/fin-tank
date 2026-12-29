import type React from "react";
import type { PortfolioAssetClass } from "@/shared/model/finance/types";
import {
  panelBtnGhost,
  panelBtnPrimary,
  panelInputStyle,
} from "@/shared/ui/panelControlStyles";
import { ft } from "@/shared/ui/tokens";

export type DialogMode =
  | null
  | "add"
  | "buy"
  | "sell"
  | "dividend"
  | "price"
  | "dataSource"
  | "deleteInstrument";
export type AssetFilter = "all" | PortfolioAssetClass;

export const ASSET_FILTERS: { value: AssetFilter; label: string }[] = [
  { value: "all", label: "全部" },
  { value: "stock", label: "股票" },
  { value: "etf", label: "ETF" },
  { value: "fund", label: "基金" },
];

export const ASSET_CLASS_OPTIONS = [
  { value: "stock", label: "股票" },
  { value: "etf", label: "ETF" },
  { value: "fund", label: "基金" },
];

export const inputStyle = panelInputStyle;
export const btnGhost = panelBtnGhost;
export const btnPrimary = panelBtnPrimary;

export const chipStyle = (active: boolean): React.CSSProperties => ({
  padding: `${ft.space1} ${ft.space4}`,
  borderRadius: 999,
  border: active ? `1px solid ${ft.accentSoft}` : `1px solid ${ft.borderMuted}`,
  background: active ? ft.accentSoft : "transparent",
  color: active ? ft.accentPale : ft.textMuted,
  cursor: "pointer",
  fontSize: ft.fontMd,
  fontWeight: 600,
});
