import { useTranslation } from "react-i18next";
import type { AuthUser } from "@/shared/auth/authApi";
import { useFinanceStore } from "@/shared/model/finance/store";
import type { PortfolioBook } from "@/shared/model/finance/types";
import { isLedgerStatusClosed } from "@/shared/model/finance/types";
import { ShareDetailHeaderShell } from "@/shared/ui/ShareDetailHeaderShell";

type Props = {
  selectedBook: PortfolioBook;
  isMobile: boolean;
  variant: "drawer" | "inline";
  user: AuthUser | null;
  onClose: () => void;
  onBackToList: () => void;
  onActionMsg: (msg: string) => void;
};

export default function PortfolioBookSelectedHeader({
  selectedBook,
  isMobile,
  variant,
  user,
  onClose,
  onBackToList,
  onActionMsg,
}: Props) {
  const { t } = useTranslation("portfolioBooks");
  const closePortfolioBook = useFinanceStore((s) => s.closePortfolioBook);
  const reopenPortfolioBook = useFinanceStore((s) => s.reopenPortfolioBook);

  const isOwner = Boolean(user?.id && selectedBook.owner_user_id === user.id);
  const isClosed = isLedgerStatusClosed(selectedBook.status);
  const currencyLabel = selectedBook.currency === "USD" ? "USD" : "TWD";

  const statusTag = isClosed
    ? t("header.statusClosedShort")
    : selectedBook.sharing_paused === 1
      ? t("header.statusPausedShort")
      : "";

  return (
    <ShareDetailHeaderShell
      isMobile={isMobile}
      isInline={variant === "inline"}
      backLabel={t("header.backLabel")}
      backAriaLabel={t("header.backAriaLabel")}
      onBackToList={onBackToList}
      onClose={onClose}
      closeAriaLabel={t("header.closeAriaLabel")}
      showAboveTitleBack={isMobile || variant === "drawer"}
      showDesktopCloseButton={variant === "drawer"}
      title={
        <>
          {selectedBook.name}{" "}
          <span
            style={{
              fontSize: "0.75rem",
              color: "var(--ft-text-muted)",
              fontWeight: 500,
            }}
          >
            {currencyLabel}
          </span>
        </>
      }
      mobileTitle={selectedBook.name}
      subtitle={
        <>
          {t("header.subtitle")}
          {isClosed
            ? t("header.statusClosedParen")
            : selectedBook.sharing_paused === 1
              ? t("header.statusPausedParen")
              : null}
        </>
      }
      mobileSubtitle={`${currencyLabel}${statusTag}`}
      showCloseContainer={isOwner && !isClosed}
      closeContainerLabel={t("header.closeBook")}
      onCloseContainer={() => {
        if (!user?.id) return;
        const err = closePortfolioBook(selectedBook.id, user.id, selectedBook);
        onActionMsg(err || t("header.closedMsg"));
      }}
      showReopenContainer={isOwner && isClosed}
      reopenContainerLabel={t("header.reopenBook")}
      onReopenContainer={() => {
        if (!user?.id) return;
        const err = reopenPortfolioBook(selectedBook.id, user.id, selectedBook);
        onActionMsg(err || t("header.reopenedMsg"));
      }}
    />
  );
}
