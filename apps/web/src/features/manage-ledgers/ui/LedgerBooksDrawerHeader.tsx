import { useTranslation } from "react-i18next";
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
  const { t } = useTranslation("share");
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
      ? t("drawer.titleCreating")
      : t("drawer.titleDefault");
  const dateSubtitle = selectedLedger
    ? `${
        selectedLedger.end_date
          ? t("shell.dateRange", {
              start: selectedLedger.start_date,
              end: selectedLedger.end_date,
            })
          : t("shell.dateRangeOpen", { start: selectedLedger.start_date })
      }${isLedgerStatusClosed(selectedLedger.status) ? t("drawer.closedSuffix") : ""}`
    : null;
  const desktopSubtitle =
    dateSubtitle ??
    (isInline ? t("drawer.subtitleInline") : t("drawer.subtitleDrawer"));

  return (
    <ShareDetailHeaderShell
      isMobile={isMobile}
      isInline={isInline}
      backLabel={t("drawer.backLabel")}
      backAriaLabel={t("drawer.backAriaLabel")}
      onBackToList={onBackToList}
      onMobileBack={onMobileBack}
      onClose={onClose}
      showRightBackButton={Boolean(selectedLedger && !isInline)}
      showDesktopCloseButton={!isInline}
      title={title}
      subtitle={desktopSubtitle}
      mobileSubtitle={dateSubtitle}
      showCloseContainer={showCloseLedger}
      closeContainerLabel={t("drawer.closeLedger")}
      onCloseContainer={onCloseLedger}
      showReopenContainer={showReopenLedger}
      reopenContainerLabel={t("drawer.reopenLedger")}
      onReopenContainer={onReopenLedger}
    />
  );
}
