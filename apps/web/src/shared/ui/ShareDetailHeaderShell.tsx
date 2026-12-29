import type React from "react";
import { useTranslation } from "react-i18next";

export type ShareDetailHeaderShellProps = {
  isMobile: boolean;
  isInline: boolean;
  backLabel: string;
  backAriaLabel: string;
  onBackToList: () => void;
  onMobileBack?: () => void;
  onClose: () => void;
  closeAriaLabel?: string;
  showAboveTitleBack?: boolean;
  showRightBackButton?: boolean;
  showDesktopCloseButton?: boolean;
  title: React.ReactNode;
  mobileTitle?: React.ReactNode;
  subtitle?: React.ReactNode;
  mobileSubtitle?: React.ReactNode;
  showCloseContainer?: boolean;
  closeContainerLabel?: string;
  onCloseContainer?: () => void;
  showReopenContainer?: boolean;
  reopenContainerLabel?: string;
  onReopenContainer?: () => void;
};

const mobileBackBtnStyle: React.CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  minHeight: 44,
  padding: "6px 10px",
  borderRadius: 8,
  border: "1px solid var(--ft-border-muted)",
  background: "var(--ft-glass-bg)",
  color: "var(--ft-accent-pale)",
  fontSize: "0.8rem",
  fontWeight: 600,
  cursor: "pointer",
  boxSizing: "border-box",
  flexShrink: 0,
};

/** Responsive detail header shell shared by LedgerBooksDrawerHeader and PortfolioBookSelectedHeader. */
export function ShareDetailHeaderShell({
  isMobile,
  isInline,
  backLabel,
  backAriaLabel,
  onBackToList,
  onMobileBack,
  onClose,
  closeAriaLabel,
  showAboveTitleBack = false,
  showRightBackButton = false,
  showDesktopCloseButton = false,
  title,
  mobileTitle,
  subtitle,
  mobileSubtitle,
  showCloseContainer = false,
  closeContainerLabel,
  onCloseContainer,
  showReopenContainer = false,
  reopenContainerLabel,
  onReopenContainer,
}: ShareDetailHeaderShellProps) {
  const { t } = useTranslation(["common", "share"]);
  const resolvedCloseAriaLabel = closeAriaLabel ?? t("common:close");
  const resolvedCloseContainerLabel = closeContainerLabel ?? t("common:close");
  const resolvedReopenContainerLabel =
    reopenContainerLabel ?? t("share:shell.reopen");
  const compact = isMobile && isInline;

  const ownerStatusAction =
    showCloseContainer && onCloseContainer ? (
      <button
        type="button"
        onClick={onCloseContainer}
        style={{
          background: "transparent",
          border: "1px solid var(--ft-danger-border)",
          color: "var(--ft-danger-pale)",
          borderRadius: "6px",
          padding: compact ? "6px 8px" : "4px 10px",
          cursor: "pointer",
          fontSize: compact ? "0.7rem" : "0.75rem",
          fontWeight: 600,
          whiteSpace: "nowrap",
          flexShrink: 0,
        }}
      >
        {resolvedCloseContainerLabel}
      </button>
    ) : showReopenContainer && onReopenContainer ? (
      <button
        type="button"
        onClick={onReopenContainer}
        style={{
          background: "transparent",
          border: "1px solid var(--ft-accent-soft)",
          color: "var(--ft-success-pale)",
          borderRadius: "6px",
          padding: compact ? "6px 8px" : "4px 10px",
          cursor: "pointer",
          fontSize: compact ? "0.7rem" : "0.75rem",
          fontWeight: 600,
          whiteSpace: "nowrap",
          flexShrink: 0,
        }}
      >
        {resolvedReopenContainerLabel}
      </button>
    ) : null;

  return (
    <div
      style={{
        padding: compact ? "0.65rem 0.75rem" : "1.25rem 1.5rem",
        borderBottom: "1px solid var(--ft-border)",
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        gap: "8px",
        flexShrink: 0,
      }}
    >
      {compact ? (
        <>
          <button
            type="button"
            onClick={onMobileBack || onBackToList}
            aria-label={backAriaLabel}
            style={mobileBackBtnStyle}
          >
            {backLabel}
          </button>
          <div style={{ flex: 1, minWidth: 0 }}>
            <h3
              style={{
                margin: 0,
                color: "var(--ft-accent-text)",
                fontSize: "0.95rem",
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }}
            >
              {mobileTitle ?? title}
            </h3>
            {mobileSubtitle ? (
              <p
                style={{
                  margin: "2px 0 0",
                  fontSize: "0.65rem",
                  color: "var(--ft-text-muted)",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                }}
              >
                {mobileSubtitle}
              </p>
            ) : null}
          </div>
          {ownerStatusAction}
        </>
      ) : (
        <>
          <div style={{ flex: 1, minWidth: 0 }}>
            {showAboveTitleBack ? (
              <button
                type="button"
                aria-label={backAriaLabel}
                onClick={onBackToList}
                style={{ ...mobileBackBtnStyle, marginBottom: 8 }}
              >
                {backLabel}
              </button>
            ) : null}
            <h3 style={{ margin: 0, color: "var(--ft-accent-text)" }}>
              {title}
            </h3>
            {subtitle ? (
              <p
                style={{
                  margin: "4px 0 0",
                  fontSize: "0.75rem",
                  color: "var(--ft-text-muted)",
                }}
              >
                {subtitle}
              </p>
            ) : null}
          </div>
          <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
            {ownerStatusAction}
            {showRightBackButton ? (
              <button
                type="button"
                onClick={onBackToList}
                style={{
                  background: "transparent",
                  border: "1px solid var(--ft-border-muted)",
                  color: "var(--ft-text-muted)",
                  borderRadius: "6px",
                  padding: "4px 10px",
                  cursor: "pointer",
                  fontSize: "0.75rem",
                }}
              >
                {t("share:shell.backShort")}
              </button>
            ) : null}
            {showDesktopCloseButton ? (
              <button
                type="button"
                onClick={onClose}
                aria-label={resolvedCloseAriaLabel}
                style={{
                  background: "transparent",
                  border: "none",
                  color: "var(--ft-text-dim)",
                  fontSize: "1.05rem",
                  cursor: "pointer",
                }}
              >
                ✕
              </button>
            ) : null}
          </div>
        </>
      )}
    </div>
  );
}
