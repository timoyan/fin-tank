import type { LedgerMember } from "@/entities/ledger";
import {
  canManageLedger,
  isLedgerStatusClosed,
  type Ledger,
} from "@/entities/ledger";
import { ShareDetailHeaderShell } from "@/shared/ui/ShareDetailHeaderShell";

export interface LedgerBooksDrawerHeaderProps {
  isMobile: boolean;
  isInline: boolean;
  selectedLedger: Ledger | undefined;
  isCreating: boolean;
  ledgerMembers: LedgerMember[];
  userId: string | undefined;
  onClose: () => void;
  onCloseLedger: () => void;
  onReopenLedger?: () => void;
  onBackToList: () => void;
  onMobileBack: () => void;
}

export function LedgerBooksDrawerHeader({
  isMobile,
  isInline,
  selectedLedger,
  isCreating,
  ledgerMembers,
  userId,
  onClose,
  onCloseLedger,
  onReopenLedger,
  onBackToList,
  onMobileBack,
}: LedgerBooksDrawerHeaderProps) {
  const isOwner =
    !!selectedLedger &&
    canManageLedger(
      ledgerMembers,
      selectedLedger.id,
      userId,
      selectedLedger.owner_user_id,
    );
  const showCloseLedger =
    isOwner && !isLedgerStatusClosed(selectedLedger.status);
  const showReopenLedger =
    isOwner &&
    isLedgerStatusClosed(selectedLedger.status) &&
    Boolean(onReopenLedger);

  const title = selectedLedger
    ? selectedLedger.name
    : isCreating
      ? "新增共享帳本"
      : "共享帳本";
  const dateSubtitle = selectedLedger
    ? `${selectedLedger.start_date}${selectedLedger.end_date ? ` ～ ${selectedLedger.end_date}` : " ～"}${isLedgerStatusClosed(selectedLedger.status) ? " · 已關閉" : ""}`
    : null;
  const desktopSubtitle =
    dateSubtitle ??
    (isInline
      ? "從列表選擇帳本，或點「新增」"
      : "獨立共享帳本流水；可切換檢視已關閉帳本");

  return (
    <ShareDetailHeaderShell
      isMobile={isMobile}
      isInline={isInline}
      backLabel="← 帳本列表"
      backAriaLabel="返回帳本列表"
      onBackToList={onBackToList}
      onMobileBack={onMobileBack}
      onClose={onClose}
      showRightBackButton={Boolean(selectedLedger && !isInline)}
      showDesktopCloseButton={!isInline}
      title={title}
      subtitle={desktopSubtitle}
      mobileSubtitle={dateSubtitle}
      showCloseContainer={showCloseLedger}
      closeContainerLabel="關閉帳本"
      onCloseContainer={onCloseLedger}
      showReopenContainer={showReopenLedger}
      reopenContainerLabel="重新開啟"
      onReopenContainer={onReopenLedger}
    />
  );
}
