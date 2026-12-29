import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import type { AuthUser } from "@/shared/auth/authApi";
import type {
  PortfolioCapitalEvent,
  PortfolioMember,
  PortfolioParticipant,
} from "@/shared/model/finance/types";
import { OverlayDialogSurface } from "@/shared/ui/OverlayDialogSurface";
import { PortfolioCapitalEntryForm } from "./PortfolioCapitalEntryForm";

type Props = {
  open: boolean;
  onClose: () => void;
  bookId: string;
  bookCcy: "TWD" | "USD";
  user: AuthUser | null;
  partyEquitySum: number;
  partyOptions: { key: string; label: string }[];
  members?: PortfolioMember[];
  participants?: PortfolioParticipant[];
  capitalEvents?: PortfolioCapitalEvent[];
};

export default function PortfolioCapitalEntryDialog({
  open,
  onClose,
  bookId,
  bookCcy,
  user,
  partyEquitySum,
  partyOptions,
  members,
  participants,
  capitalEvents,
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
        label={t("capital.entryDialogTitle")}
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
            {t("capital.entryDialogTitle")}
          </span>
          <button
            type="button"
            aria-label={t("capital.close")}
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
            WebkitOverflowScrolling: "touch",
            padding: "16px",
            boxSizing: "border-box",
          }}
        >
          <PortfolioCapitalEntryForm
            bookId={bookId}
            bookCcy={bookCcy}
            user={user}
            isMobile={true}
            embeddedInDialog={true}
            partyEquitySum={partyEquitySum}
            partyOptions={partyOptions}
            members={members}
            participants={participants}
            capitalEvents={capitalEvents}
            onSuccess={onClose}
            onCancel={onClose}
          />
        </div>
      </OverlayDialogSurface>
    </>,
    document.body,
  );
}
