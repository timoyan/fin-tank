import type { LedgerMember } from "@/entities/ledger";
import {
  canEditLedger,
  canManageLedger,
  isLedgerStatusClosed,
  type Ledger,
  type LedgerExpense,
} from "@/entities/ledger";
import { formatMoney } from "@/shared/lib/formatMoney";
import { deleteAllReceipts } from "../api/receiptApi";

export interface LedgerBooksExpenseListColumnProps {
  isMobile: boolean;
  selectedLedger: Ledger;
  ledgerMembers: LedgerMember[];
  userId: string | undefined;
  ledgerExps: LedgerExpense[];
  catName: Map<string, string>;
  memberNameById: Map<string, string>;
  editingExpenseId: string | null;
  setEditingExpenseId: (id: string | null) => void;
  setAddExpenseOpen: (open: boolean) => void;
  setManageOpen: (open: boolean) => void;
  setStatsOpen: (open: boolean) => void;
  setDetailTab: (tab: "expense" | "members" | "categories") => void;
  setManageTab: (tab: "members" | "categories") => void;
  deleteLedgerExpense: (
    id: string,
    seed?: LedgerExpense | null,
    ledgerSeed?: Ledger | null,
  ) => void;
}

export function LedgerBooksExpenseListColumn({
  isMobile,
  selectedLedger,
  ledgerMembers,
  userId,
  ledgerExps,
  catName,
  memberNameById,
  editingExpenseId,
  setEditingExpenseId,
  setAddExpenseOpen,
  setManageOpen,
  setStatsOpen,
  setDetailTab,
  setManageTab,
  deleteLedgerExpense,
}: LedgerBooksExpenseListColumnProps) {
  const openExpenseItem = (expenseId: string, isActive: boolean) => {
    setAddExpenseOpen(false);
    setManageOpen(false);
    setStatsOpen(false);
    setDetailTab("expense");
    setEditingExpenseId(isActive ? null : expenseId);
  };

  return (
    <div
      style={{
        minWidth: 0,
        minHeight: 0,
        flex: isMobile ? 1 : undefined,
        display: "flex",
        flexDirection: "column",
        gap: "8px",
        overflow: "hidden",
      }}
    >
      {!isMobile ? (
        <button
          type="button"
          className="action-btn"
          onClick={() => {
            setEditingExpenseId(null);
            setAddExpenseOpen(false);
            setManageOpen(false);
            setStatsOpen(true);
          }}
          style={{
            flexShrink: 0,
            alignSelf: "flex-start",
            padding: "6px 12px",
            borderRadius: "8px",
            border: "1px solid var(--ft-accent-soft)",
            background: "var(--ft-accent-soft)",
            color: "var(--ft-accent-text)",
            fontSize: "0.75rem",
            fontWeight: 600,
            cursor: "pointer",
          }}
        >
          統計明細
        </button>
      ) : (
        <div
          style={{
            display: "flex",
            gap: 6,
            flexShrink: 0,
            flexWrap: "wrap",
          }}
        >
          {canEditLedger(
            ledgerMembers,
            selectedLedger.id,
            userId,
            selectedLedger.owner_user_id,
            selectedLedger.sharing_paused,
            selectedLedger.status,
          ) ? (
            <button
              type="button"
              className="action-btn"
              onClick={() => {
                setEditingExpenseId(null);
                setManageOpen(false);
                setStatsOpen(false);
                setAddExpenseOpen(true);
              }}
              style={{
                flex: 1,
                minWidth: 0,
                padding: "8px 12px",
                borderRadius: "8px",
                border: "none",
                background: "var(--ft-accent-strong)",
                color: "var(--ft-on-rail)",
                fontSize: "0.8rem",
                fontWeight: 600,
                cursor: "pointer",
                boxSizing: "border-box",
              }}
            >
              新增支出
            </button>
          ) : null}
          {canManageLedger(
            ledgerMembers,
            selectedLedger.id,
            userId,
            selectedLedger.owner_user_id,
          ) && !isLedgerStatusClosed(selectedLedger.status) ? (
            <button
              type="button"
              className="action-btn"
              onClick={() => {
                setEditingExpenseId(null);
                setAddExpenseOpen(false);
                setStatsOpen(false);
                setManageTab("members");
                setManageOpen(true);
              }}
              style={{
                flex: 1,
                minWidth: 0,
                padding: "8px 12px",
                borderRadius: "8px",
                border: "1px solid var(--ft-border-muted)",
                background: "var(--ft-glass-bg)",
                color: "var(--ft-accent-pale)",
                fontSize: "0.8rem",
                fontWeight: 600,
                cursor: "pointer",
                boxSizing: "border-box",
              }}
            >
              管理
            </button>
          ) : null}
          <button
            type="button"
            className="action-btn"
            onClick={() => {
              setEditingExpenseId(null);
              setAddExpenseOpen(false);
              setManageOpen(false);
              setStatsOpen(true);
            }}
            style={{
              flex: 1,
              minWidth: 0,
              padding: "8px 12px",
              borderRadius: "8px",
              border: "1px solid var(--ft-accent-soft)",
              background: "var(--ft-accent-soft)",
              color: "var(--ft-accent-text)",
              fontSize: "0.8rem",
              fontWeight: 600,
              cursor: "pointer",
              boxSizing: "border-box",
            }}
          >
            統計
          </button>
        </div>
      )}
      <div
        style={{
          fontSize: "0.75rem",
          color: "var(--ft-text-muted)",
          flexShrink: 0,
        }}
      >
        帳本明細
        <span style={{ marginLeft: 6, color: "var(--ft-text-faint)" }}>
          {canEditLedger(
            ledgerMembers,
            selectedLedger.id,
            userId,
            selectedLedger.owner_user_id,
            selectedLedger.sharing_paused,
            selectedLedger.status,
          )
            ? isMobile
              ? "（點擊項目開啟表單）"
              : "（點擊項目可修正）"
            : "（點擊項目可查看收據）"}
        </span>
      </div>
      <div
        style={{
          flex: 1,
          minHeight: 0,
          overflowY: "auto",
          overscrollBehavior: "contain",
          paddingRight: 4,
        }}
      >
        {ledgerExps.length === 0 ? (
          <p style={{ color: "var(--ft-text-faint)", fontSize: "0.85rem" }}>
            尚無明細。
            {canEditLedger(
              ledgerMembers,
              selectedLedger.id,
              userId,
              selectedLedger.owner_user_id,
              selectedLedger.sharing_paused,
              selectedLedger.status,
            )
              ? isMobile
                ? "請點「新增支出」新增。"
                : "請在右側表單新增。"
              : null}
          </p>
        ) : (
          <ul
            style={{
              margin: 0,
              padding: 0,
              listStyle: "none",
              display: "flex",
              flexDirection: "column",
              gap: "6px",
            }}
          >
            {ledgerExps.map((e) => {
              const isIncome = e.entry_type === "income";
              const cost = isIncome
                ? e.amount_twd || 0
                : (e.amount_twd || 0) + (e.fee_twd || 0);
              const roleCanEdit = canEditLedger(
                ledgerMembers,
                selectedLedger.id,
                userId,
                selectedLedger.owner_user_id,
                selectedLedger.sharing_paused,
                selectedLedger.status,
              );
              const canEdit = roleCanEdit && !e.settled_tx_id;
              const isActive = editingExpenseId === e.id;
              return (
                <li
                  key={e.id}
                  style={{
                    padding: 0,
                    borderRadius: "6px",
                    background: isActive
                      ? "var(--ft-accent-soft)"
                      : "var(--ft-glass-bg)",
                    border: isActive
                      ? "1px solid var(--ft-accent-soft)"
                      : "1px solid var(--ft-hover-wash)",
                    fontSize: "0.8rem",
                  }}
                >
                  <button
                    type="button"
                    onClick={() => openExpenseItem(e.id, isActive)}
                    style={{
                      display: "block",
                      width: "100%",
                      background: "transparent",
                      border: 0,
                      padding: "8px 10px 2px 10px",
                      textAlign: "left",
                      font: "inherit",
                      color: "inherit",
                      cursor: "pointer",
                    }}
                  >
                    <span
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        gap: "8px",
                      }}
                    >
                      <span style={{ color: "var(--ft-text-muted)" }}>
                        {e.date}
                        <span
                          style={{
                            marginLeft: 6,
                            color: isIncome
                              ? "var(--ft-success)"
                              : "var(--ft-danger-text)",
                            fontSize: "0.65rem",
                            fontWeight: 600,
                          }}
                        >
                          {isIncome ? "收入" : "支出"}
                        </span>
                        {e.settled_tx_id ? (
                          <span
                            style={{
                              marginLeft: 6,
                              color: "var(--ft-success)",
                              fontSize: "0.65rem",
                            }}
                          >
                            已結算（歷史）
                          </span>
                        ) : isActive ? (
                          <span
                            style={{
                              marginLeft: 6,
                              color: "var(--ft-warning)",
                              fontSize: "0.65rem",
                            }}
                          >
                            修正中
                          </span>
                        ) : null}
                      </span>
                      <span
                        style={{
                          color: isIncome
                            ? "var(--ft-success)"
                            : "var(--ft-danger-text)",
                          fontWeight: 600,
                        }}
                      >
                        {formatMoney(isIncome ? cost : -cost, "TWD", {
                          signed: true,
                        })}
                      </span>
                    </span>
                    <span
                      style={{
                        display: "block",
                        color: "var(--ft-text-secondary)",
                        marginTop: 2,
                      }}
                    >
                      {catName.get(e.category_id) || "—"}
                      {e.description ? ` · ${e.description}` : ""}
                    </span>
                    <span
                      style={{
                        display: "block",
                        fontSize: "0.7rem",
                        color: "var(--ft-text-muted)",
                        marginTop: 2,
                      }}
                    >
                      {(e.pay_splits || []).length
                        ? `${isIncome ? "撥入" : "付"} ${(e.pay_splits || [])
                            .map(
                              (p) =>
                                `${memberNameById.get(p.user_id) || "?"} ${formatMoney(p.amount_twd, "TWD")}`,
                            )
                            .join(" / ")}`
                        : e.payer
                          ? `${isIncome ? "撥入" : "付"} ${e.payer}`
                          : ""}
                      {!isIncome && (e.cost_shares || []).length
                        ? ` · 分攤 ${(e.cost_shares || [])
                            .map(
                              (s) =>
                                `${memberNameById.get(s.user_id) || "?"} ${formatMoney(s.amount_twd, "TWD")}`,
                            )
                            .join(" / ")}`
                        : !isIncome
                          ? " · 未記分攤"
                          : ""}
                    </span>
                  </button>
                  <div
                    style={{
                      fontSize: "0.7rem",
                      color: "var(--ft-text-faint)",
                      marginTop: 0,
                      padding: "0 10px 8px 10px",
                      display: "flex",
                      justifyContent: "space-between",
                    }}
                  >
                    <span>
                      台幣 {formatMoney(e.amount_twd, "TWD")}
                      {e.fee_twd ? ` · 手續費 ${e.fee_twd}` : ""}
                      {e.foreign_currency && e.amount_foreign
                        ? ` · ${formatMoney(e.amount_foreign, e.foreign_currency)}`
                        : ""}
                      {(e.receipts?.length || 0) > 0
                        ? ` · 收據 ${e.receipts.length}`
                        : ""}
                    </span>
                    {canEdit ? (
                      <button
                        type="button"
                        onClick={() => {
                          if (editingExpenseId === e.id) {
                            setEditingExpenseId(null);
                          }
                          const ledgerIdForDel = e.ledger_id;
                          const expenseIdForDel = e.id;
                          const hadReceipts = (e.receipts?.length || 0) > 0;
                          void (async () => {
                            let receiptWarn = false;
                            if (hadReceipts || e.receipt_url) {
                              try {
                                await deleteAllReceipts(
                                  ledgerIdForDel,
                                  expenseIdForDel,
                                );
                              } catch (err) {
                                console.warn("收據檔可能未清", err);
                                receiptWarn = true;
                              }
                            }
                            deleteLedgerExpense(
                              expenseIdForDel,
                              e,
                              selectedLedger,
                            );
                            if (receiptWarn) {
                              window.alert("流水已刪除，但收據檔可能未清");
                            }
                          })();
                        }}
                        style={{
                          background: "transparent",
                          border: "none",
                          color: "var(--ft-danger-text)",
                          cursor: "pointer",
                          fontSize: "0.7rem",
                          padding: 0,
                        }}
                      >
                        刪除
                      </button>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
