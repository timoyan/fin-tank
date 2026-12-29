import type React from "react";

/** Keep previous content visible; dim while refetching (no layout swap). */
export const PARTIAL_LOAD_BUSY_OPACITY = 0.65;

export function partialLoadBusyStyle(
  busy: boolean,
  extra?: React.CSSProperties,
): React.CSSProperties {
  return {
    transition: "opacity 0.15s ease",
    ...(busy ? { opacity: PARTIAL_LOAD_BUSY_OPACITY } : null),
    ...extra,
  };
}

const overlayStyle: React.CSSProperties = {
  position: "absolute",
  inset: 0,
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  pointerEvents: "auto",
  background: "color-mix(in srgb, var(--ft-glass-bg) 55%, transparent)",
};

/**
 * Covers one section while its data is in flight so the controls underneath
 * cannot be clicked.
 */
export function BlockBusy({
  busy,
  label = "載入中…",
  className,
  testId,
  style,
  children,
}: {
  busy: boolean;
  label?: string;
  className?: string;
  testId?: string;
  style?: React.CSSProperties;
  children: React.ReactNode;
}) {
  return (
    <div
      className={className}
      data-testid={testId}
      aria-busy={busy || undefined}
      style={{
        ...style,
        position: "relative",
        ...(busy ? { pointerEvents: "none" } : null),
      }}
    >
      {children}
      {busy ? (
        <div role="status" aria-label={label} style={overlayStyle}>
          <svg
            className="ft-spin"
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden
          >
            <circle
              cx="12"
              cy="12"
              r="8"
              stroke="var(--ft-border)"
              strokeWidth="2.5"
            />
            <path
              d="M12 4a8 8 0 0 1 8 8"
              stroke="var(--ft-accent-text)"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
          </svg>
        </div>
      ) : null}
    </div>
  );
}

const barStyle: React.CSSProperties = {
  height: 44,
  borderRadius: 8,
  background: "var(--ft-hover-wash)",
  flexShrink: 0,
};

/**
 * Cold-start placeholder: fixed-height bars so the panel does not jump
 * when real rows arrive. Prefer keep-content + busy when data already exists.
 */
export function PartialLoadBars({
  rows = 6,
  minHeight = 280,
  label = "載入中…",
}: {
  rows?: number;
  minHeight?: number;
  label?: string;
}) {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label={label}
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 8,
        minHeight,
        boxSizing: "border-box",
      }}
    >
      {Array.from({ length: rows }, (_, i) => (
        // Static placeholder bars; order never changes.
        // biome-ignore lint/suspicious/noArrayIndexKey: fixed skeleton slots
        <div key={i} aria-hidden style={barStyle} />
      ))}
    </div>
  );
}
