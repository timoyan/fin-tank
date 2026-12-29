import type React from "react";
import {
  panelBtnCancel,
  panelBtnGhost,
  panelBtnPrimary,
  panelSectionTitle,
} from "@/shared/ui/panelControlStyles";
import { ft } from "@/shared/ui/tokens";

/** 對齊 shared `panelControlStyles`；觸控列用較高 minHeight */
export const btnGhost: React.CSSProperties = {
  ...panelBtnGhost,
  minHeight: 44,
};

export const btnPrimary: React.CSSProperties = {
  ...panelBtnPrimary,
  minHeight: 44,
};

export const btnSuccess: React.CSSProperties = {
  ...btnGhost,
  border: `1px solid ${ft.accentSoft}`,
  background: ft.accentSoft,
  color: ft.successPale,
  fontWeight: 600,
};

export const btnCancel: React.CSSProperties = {
  ...panelBtnCancel,
  minHeight: 44,
};

export const sectionTitle: React.CSSProperties = {
  ...panelSectionTitle,
  margin: "0 0 0.5rem",
};

export const sectionTitleWarn: React.CSSProperties = {
  ...sectionTitle,
  color: ft.warning,
};

export const panelTitle: React.CSSProperties = {
  margin: 0,
  fontSize: "0.95rem",
  color: ft.textSecondary,
  fontWeight: 600,
};

export const fieldLabel: React.CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: ft.space1,
  fontSize: ft.fontMd,
  color: ft.textDim,
  minWidth: 0,
  maxWidth: "100%",
};

export const mutedText: React.CSSProperties = {
  margin: "1rem 0",
  color: ft.textFaint,
  fontSize: "0.8rem",
  textAlign: "center",
};

export const formCardStyle: React.CSSProperties = {
  padding: ft.space7,
  display: "flex",
  flexDirection: "column",
  gap: ft.fontBase,
  width: "100%",
  boxSizing: "border-box",
};

export const panelShellStyle: React.CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: "1.25rem",
  padding: "1.25rem",
  boxSizing: "border-box",
};

export const actionRowStyle: React.CSSProperties = {
  display: "flex",
  gap: "0.5rem",
  marginTop: "0.5rem",
  flexWrap: "wrap",
};
