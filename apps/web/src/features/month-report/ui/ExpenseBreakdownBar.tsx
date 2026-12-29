import { useTranslation } from "react-i18next";
import { formatMoney } from "@/shared/lib/formatMoney";
import type { ExpenseGroupBreakdown } from "../lib/cashflowChartData";

interface ExpenseBreakdownBarProps {
  breakdown: ExpenseGroupBreakdown;
  title?: string;
}

const PALETTE = [
  "var(--ft-accent)",
  "var(--ft-success)",
  "var(--ft-warning)",
  "var(--ft-danger-rose)",
  "var(--ft-accent-sky)",
  "var(--ft-accent-text)",
  "var(--ft-success-pale)",
  "var(--ft-warning-text)",
];

export function ExpenseBreakdownBar({
  breakdown,
  title,
}: ExpenseBreakdownBarProps) {
  const { t } = useTranslation("report");
  const resolvedTitle =
    title ?? t("dashboard.expenseShareTitle", { month: "" }).trim();
  const { totalExpense, items } = breakdown;

  if (totalExpense <= 0 || items.length === 0) {
    return (
      <div
        data-testid="expense-breakdown-bar"
        style={{
          padding: "0.75rem 1rem",
          borderRadius: "8px",
          backgroundColor: "var(--ft-hover-wash, #efe4d6)",
          border: "1px solid var(--ft-border-subtle, #efe6db)",
          fontSize: "0.8rem",
          color: "var(--ft-text-faint, #5a4638)",
          textAlign: "center",
        }}
      >
        {t("dashboard.expenseEmpty", { title: resolvedTitle })}
      </div>
    );
  }

  return (
    <div
      data-testid="expense-breakdown-bar"
      style={{
        display: "flex",
        flexDirection: "column",
        gap: "0.6rem",
        padding: "0.75rem 1rem",
        borderRadius: "8px",
        backgroundColor: "var(--ft-hover-wash, #efe4d6)",
        border: "1px solid var(--ft-border-subtle, #efe6db)",
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "baseline",
        }}
      >
        <span
          style={{
            fontSize: "0.8rem",
            fontWeight: 600,
            color: "var(--ft-text-secondary, #3c2e24)",
          }}
        >
          {resolvedTitle}
        </span>
        <span
          style={{
            fontSize: "0.75rem",
            color: "var(--ft-text-muted, #5a4638)",
          }}
        >
          {t("dashboard.expenseTotal", {
            total: formatMoney(totalExpense, "TWD"),
          })}
        </span>
      </div>

      {/* 水平比例堆疊長條 */}
      <div
        style={{
          display: "flex",
          width: "100%",
          height: "10px",
          borderRadius: "6px",
          overflow: "hidden",
          backgroundColor: "var(--ft-surface, #fffaf4)",
        }}
      >
        {items.map((item, idx) => {
          const color = PALETTE[idx % PALETTE.length];
          return (
            <div
              key={item.name}
              title={`${item.name}: ${formatMoney(item.amount, "TWD")} (${item.percentage}%)`}
              style={{
                width: `${item.percentage}%`,
                backgroundColor: color,
                minWidth: item.percentage > 0 ? "2px" : "0",
                transition: "width 0.3s ease",
              }}
            />
          );
        })}
      </div>

      {/* 群組標籤與佔比數值 */}
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: "0.5rem 1rem",
          fontSize: "0.75rem",
          color: "var(--ft-text-secondary, #3c2e24)",
        }}
      >
        {items.map((item, idx) => {
          const color = PALETTE[idx % PALETTE.length];
          return (
            <div
              key={item.name}
              style={{
                display: "flex",
                alignItems: "center",
                gap: "6px",
              }}
            >
              <span
                style={{
                  width: "8px",
                  height: "8px",
                  borderRadius: "50%",
                  backgroundColor: color,
                  flexShrink: 0,
                }}
              />
              <span style={{ fontWeight: 500 }}>{item.name}</span>
              <span
                style={{
                  color: "var(--ft-text-muted, #5a4638)",
                  fontVariantNumeric: "tabular-nums",
                }}
              >
                {item.percentage}%
              </span>
              <span
                style={{
                  color: "var(--ft-text-faint, #5a4638)",
                  fontVariantNumeric: "tabular-nums",
                  fontSize: "0.7rem",
                }}
              >
                ({formatMoney(item.amount, "TWD")})
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
