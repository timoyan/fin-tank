import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useShallow } from "zustand/shallow";
import { isMultiMemberLedger } from "@/shared/ledger/ledgerMembership";
import { formatMoney } from "@/shared/lib/formatMoney";
import { useSharePageLedgerReadsEnabled } from "@/shared/lib/shareLedgerReadsGate";
import {
  MAX_LEDGER_EXPENSE_BATCH,
  useMergedLedgerExpenses,
  useMergedLedgerExpensesForLedgers,
  useMergedLedgerMembersForLedgers,
  useMergedSharedLedgers,
  useSharedReadsEnabled,
} from "@/shared/lib/useSharedReadQuery";
import { useApp } from "@/shared/model/appContext";
import { getLedgerTotals } from "@/shared/model/finance/projections";
import { useFinanceStore } from "@/shared/model/finance/store";
import { isLedgerStatusClosed } from "@/shared/model/finance/types";
import {
  ShareBooksPanelShell,
  shareCardStatusClosedStyle,
  shareCardStatusOpenStyle,
} from "@/shared/ui/ShareBooksPanelShell";

type LedgerBooksPanelProps = {
  selectedLedgerId?: string | null;
  onSelectLedger?: (ledgerId: string) => void;
  onCreateNew?: () => void;
};

/** 共享帳本左側列表（選取後由右側 inline 面板顯示明細） */
export default function LedgerBooksPanel({
  selectedLedgerId = null,
  onSelectLedger,
  onCreateNew,
}: LedgerBooksPanelProps) {
  const { t } = useTranslation("share");
  const { user } = useApp();
  const {
    ledgers,
    ledgerExpenses,
    ledgerMembers: storeLedgerMembers,
  } = useFinanceStore(
    useShallow((s) => ({
      ledgers: s.ledgers || [],
      ledgerExpenses: s.ledgerExpenses || [],
      ledgerMembers: s.ledgerMembers || [],
    })),
  );

  // Server list is the base truth; the store array is the optimistic overlay
  // for a local edit that has not been pushed yet.
  const sharedReadsEnabled = useSharedReadsEnabled(user != null);
  // Expense／member preview waits for /share ledgers visit sync (avoid double GET).
  const shareLedgerReadsEnabled = useSharePageLedgerReadsEnabled(user != null);
  const { value: sharedLedgers, error: loadError } = useMergedSharedLedgers(
    ledgers,
    sharedReadsEnabled,
  );

  const [statusFilter, setStatusFilter] = useState<"open" | "closed">("open");

  const activeLedgers = useMemo(
    () =>
      sharedLedgers
        .filter((t) => t.is_deleted !== 1 && !isLedgerStatusClosed(t.status))
        .sort((a, b) => b.start_date.localeCompare(a.start_date)),
    [sharedLedgers],
  );

  const closedLedgers = useMemo(
    () =>
      sharedLedgers
        .filter((t) => t.is_deleted !== 1 && isLedgerStatusClosed(t.status))
        .sort((a, b) => b.start_date.localeCompare(a.start_date)),
    [sharedLedgers],
  );

  const displayedLedgers =
    statusFilter === "closed" ? closedLedgers : activeLedgers;

  // List preview skips the selected ledger — detail owns that infinite query
  // (same key), so we do not double-hit GET …/expenses for the open book.
  const previewExpenseLedgerIds = useMemo(() => {
    const ids: string[] = [];
    for (const ledger of displayedLedgers) {
      if (ledger.id === selectedLedgerId) continue;
      ids.push(ledger.id);
      if (ids.length >= MAX_LEDGER_EXPENSE_BATCH) break;
    }
    return ids;
  }, [displayedLedgers, selectedLedgerId]);

  const previewMemberLedgerIds = useMemo(() => {
    const ids = displayedLedgers
      .slice(0, MAX_LEDGER_EXPENSE_BATCH)
      .map((t) => t.id);
    if (
      selectedLedgerId &&
      displayedLedgers.some((t) => t.id === selectedLedgerId) &&
      !ids.includes(selectedLedgerId)
    ) {
      return [...ids.slice(0, MAX_LEDGER_EXPENSE_BATCH - 1), selectedLedgerId];
    }
    return ids;
  }, [displayedLedgers, selectedLedgerId]);

  const previewLedgerIdSet = useMemo(
    () => new Set(previewMemberLedgerIds),
    [previewMemberLedgerIds],
  );

  const { value: previewExpenses } = useMergedLedgerExpensesForLedgers(
    ledgerExpenses,
    previewExpenseLedgerIds,
    shareLedgerReadsEnabled,
  );
  const { value: selectedPreviewExpenses } = useMergedLedgerExpenses(
    ledgerExpenses,
    selectedLedgerId,
    shareLedgerReadsEnabled && selectedLedgerId != null,
  );
  const { value: ledgerMembers } = useMergedLedgerMembersForLedgers(
    storeLedgerMembers,
    previewMemberLedgerIds,
    shareLedgerReadsEnabled,
  );

  const listTotalsById = useMemo(() => {
    const map = new Map<string, ReturnType<typeof getLedgerTotals>>();
    for (const ledger of displayedLedgers) {
      const expenses =
        ledger.id === selectedLedgerId
          ? selectedPreviewExpenses
          : previewExpenses;
      map.set(
        ledger.id,
        getLedgerTotals({ ledgerExpenses: expenses }, ledger.id),
      );
    }
    return map;
  }, [
    displayedLedgers,
    previewExpenses,
    selectedLedgerId,
    selectedPreviewExpenses,
  ]);

  return (
    <ShareBooksPanelShell
      title={t("books.title")}
      subtitle={t("books.subtitle")}
      loadError={loadError}
      onCreateNew={onCreateNew}
      statusFilter={statusFilter}
      onStatusFilterChange={setStatusFilter}
      openCount={activeLedgers.length}
      closedCount={closedLedgers.length}
      filterGroupLabel={t("books.filterGroupLabel")}
      closedFilterLabel={t("books.closedFilterLabel")}
      isEmpty={displayedLedgers.length === 0}
      emptyOpenMessage={t("books.emptyOpen")}
      emptyClosedMessage={t("books.emptyClosed")}
    >
      {displayedLedgers.map((ledger) => {
        const totals = listTotalsById.get(ledger.id);
        if (!totals) return null;
        const shared = isMultiMemberLedger(ledgerMembers, ledger.id);
        const isSharedGuest =
          ledger.owner_user_id && user?.id && ledger.owner_user_id !== user.id;
        const selected = selectedLedgerId === ledger.id;
        const isPreviewed = previewLedgerIdSet.has(ledger.id);
        return (
          <button
            key={ledger.id}
            type="button"
            onClick={() => onSelectLedger?.(ledger.id)}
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
                {ledger.name}
                {shared || isSharedGuest ? (
                  <span
                    style={{
                      marginLeft: 8,
                      fontSize: "0.65rem",
                      color: "var(--ft-accent-text)",
                    }}
                  >
                    {t("books.badgeShared")}
                  </span>
                ) : null}
                {ledger.sharing_paused === 1 ? (
                  <span
                    style={{
                      marginLeft: 8,
                      fontSize: "0.65rem",
                      color: "var(--ft-warning)",
                    }}
                  >
                    {t("books.badgePaused")}
                  </span>
                ) : null}
              </div>
              <div style={{ textAlign: "right", flexShrink: 0 }}>
                <div
                  style={{
                    fontSize: "0.7rem",
                    color: isPreviewed
                      ? "var(--ft-danger-text)"
                      : "var(--ft-text-faint)",
                  }}
                >
                  {t("books.expenseLabel")}{" "}
                  {isPreviewed ? formatMoney(totals.expenseTWD, "TWD") : "—"}
                </div>
                <div
                  style={{
                    fontSize: "0.7rem",
                    color: isPreviewed
                      ? "var(--ft-success)"
                      : "var(--ft-text-faint)",
                  }}
                >
                  {t("books.incomeLabel")}{" "}
                  {isPreviewed ? formatMoney(totals.incomeTWD, "TWD") : "—"}
                </div>
                <div
                  style={{
                    fontWeight: "bold",
                    color: isPreviewed
                      ? "var(--ft-accent-text)"
                      : "var(--ft-text-muted)",
                    fontSize: "0.85rem",
                  }}
                >
                  {t("books.netLabel")}{" "}
                  {isPreviewed ? formatMoney(totals.netTWD, "TWD") : "—"}
                </div>
                <div
                  style={{
                    fontSize: "0.7rem",
                    color: "var(--ft-text-faint)",
                  }}
                >
                  {isPreviewed
                    ? t("books.entryCount", { count: totals.count })
                    : t("books.entryCountUnknown")}
                </div>
              </div>
            </div>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: "8px",
              }}
            >
              <div
                style={{
                  fontSize: "0.7rem",
                  color: "var(--ft-text-faint)",
                }}
              >
                {ledger.end_date
                  ? t("shell.dateRange", {
                      start: ledger.start_date,
                      end: ledger.end_date,
                    })
                  : t("shell.dateRangeOpen", { start: ledger.start_date })}
              </div>
              <span
                style={
                  isLedgerStatusClosed(ledger.status)
                    ? shareCardStatusClosedStyle
                    : shareCardStatusOpenStyle
                }
              >
                {isLedgerStatusClosed(ledger.status)
                  ? t("books.statusClosed")
                  : t("books.statusOpen")}
              </span>
            </div>
          </button>
        );
      })}
    </ShareBooksPanelShell>
  );
}
