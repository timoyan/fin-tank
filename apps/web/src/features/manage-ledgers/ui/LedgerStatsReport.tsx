import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import type { LedgerExpense } from "@/entities/ledger";
import { formatMoney } from "@/shared/lib/formatMoney";
import type { LedgerSettlementRow } from "@/shared/model/finance/projections";

export type LedgerStatsTotals = {
  expenseTWD: number;
  incomeTWD: number;
  netTWD: number;
  count: number;
  byCategoryId: Record<string, number>;
};

type LedgerStatsReportProps = {
  totals: LedgerStatsTotals;
  settlement: LedgerSettlementRow[];
  memberNameById: Map<string, string>;
  catName: Map<string, string>;
  /** 依日期新→舊；報表內再依科目分組 */
  expenses: LedgerExpense[];
  /** 各科目下最多列出幾筆近期明細（0＝不列） */
  recentPerCategory?: number;
};

function expenseCost(e: LedgerExpense): number {
  if (e.entry_type === "income") return e.amount_twd || 0;
  return (e.amount_twd || 0) + (e.fee_twd || 0);
}

/**
 * 共享帳本統計報表內容（桌機右側抽屜／手機底部 dialog 共用）。
 */
export default function LedgerStatsReport({
  totals,
  settlement,
  memberNameById,
  catName,
  expenses,
  recentPerCategory = 5,
}: LedgerStatsReportProps) {
  const { t } = useTranslation("share");
  const categoryRows = useMemo(
    () => Object.entries(totals.byCategoryId).sort((a, b) => b[1] - a[1]),
    [totals.byCategoryId],
  );

  const recentByCategory = useMemo(() => {
    if (recentPerCategory <= 0) return new Map<string, LedgerExpense[]>();
    const map = new Map<string, LedgerExpense[]>();
    for (const e of expenses) {
      const list = map.get(e.category_id) || [];
      if (list.length >= recentPerCategory) continue;
      list.push(e);
      map.set(e.category_id, list);
    }
    return map;
  }, [expenses, recentPerCategory]);

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap: "14px",
      }}
    >
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
          gap: "8px",
        }}
      >
        <div
          style={{
            padding: "10px 12px",
            borderRadius: "8px",
            background: "var(--ft-danger-soft)",
            border: "1px solid var(--ft-danger-soft)",
          }}
        >
          <div style={{ fontSize: "0.7rem", color: "var(--ft-danger-text)" }}>
            {t("stats.expense")}
          </div>
          <div style={{ fontSize: "1.05rem", fontWeight: 700 }}>
            {formatMoney(totals.expenseTWD, "TWD")}
          </div>
        </div>
        <div
          style={{
            padding: "10px 12px",
            borderRadius: "8px",
            background: "var(--ft-accent-soft)",
            border: "1px solid var(--ft-accent-soft)",
          }}
        >
          <div style={{ fontSize: "0.7rem", color: "var(--ft-success)" }}>
            {t("stats.income")}
          </div>
          <div style={{ fontSize: "1.05rem", fontWeight: 700 }}>
            {formatMoney(totals.incomeTWD, "TWD")}
          </div>
        </div>
        <div
          style={{
            padding: "10px 12px",
            borderRadius: "8px",
            background: "var(--ft-accent-soft)",
            border: "1px solid var(--ft-accent-soft)",
          }}
        >
          <div style={{ fontSize: "0.7rem", color: "var(--ft-accent-text)" }}>
            {t("stats.net")}
          </div>
          <div style={{ fontSize: "1.05rem", fontWeight: 700 }}>
            {formatMoney(totals.netTWD, "TWD")}
          </div>
        </div>
        <div
          style={{
            padding: "10px 12px",
            borderRadius: "8px",
            background: "var(--ft-glass-bg)",
            border: "1px solid var(--ft-hover-wash)",
          }}
        >
          <div style={{ fontSize: "0.7rem", color: "var(--ft-text-muted)" }}>
            {t("stats.count")}
          </div>
          <div style={{ fontSize: "1.05rem", fontWeight: 700 }}>
            {totals.count}
          </div>
        </div>
      </div>

      {settlement.length > 0 ? (
        <div
          style={{
            padding: "10px 12px",
            borderRadius: "8px",
            background: "var(--ft-glass-bg)",
            border: "1px solid var(--ft-accent-soft)",
          }}
        >
          <div
            style={{
              fontSize: "0.75rem",
              fontWeight: 600,
              color: "var(--ft-accent-text)",
              marginBottom: 4,
            }}
          >
            {t("stats.settlementTitle")}
          </div>
          <div
            style={{
              fontSize: "0.65rem",
              color: "var(--ft-text-faint)",
              marginBottom: 8,
            }}
          >
            {t("stats.settlementHint")}
          </div>
          <ul
            style={{
              margin: 0,
              padding: 0,
              listStyle: "none",
              display: "flex",
              flexDirection: "column",
              gap: 4,
            }}
          >
            {settlement.map((row) => (
              <li
                key={row.user_id}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  gap: 8,
                  fontSize: "0.75rem",
                }}
              >
                <span style={{ color: "var(--ft-text-secondary)" }}>
                  {memberNameById.get(row.user_id) || t("stats.memberFallback")}
                </span>
                <span style={{ color: "var(--ft-text-muted)" }}>
                  {t("stats.settlementRow", {
                    paid: formatMoney(row.paid, "TWD"),
                    share: formatMoney(row.share, "TWD"),
                  })}
                  <span
                    style={{
                      color:
                        row.net >= 0
                          ? "var(--ft-success)"
                          : "var(--ft-danger-text)",
                      fontWeight: 600,
                    }}
                  >
                    {formatMoney(row.net, "TWD", { signed: true })}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <p
          style={{
            margin: 0,
            fontSize: "0.8rem",
            color: "var(--ft-text-faint)",
          }}
        >
          {t("stats.noSettlement")}
        </p>
      )}

      {categoryRows.length > 0 ? (
        <div>
          <div
            style={{
              fontSize: "0.8rem",
              fontWeight: 600,
              color: "var(--ft-text-muted)",
              marginBottom: 8,
            }}
          >
            {t("stats.byCategoryTitle")}
          </div>
          <ul
            style={{
              margin: 0,
              padding: 0,
              listStyle: "none",
              display: "flex",
              flexDirection: "column",
              gap: "10px",
            }}
          >
            {categoryRows.map(([id, amt]) => {
              const recent = recentByCategory.get(id) || [];
              return (
                <li
                  key={id}
                  style={{
                    padding: "10px 12px",
                    borderRadius: "8px",
                    background: "var(--ft-glass-bg)",
                    border: "1px solid var(--ft-hover-wash)",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      gap: 8,
                      fontSize: "0.85rem",
                      color: "var(--ft-text-secondary)",
                      fontWeight: 600,
                      marginBottom: recent.length > 0 ? 8 : 0,
                    }}
                  >
                    <span>{catName.get(id) || id}</span>
                    <span>{formatMoney(amt, "TWD")}</span>
                  </div>
                  {recent.length > 0 ? (
                    <ul
                      style={{
                        margin: 0,
                        padding: 0,
                        listStyle: "none",
                        display: "flex",
                        flexDirection: "column",
                        gap: 4,
                      }}
                    >
                      {recent.map((e) => {
                        const isIncome = e.entry_type === "income";
                        const cost = expenseCost(e);
                        return (
                          <li
                            key={e.id}
                            style={{
                              display: "flex",
                              justifyContent: "space-between",
                              gap: 8,
                              fontSize: "0.72rem",
                              color: "var(--ft-text-muted)",
                            }}
                          >
                            <span
                              style={{
                                overflow: "hidden",
                                textOverflow: "ellipsis",
                                whiteSpace: "nowrap",
                                minWidth: 0,
                              }}
                            >
                              {e.date}
                              {e.description
                                ? ` · ${e.description}`
                                : isIncome
                                  ? t("stats.incomeSuffix")
                                  : t("stats.expenseSuffix")}
                            </span>
                            <span
                              style={{
                                flexShrink: 0,
                                color: isIncome
                                  ? "var(--ft-success)"
                                  : "var(--ft-danger-text)",
                              }}
                            >
                              {formatMoney(cost, "TWD", {
                                signed: isIncome,
                              })}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </div>
      ) : (
        <p
          style={{
            margin: 0,
            fontSize: "0.8rem",
            color: "var(--ft-text-faint)",
          }}
        >
          {t("stats.noByCategory")}
        </p>
      )}
    </div>
  );
}
