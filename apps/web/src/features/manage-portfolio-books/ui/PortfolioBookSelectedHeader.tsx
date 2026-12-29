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
  const closePortfolioBook = useFinanceStore((s) => s.closePortfolioBook);
  const reopenPortfolioBook = useFinanceStore((s) => s.reopenPortfolioBook);

  const isOwner = Boolean(user?.id && selectedBook.owner_user_id === user.id);
  const isClosed = isLedgerStatusClosed(selectedBook.status);
  const currencyLabel = selectedBook.currency === "USD" ? "USD" : "TWD";

  const statusTag = isClosed
    ? " · 已關閉"
    : selectedBook.sharing_paused === 1
      ? " · 已暫停共編"
      : "";

  return (
    <ShareDetailHeaderShell
      isMobile={isMobile}
      isInline={variant === "inline"}
      backLabel="← 投資簿列表"
      backAriaLabel="返回投資簿列表"
      onBackToList={onBackToList}
      onClose={onClose}
      closeAriaLabel="關閉"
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
          簿內買入／賣出／改市價不影響個人水箱與個人持倉。
          {isClosed
            ? "（已關閉）"
            : selectedBook.sharing_paused === 1
              ? "（已暫停共編）"
              : null}
        </>
      }
      mobileSubtitle={`${currencyLabel}${statusTag}`}
      showCloseContainer={isOwner && !isClosed}
      closeContainerLabel="關閉投資簿"
      onCloseContainer={() => {
        if (!user?.id) return;
        const err = closePortfolioBook(selectedBook.id, user.id, selectedBook);
        onActionMsg(err || "已關閉投資簿");
      }}
      showReopenContainer={isOwner && isClosed}
      reopenContainerLabel="重新開啟"
      onReopenContainer={() => {
        if (!user?.id) return;
        const err = reopenPortfolioBook(selectedBook.id, user.id, selectedBook);
        onActionMsg(err || "已重新開啟");
      }}
    />
  );
}
