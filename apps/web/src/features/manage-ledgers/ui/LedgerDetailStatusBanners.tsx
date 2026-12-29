import { useTranslation } from "react-i18next";
import type { LedgerMember } from "@/entities/ledger";
import {
  canManageLedger,
  isLedgerStatusClosed,
  type Ledger,
} from "@/entities/ledger";

export interface LedgerDetailStatusBannersProps {
  selectedLedger: Ledger;
  ledgerMembers: LedgerMember[];
  userId: string | undefined;
}

export function LedgerDetailStatusBanners({
  selectedLedger,
  ledgerMembers,
  userId,
}: LedgerDetailStatusBannersProps) {
  const { t } = useTranslation("share");
  if (isLedgerStatusClosed(selectedLedger.status)) {
    return (
      <div
        role="status"
        style={{
          flexShrink: 0,
          padding: "10px 12px",
          borderRadius: "8px",
          background: "var(--ft-border-subtle)",
          border: "1px solid var(--ft-border-muted)",
          color: "var(--ft-text-dim)",
          fontSize: "0.8rem",
          lineHeight: 1.45,
        }}
      >
        {t("banners.closed")}
      </div>
    );
  }

  if (
    selectedLedger.sharing_paused === 1 &&
    !canManageLedger(
      ledgerMembers,
      selectedLedger.id,
      userId,
      selectedLedger.owner_user_id,
    )
  ) {
    return (
      <div
        role="status"
        style={{
          flexShrink: 0,
          padding: "10px 12px",
          borderRadius: "8px",
          background: "var(--ft-accent-soft)",
          border: "1px solid var(--ft-accent-soft)",
          color: "var(--ft-warning-text)",
          fontSize: "0.8rem",
          lineHeight: 1.45,
        }}
      >
        {t("banners.paused")}
      </div>
    );
  }

  return null;
}
