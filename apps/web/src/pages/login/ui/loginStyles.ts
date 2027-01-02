import type React from "react";

export const linkBtnStyle: React.CSSProperties = {
  background: "transparent",
  border: "none",
  color: "var(--ft-accent-text)",
  fontSize: "0.8rem",
  cursor: "pointer",
  textAlign: "left",
  padding: 0,
};

export const noticeStyle: React.CSSProperties = {
  margin: 0,
  fontSize: "0.8rem",
  color: "var(--ft-text-secondary)",
  lineHeight: 1.45,
};

export const errorBoxStyle: React.CSSProperties = {
  fontSize: "0.8rem",
  color: "var(--ft-danger-pale)",
  background: "var(--ft-danger-soft)",
  border: "1px solid var(--ft-danger-border)",
  borderRadius: "8px",
  padding: "10px 12px",
  lineHeight: 1.45,
};
