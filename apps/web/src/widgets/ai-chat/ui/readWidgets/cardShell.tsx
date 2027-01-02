import type { CSSProperties, ReactNode } from "react";
import { Link } from "react-router-dom";
import { ellipsisLabel, tabular } from "./formatHelpers";

export function ReadWidgetCard({
  ariaLabel,
  children,
  shortcutTo,
  shortcutLabel,
  dock,
  onNavigate,
}: {
  ariaLabel: string;
  children: ReactNode;
  shortcutTo: string;
  shortcutLabel: string;
  dock: "desk" | "phone";
  onNavigate: () => void;
}) {
  const shortcutStyle: CSSProperties =
    dock === "phone"
      ? { minHeight: "var(--ft-touch-min)" }
      : { minHeight: "var(--ft-control-h)" };

  return (
    <section
      aria-label={ariaLabel}
      className="glass-panel-light"
      style={{
        marginTop: "var(--ft-space-2)",
        padding: "var(--ft-space-3)",
        background: "var(--ft-surface-raised)",
        border: "1px solid var(--ft-border)",
        borderRadius: "var(--ft-radius-lg)",
        display: "flex",
        flexDirection: "column",
        gap: "var(--ft-space-2)",
        maxWidth: "100%",
        minWidth: 0,
      }}
    >
      {children}
      <Link
        to={shortcutTo}
        onClick={onNavigate}
        className="ft-btn ft-btn--ghost"
        style={{
          ...shortcutStyle,
          alignSelf: "flex-start",
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          padding: "0 var(--ft-space-3)",
          fontSize: "var(--ft-font-xs)",
          color: "var(--ft-accent-text)",
        }}
      >
        {shortcutLabel}
      </Link>
    </section>
  );
}

export const kpiRowStyle: CSSProperties = {
  display: "flex",
  flexWrap: "wrap",
  gap: "var(--ft-space-2)",
};

export function Kpi({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone?: "income" | "expense" | "default";
}) {
  const color =
    tone === "income"
      ? "var(--ft-income-text)"
      : tone === "expense"
        ? "var(--ft-expense-text)"
        : "var(--ft-text)";
  return (
    <div style={{ minWidth: 0, flex: "1 1 88px" }}>
      <div
        style={{
          fontSize: "var(--ft-font-xs)",
          color: "var(--ft-text-muted)",
          ...ellipsisLabel,
        }}
      >
        {label}
      </div>
      <div style={{ fontWeight: 600, color, ...tabular, ...ellipsisLabel }}>
        {value}
      </div>
    </div>
  );
}
