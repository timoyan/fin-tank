import { useMemo, useState } from "react";
import { useShallow } from "zustand/shallow";
import {
  MAX_MEMBER_ROSTER_BATCH,
  useMergedPortfolioMembersForBooks,
  useMergedSharedPortfolioBooks,
  useSharedReadsEnabled,
} from "@/shared/lib/useSharedReadQuery";
import { useApp } from "@/shared/model/appContext";
import { useFinanceStore } from "@/shared/model/finance/store";
import { isLedgerStatusClosed } from "@/shared/model/finance/types";
import {
  ShareBooksPanelShell,
  shareCardStatusClosedStyle,
  shareCardStatusOpenStyle,
} from "@/shared/ui/ShareBooksPanelShell";

type PortfolioBooksPanelProps = {
  selectedBookId?: string | null;
  onSelectBook?: (bookId: string) => void;
  onCreateNew?: () => void;
};

/** 共享投資簿左側列表（選取後由右側 inline 面板顯示明細） */
export default function PortfolioBooksPanel({
  selectedBookId = null,
  onSelectBook,
  onCreateNew,
}: PortfolioBooksPanelProps) {
  const { user } = useApp();
  const { portfolioBooks, portfolioMembers: storePortfolioMembers } =
    useFinanceStore(
      useShallow((s) => ({
        portfolioBooks: s.portfolioBooks || [],
        portfolioMembers: s.portfolioMembers || [],
      })),
    );

  // Server list is the base truth; the store array is the optimistic overlay.
  const sharedReadsEnabled = useSharedReadsEnabled(user != null);
  const { value: sharedBooks, error: loadError } =
    useMergedSharedPortfolioBooks(portfolioBooks, sharedReadsEnabled);

  const [statusFilter, setStatusFilter] = useState<"open" | "closed">("open");

  const activeBooks = useMemo(
    () =>
      sharedBooks
        .filter((b) => b.is_deleted !== 1 && !isLedgerStatusClosed(b.status))
        .sort((a, b) => b.updated_at - a.updated_at),
    [sharedBooks],
  );

  const closedBooks = useMemo(
    () =>
      sharedBooks
        .filter((b) => b.is_deleted !== 1 && isLedgerStatusClosed(b.status))
        .sort((a, b) => b.updated_at - a.updated_at),
    [sharedBooks],
  );

  const displayedBooks = statusFilter === "closed" ? closedBooks : activeBooks;

  const previewBookIds = useMemo(() => {
    const ids = displayedBooks
      .slice(0, MAX_MEMBER_ROSTER_BATCH)
      .map((b) => b.id);
    if (
      selectedBookId &&
      displayedBooks.some((b) => b.id === selectedBookId) &&
      !ids.includes(selectedBookId)
    ) {
      return [...ids.slice(0, MAX_MEMBER_ROSTER_BATCH - 1), selectedBookId];
    }
    return ids;
  }, [displayedBooks, selectedBookId]);

  const { value: portfolioMembers } = useMergedPortfolioMembersForBooks(
    storePortfolioMembers,
    previewBookIds,
    sharedReadsEnabled,
  );

  return (
    <ShareBooksPanelShell
      title="共享投資簿"
      subtitle="簿內資本與成員協作不影響個人水箱。點選後檢視資本帳戶，可切換檢視已關閉投資簿。"
      loadError={loadError}
      onCreateNew={onCreateNew}
      statusFilter={statusFilter}
      onStatusFilterChange={setStatusFilter}
      openCount={activeBooks.length}
      closedCount={closedBooks.length}
      filterGroupLabel="投資簿狀態篩選"
      closedFilterLabel="已關閉投資簿"
      isEmpty={displayedBooks.length === 0}
      emptyOpenMessage="尚無投資簿。點「新增」建立。"
      emptyClosedMessage="目前沒有已關閉的共享投資簿。"
    >
      {displayedBooks.map((book) => {
        const members = portfolioMembers.filter((m) => m.book_id === book.id);
        const shared = members.length > 1;
        const isSharedGuest =
          book.owner_user_id && user?.id && book.owner_user_id !== user.id;
        const selected = selectedBookId === book.id;
        const closed = isLedgerStatusClosed(book.status);
        return (
          <button
            key={book.id}
            type="button"
            onClick={() => onSelectBook?.(book.id)}
            className="glass-panel-light"
            style={{
              padding: "0.75rem 1rem",
              borderRadius: "8px",
              textAlign: "left",
              cursor: "pointer",
              border: selected
                ? "1px solid var(--ft-accent-soft)"
                : "1px solid var(--ft-hover-wash)",
              background: selected ? "var(--ft-accent-soft)" : "transparent",
              color: "inherit",
              width: "100%",
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                gap: "8px",
                marginBottom: "4px",
              }}
            >
              <div
                style={{
                  fontWeight: 600,
                  color: "var(--ft-text-secondary)",
                  fontSize: "0.9rem",
                }}
              >
                {book.name}{" "}
                <span
                  style={{
                    fontSize: "0.65rem",
                    color: "var(--ft-text-muted)",
                    fontWeight: 500,
                  }}
                >
                  {book.currency === "USD" ? "USD" : "TWD"}
                </span>
                {shared || isSharedGuest ? (
                  <span
                    style={{
                      marginLeft: 8,
                      fontSize: "0.65rem",
                      color: "var(--ft-accent-text)",
                    }}
                  >
                    共享
                  </span>
                ) : null}
                {book.sharing_paused === 1 ? (
                  <span
                    style={{
                      marginLeft: 8,
                      fontSize: "0.65rem",
                      color: "var(--ft-warning)",
                    }}
                  >
                    已暫停
                  </span>
                ) : null}
              </div>
              <span
                style={
                  closed ? shareCardStatusClosedStyle : shareCardStatusOpenStyle
                }
              >
                {closed ? "已關閉" : "進行中"}
              </span>
            </div>
            <div style={{ fontSize: "0.7rem", color: "var(--ft-text-faint)" }}>
              簿內操作不扣個人水箱
            </div>
          </button>
        );
      })}
    </ShareBooksPanelShell>
  );
}
