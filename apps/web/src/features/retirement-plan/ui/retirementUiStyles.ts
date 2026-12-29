import type React from "react";
import { ft } from "@/shared/ui/tokens";

/** Shared styling primitives for retirement-plan UI aligned with fin-tank tokens. */

export const retirementSectionStyle: React.CSSProperties = {
  padding: "18px 20px",
  borderRadius: ft.radiusLg,
  display: "flex",
  flexDirection: "column",
  gap: "14px",
};

export const retirementSubCardStyle: React.CSSProperties = {
  padding: "14px 16px",
  borderRadius: ft.radiusMd,
  display: "flex",
  flexDirection: "column",
  gap: "10px",
};

export const retirementCardTitleStyle: React.CSSProperties = {
  margin: 0,
  fontSize: "0.95rem",
  fontWeight: 700,
  color: ft.text,
  lineHeight: 1.35,
};

export const retirementHintStyle: React.CSSProperties = {
  margin: "4px 0 0",
  fontSize: "0.8125rem",
  color: ft.textMuted,
  lineHeight: 1.5,
};

export const retirementFieldLabelStyle: React.CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: "6px",
  fontSize: "0.8125rem",
  fontWeight: 500,
  color: ft.textSecondary,
  minWidth: 0,
};

export const retirementPrimaryBtnStyle: React.CSSProperties = {
  background: ft.accent,
  borderColor: ft.accent,
  color: "var(--ft-on-rail)",
};

export const retirementRowActionBtnStyle: React.CSSProperties = {
  minHeight: 34,
  paddingInline: "12px",
  fontSize: "0.8125rem",
};

export const retirementDeleteBtnStyle: React.CSSProperties = {
  minHeight: 34,
  paddingInline: "12px",
  fontSize: "0.8125rem",
  color: ft.dangerText,
  borderColor: ft.dangerBorder,
};

export const retirementCheckboxStyle: React.CSSProperties = {
  width: 16,
  height: 16,
  accentColor: ft.accent,
  cursor: "pointer",
  flexShrink: 0,
};

export const tabularNumStyle: React.CSSProperties = {
  fontVariantNumeric: "tabular-nums",
};
