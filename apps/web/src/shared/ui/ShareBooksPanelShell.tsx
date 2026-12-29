import type React from "react";
import { useTranslation } from "react-i18next";

export type ShareBooksPanelShellProps = {
  title: string;
  subtitle: string;
  loadError?: string | null;
  onCreateNew?: () => void;
  statusFilter: "open" | "closed";
  onStatusFilterChange: (next: "open" | "closed") => void;
  openCount: number;
  closedCount: number;
  filterGroupLabel: string;
  closedFilterLabel: string;
  isEmpty: boolean;
  emptyOpenMessage: string;
  emptyClosedMessage: string;
  children: React.ReactNode;
};

/** Left-column list shell shared across LedgerBooksPanel and PortfolioBooksPanel. */
export function ShareBooksPanelShell({
  title,
  subtitle,
  loadError = null,
  onCreateNew,
  statusFilter,
  onStatusFilterChange,
  openCount,
  closedCount,
  filterGroupLabel,
  closedFilterLabel,
  isEmpty,
  emptyOpenMessage,
  emptyClosedMessage,
  children,
}: ShareBooksPanelShellProps) {
  const { t } = useTranslation("share");
  return (
    <div
      className="glass-panel"
      style={{
        padding: "1.5rem",
        display: "flex",
        flexDirection: "column",
        gap: "1rem",
        height: "100%",
        boxSizing: "border-box",
        overflow: "hidden",
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexShrink: 0,
        }}
      >
        <h2
          style={{
            margin: 0,
            fontSize: "1.25rem",
            color: "var(--ft-accent-text)",
            fontWeight: "bold",
          }}
        >
          {title}
        </h2>
        <button
          type="button"
          className="settings-toolbar-btn primary"
          onClick={() => onCreateNew?.()}
        >
          {t("shell.new")}
        </button>
      </div>
      {loadError ? (
        <p
          role="status"
          style={{
            color: "var(--ft-danger-text)",
            margin: 0,
            fontSize: "0.85rem",
            flexShrink: 0,
          }}
        >
          {loadError}
        </p>
      ) : null}
      <p
        style={{
          margin: 0,
          fontSize: "0.75rem",
          color: "var(--ft-text-muted)",
          flexShrink: 0,
        }}
      >
        {subtitle}
      </p>

      <fieldset
        aria-label={filterGroupLabel}
        style={{
          display: "flex",
          gap: "6px",
          flexShrink: 0,
          border: "none",
          margin: 0,
          padding: 0,
        }}
      >
        <button
          type="button"
          aria-pressed={statusFilter === "open"}
          onClick={() => onStatusFilterChange("open")}
          style={filterBtnStyle(statusFilter === "open")}
        >
          {t("shell.activeWithCount", { count: openCount })}
        </button>
        <button
          type="button"
          aria-pressed={statusFilter === "closed"}
          onClick={() => onStatusFilterChange("closed")}
          style={filterBtnStyle(statusFilter === "closed")}
        >
          {t("shell.closedWithCount", {
            label: closedFilterLabel,
            count: closedCount,
          })}
        </button>
      </fieldset>

      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: "8px",
          flex: 1,
          minHeight: 0,
          overflowY: "auto",
          overscrollBehavior: "contain",
        }}
      >
        {isEmpty ? (
          <div style={{ color: "var(--ft-text-faint)", fontSize: "0.85rem" }}>
            {statusFilter === "closed" ? emptyClosedMessage : emptyOpenMessage}
          </div>
        ) : (
          children
        )}
      </div>
    </div>
  );
}

export const shareCardStatusOpenStyle: React.CSSProperties = {
  fontSize: "0.65rem",
  fontWeight: 600,
  whiteSpace: "nowrap",
  color: "var(--ft-text-muted)",
};

export const shareCardStatusClosedStyle: React.CSSProperties = {
  fontSize: "0.65rem",
  fontWeight: 600,
  whiteSpace: "nowrap",
  color: "var(--ft-text-faint)",
};

function filterBtnStyle(active: boolean): React.CSSProperties {
  return {
    padding: "4px 10px",
    borderRadius: "6px",
    fontSize: "0.75rem",
    fontWeight: 600,
    cursor: "pointer",
    border: active
      ? "1px solid var(--ft-accent-border)"
      : "1px solid var(--ft-hover-wash)",
    background: active ? "var(--ft-accent-soft)" : "transparent",
    color: active ? "var(--ft-accent-text)" : "var(--ft-text-muted)",
  };
}
