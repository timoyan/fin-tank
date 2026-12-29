import type React from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { OverlayDialogSurface } from "@/shared/ui/OverlayDialogSurface";

type Props = {
  open: boolean;
  onClose: () => void;
  membersPanel: React.ReactNode;
};

export default function PortfolioBookManageDialog({
  open,
  onClose,
  membersPanel,
}: Props) {
  const { t } = useTranslation("portfolioBooks");
  if (!open) return null;

  return createPortal(
    <>
      <button
        type="button"
        className="drawer-overlay open"
        onClick={onClose}
        aria-hidden
        tabIndex={-1}
        style={{ zIndex: "var(--ft-z-overlay)" }}
      />
      <OverlayDialogSurface
        onClose={onClose}
        label={t("manageDialog.ariaLabel")}
        style={{
          position: "fixed",
          left: 0,
          right: 0,
          bottom: 0,
          top: "8vh",
          zIndex: "var(--ft-z-dialog)",
          background: "var(--ft-glass-bg)",
          borderTop: "1px solid var(--ft-border)",
          borderRadius: "16px 16px 0 0",
          boxShadow: "0 -8px 32px var(--ft-overlay-scrim)",
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
          paddingBottom: "max(1rem, env(safe-area-inset-bottom, 0px))",
          boxSizing: "border-box",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 8,
            padding: "12px 16px",
            borderBottom: "1px solid var(--ft-hover-wash)",
            flexShrink: 0,
          }}
        >
          <span
            style={{
              fontWeight: 600,
              fontSize: "0.95rem",
              color: "var(--ft-accent-pale)",
            }}
          >
            {t("manageDialog.title")}
          </span>
          <button
            type="button"
            aria-label={t("manageDialog.close")}
            onClick={onClose}
            style={{
              background: "transparent",
              border: "none",
              color: "var(--ft-text-muted)",
              fontSize: "1.25rem",
              cursor: "pointer",
              padding: "4px 8px",
              lineHeight: 1,
            }}
          >
            ✕
          </button>
        </div>
        <div
          style={{
            flex: 1,
            minHeight: 0,
            overflowY: "auto",
            overscrollBehavior: "contain",
            padding: "12px 16px",
            boxSizing: "border-box",
          }}
        >
          {membersPanel}
        </div>
      </OverlayDialogSurface>
    </>,
    document.body,
  );
}
