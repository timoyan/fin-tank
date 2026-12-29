import { displayMoney } from "@/shared/lib/displayMoney";
import { useAmountsVisible } from "@/shared/lib/useAmountsVisible";
import type { DividendCoverageSummary } from "@/shared/model/finance/dividendReport";
import { ft } from "@/shared/ui/tokens";

export interface DividendCoverageSummaryCardProps {
  coverage: DividendCoverageSummary;
  loading?: boolean;
}

export function DividendCoverageSummaryCard({
  coverage,
  loading = false,
}: DividendCoverageSummaryCardProps) {
  const amountsVisible = useAmountsVisible();

  const { year, annualTotalTwd, annualizedMonthlyTwd, retirementExpense } =
    coverage;

  return (
    <section
      className="glass-panel"
      aria-label="今年股息對退休月支出覆蓋率"
      style={{
        padding: "14px 16px",
        display: "flex",
        flexDirection: "column",
        gap: "8px",
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "baseline",
          flexWrap: "wrap",
          gap: "8px",
        }}
      >
        <span style={{ fontSize: "0.9rem", fontWeight: 600, color: ft.text }}>
          {year} 年股息對退休月生活費覆蓋率
        </span>
        <span
          style={{
            fontSize: "1.05rem",
            fontWeight: 700,
            color: retirementExpense ? ft.success : ft.textFaint,
            fontVariantNumeric: "tabular-nums",
          }}
        >
          {loading
            ? "載入中…"
            : retirementExpense
              ? `${retirementExpense.ratioPercent.toFixed(1)}%`
              : "—"}
        </span>
      </div>

      <div
        role="progressbar"
        aria-label="退休月支出覆蓋進度"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={
          retirementExpense ? Math.round(retirementExpense.barPercent) : 0
        }
        style={{
          height: 8,
          borderRadius: 999,
          background: ft.hoverWash,
          overflow: "hidden",
        }}
      >
        <div
          style={{
            height: "100%",
            width: `${retirementExpense ? retirementExpense.barPercent : 0}%`,
            background: "var(--ft-success)",
            borderRadius: 999,
          }}
        />
      </div>

      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: "8px",
          fontSize: "0.78rem",
          color: ft.textMuted,
        }}
      >
        <span>
          今年累積配息 {displayMoney(amountsVisible, annualTotalTwd, "TWD")}
          （年化月均 {displayMoney(amountsVisible, annualizedMonthlyTwd, "TWD")}
          ）
        </span>
        <span>
          {!retirementExpense
            ? "請於下方「核心參數與事件」設定退休目標月生活費"
            : annualTotalTwd === 0
              ? "本年度尚無配息紀錄，可至「個人持倉」記錄配息"
              : `退休目標月生活費 ${displayMoney(amountsVisible, retirementExpense.monthlyExpenseTwd, "TWD")}`}
        </span>
      </div>
    </section>
  );
}
