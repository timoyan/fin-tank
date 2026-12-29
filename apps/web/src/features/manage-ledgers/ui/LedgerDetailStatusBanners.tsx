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
        帳本已關閉。所有人皆為唯讀；擁有者可點右上角「重新開啟」或於設定「共享帳本」重新開啟。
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
        擁有者已暫停共編。你仍可查看明細，但無法新增或修改支出。
      </div>
    );
  }

  return null;
}
