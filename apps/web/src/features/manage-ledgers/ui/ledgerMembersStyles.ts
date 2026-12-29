import type React from "react";
import { panelInputStyle } from "@/shared/ui/panelControlStyles";
import { memberRoleLabel } from "./ledgerMembersLabels";

export const roleLabel = memberRoleLabel;

export const panelStyle: React.CSSProperties = {
  marginTop: 0,
  padding: "4px",
  borderRadius: "10px",
  border: "1px solid var(--ft-accent-soft)",
  background: "var(--ft-accent-soft)",
  display: "flex",
  flexDirection: "column",
  gap: 0,
};

export const accordionTrigger: React.CSSProperties = {
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  gap: "10px",
  width: "100%",
  padding: "10px 12px",
  margin: 0,
  border: "none",
  borderRadius: "8px",
  background: "transparent",
  color: "inherit",
  cursor: "pointer",
  textAlign: "left",
  fontFamily: "inherit",
};

export const accordionBody: React.CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: "10px",
  padding: "0 12px 12px",
};

export const chevronWrapStyle: React.CSSProperties = {
  color: "var(--ft-accent-text)",
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  flexShrink: 0,
  width: 28,
  height: 28,
  transition: "transform 0.15s ease",
};

export const headerRow: React.CSSProperties = {
  display: "flex",
  alignItems: "center",
  gap: "8px",
  flexWrap: "wrap",
  minWidth: 0,
};

export const titleStyle: React.CSSProperties = {
  fontWeight: 600,
  fontSize: "0.9rem",
  color: "var(--ft-accent-text)",
};

export const summaryStyle: React.CSSProperties = {
  fontSize: "0.7rem",
  color: "var(--ft-text-muted)",
};

export const hintStyle: React.CSSProperties = {
  margin: 0,
  fontSize: "0.7rem",
  color: "var(--ft-text-faint)",
  lineHeight: 1.4,
};

export const sectionLabel: React.CSSProperties = {
  fontSize: "0.7rem",
  fontWeight: 600,
  color: "var(--ft-text-muted)",
  letterSpacing: "0.02em",
};

export const listStyle: React.CSSProperties = {
  margin: 0,
  padding: 0,
  listStyle: "none",
  display: "flex",
  flexDirection: "column",
  gap: "8px",
};

export const emptyStyle: React.CSSProperties = {
  fontSize: "0.75rem",
  color: "var(--ft-text-faint)",
};

export const memberRow: React.CSSProperties = {
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  gap: "10px",
  padding: "8px 10px",
  borderRadius: "8px",
  background: "var(--ft-glass-bg)",
  border: "1px solid var(--ft-hover-wash)",
  flexWrap: "wrap",
};

export const memberMeta: React.CSSProperties = {
  display: "flex",
  alignItems: "center",
  gap: "8px",
  minWidth: 0,
  flex: "1 1 auto",
};

export const memberName: React.CSSProperties = {
  fontSize: "0.85rem",
  color: "var(--ft-text-secondary)",
  fontWeight: 500,
  display: "inline-flex",
  alignItems: "center",
  gap: "6px",
  minWidth: 0,
};

export const youTag: React.CSSProperties = {
  fontSize: "0.65rem",
  fontWeight: 600,
  color: "var(--ft-text-muted)",
  background: "var(--ft-border-subtle)",
  borderRadius: "4px",
  padding: "1px 5px",
};

export function rolePill(role: string): React.CSSProperties {
  const isOwnerRole = role === "owner";
  const isMemberTag = role === "member";
  const isGuestTag = role === "guest";
  return {
    fontSize: "0.65rem",
    fontWeight: 600,
    color: isOwnerRole
      ? "var(--ft-warning)"
      : isGuestTag
        ? "var(--ft-accent-text)"
        : isMemberTag
          ? "var(--ft-accent-text)"
          : "var(--ft-text-muted)",
    background: isOwnerRole
      ? "var(--ft-accent-soft)"
      : isGuestTag
        ? "var(--ft-accent-soft)"
        : isMemberTag
          ? "var(--ft-accent-soft)"
          : "var(--ft-border-subtle)",
    borderRadius: "4px",
    padding: "2px 6px",
    whiteSpace: "nowrap",
  };
}

export const memberActions: React.CSSProperties = {
  display: "flex",
  alignItems: "center",
  gap: "8px",
  flex: "0 0 auto",
};

/** 避免 AppSelect 預設 width:100% 在橫列被擠成直書 */
export const roleSelectStyle: React.CSSProperties = {
  width: "6.5rem",
  minWidth: "6.5rem",
  flex: "0 0 auto",
};

export const divider: React.CSSProperties = {
  height: 1,
  background: "var(--ft-border-subtle)",
  margin: "2px 0",
};

export const formStyle: React.CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: "8px",
};

export const fieldLabel: React.CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: 4,
  fontSize: "0.7rem",
  color: "var(--ft-text-muted)",
};

export const inputStyle = panelInputStyle;

export const primaryBtn: React.CSSProperties = {
  padding: "10px 12px",
  background: "var(--ft-accent-strong)",
  color: "var(--ft-on-rail)",
  border: "none",
  borderRadius: "6px",
  cursor: "pointer",
  fontWeight: 600,
  fontSize: "0.8rem",
  marginTop: 2,
};

export const ghostBtn: React.CSSProperties = {
  padding: "6px 10px",
  fontSize: "0.75rem",
  background: "transparent",
  border: "1px solid var(--ft-border-subtle)",
  color: "var(--ft-text-dim)",
  borderRadius: "6px",
  cursor: "pointer",
  whiteSpace: "nowrap",
  flex: "0 0 auto",
};

export const tokenBox: React.CSSProperties = {
  padding: "10px",
  borderRadius: "8px",
  background: "var(--ft-overlay-scrim)",
  border: "1px solid var(--ft-accent-soft)",
  display: "flex",
  flexDirection: "column",
  gap: "8px",
};

export const tokenWarn: React.CSSProperties = {
  fontSize: "0.7rem",
  color: "var(--ft-warning)",
  fontWeight: 600,
};

export const tokenUrl: React.CSSProperties = {
  fontSize: "0.7rem",
  wordBreak: "break-all",
  color: "var(--ft-text-dim)",
  lineHeight: 1.4,
};

export const inviteRow: React.CSSProperties = {
  display: "flex",
  gap: 10,
  alignItems: "center",
  fontSize: "0.75rem",
  padding: "8px 10px",
  borderRadius: "8px",
  background: "var(--ft-glass-bg)",
  border: "1px solid var(--ft-hover-wash)",
};

export const pauseRowStyle: React.CSSProperties = {
  display: "flex",
  alignItems: "center",
  gap: "10px",
  padding: "10px 12px",
  borderRadius: "8px",
  background: "var(--ft-glass-bg)",
  border: "1px solid var(--ft-hover-wash)",
};

export function pauseBtnStyle(paused: boolean): React.CSSProperties {
  return {
    ...ghostBtn,
    borderColor: paused ? "var(--ft-accent-soft)" : "var(--ft-accent-soft)",
    color: paused ? "var(--ft-success-pale)" : "var(--ft-warning-text)",
  };
}

export const msgStyle: React.CSSProperties = {
  fontSize: "0.75rem",
  color: "var(--ft-accent-text)",
};
