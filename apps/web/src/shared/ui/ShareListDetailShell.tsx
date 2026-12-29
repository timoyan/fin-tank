import type React from "react";

export type ShareListDetailShellProps = {
  list: React.ReactNode;
  detail: React.ReactNode;
  isMobile: boolean;
  hasSelection: boolean;
  onBack?: () => void;
  backLabel?: string;
};

const mobileSlot: React.CSSProperties = {
  flex: 1,
  minHeight: 0,
  width: "100%",
  display: "flex",
  flexDirection: "column",
};

const desktopGrid: React.CSSProperties = {
  flex: 1,
  minHeight: 0,
  display: "grid",
  gridTemplateColumns: "minmax(260px, 340px) minmax(0, 1fr)",
  gap: "1.25rem",
  overflow: "hidden",
};

export function ShareListDetailShell({
  list,
  detail,
  isMobile,
  hasSelection,
  onBack,
  backLabel,
}: ShareListDetailShellProps) {
  if (isMobile) {
    if (!hasSelection) {
      return (
        <div style={mobileSlot}>
          <div style={{ flex: 1, minHeight: 0 }}>{list}</div>
        </div>
      );
    }
    return (
      <div style={{ ...mobileSlot, overflow: "hidden" }}>
        {onBack && backLabel ? (
          <button
            type="button"
            onClick={onBack}
            aria-label={backLabel}
            style={{
              display: "inline-flex",
              alignItems: "center",
              minHeight: 44,
              padding: "6px 10px",
              marginBottom: 8,
              borderRadius: 8,
              border: "1px solid var(--ft-border-muted)",
              background: "var(--ft-glass-bg)",
              color: "var(--ft-accent-pale)",
              fontSize: "0.8rem",
              fontWeight: 600,
              cursor: "pointer",
              boxSizing: "border-box",
              flexShrink: 0,
              alignSelf: "flex-start",
            }}
          >
            {backLabel}
          </button>
        ) : null}
        <div
          style={{
            flex: 1,
            minHeight: 0,
            minWidth: 0,
            display: "flex",
            flexDirection: "column",
            overflow: "hidden",
          }}
        >
          {detail}
        </div>
      </div>
    );
  }

  return (
    <div style={desktopGrid}>
      <div style={{ minHeight: 0, height: "100%" }}>{list}</div>
      <div style={{ minHeight: 0, height: "100%", minWidth: 0 }}>{detail}</div>
    </div>
  );
}
