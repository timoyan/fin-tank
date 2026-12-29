import { displayMoney } from "@/shared/lib/displayMoney";
import type { DividendCoverageSummary } from "@/shared/model/finance/dividendReport";
import { ft } from "@/shared/ui/tokens";

export interface DividendCoverageCardProps {
  coverage: DividendCoverageSummary;
  amountsVisible: boolean;
}

export function DividendCoverageCard({
  coverage,
  amountsVisible,
}: DividendCoverageCardProps) {
  const { annualizedMonthlyTwd, actualExpense, retirementExpense } = coverage;

  return (
    <section
      className="glass-panel"
      aria-label="股息支出覆蓋率"
      style={{
        padding: "1rem",
        display: "grid",
        gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 260px), 1fr))",
        gap: "1rem",
      }}
    >
      <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "baseline",
            gap: "8px",
          }}
        >
          <span
            style={{ fontSize: "0.85rem", fontWeight: 600, color: ft.text }}
          >
            實際月均生活費覆蓋率
          </span>
          <span
            style={{
              fontSize: "1rem",
              fontWeight: 700,
              color: actualExpense ? ft.accentPale : ft.textFaint,
              fontVariantNumeric: "tabular-nums",
            }}
          >
            {actualExpense ? `${actualExpense.ratioPercent.toFixed(1)}%` : "—"}
          </span>
        </div>
        <div
          role="progressbar"
          aria-label="實際月均生活費覆蓋率"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={
            actualExpense ? Math.round(actualExpense.barPercent) : 0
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
              width: `${actualExpense ? actualExpense.barPercent : 0}%`,
              background: "var(--ft-accent)",
              borderRadius: 999,
            }}
          />
        </div>
        <p style={{ margin: 0, fontSize: "0.75rem", color: ft.textMuted }}>
          {actualExpense
            ? `年化月配息 ${displayMoney(amountsVisible, annualizedMonthlyTwd, "TWD")} ÷ 實際月均支出 ${displayMoney(amountsVisible, actualExpense.monthlyExpenseTwd, "TWD")}（${actualExpense.activeMonthCount} 個有支出月份）`
            : "本年度尚無有效支出紀錄，無法計算實際月支出覆蓋率"}
        </p>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "baseline",
            gap: "8px",
          }}
        >
          <span
            style={{ fontSize: "0.85rem", fontWeight: 600, color: ft.text }}
          >
            退休目標月生活費覆蓋率
          </span>
          <span
            style={{
              fontSize: "1rem",
              fontWeight: 700,
              color: retirementExpense ? ft.success : ft.textFaint,
              fontVariantNumeric: "tabular-nums",
            }}
          >
            {retirementExpense
              ? `${retirementExpense.ratioPercent.toFixed(1)}%`
              : "—"}
          </span>
        </div>
        <div
          role="progressbar"
          aria-label="退休目標月生活費覆蓋率"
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
        <p style={{ margin: 0, fontSize: "0.75rem", color: ft.textMuted }}>
          {retirementExpense
            ? `年化月配息 ${displayMoney(amountsVisible, annualizedMonthlyTwd, "TWD")} ÷ 退休目標 ${displayMoney(amountsVisible, retirementExpense.monthlyExpenseTwd, "TWD")}`
            : "尚未設定退休目標月生活費（請至「退休規劃」設定）"}
        </p>
      </div>
    </section>
  );
}
