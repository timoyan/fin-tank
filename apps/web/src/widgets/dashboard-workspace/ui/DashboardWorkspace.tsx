import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useFinanceStore } from "@/shared/model/finance/store";
import { DashboardPulseHeader } from "./DashboardPulseHeader";
import {
  type ActivityFilter,
  buildDashboardActivityRows,
  filterDashboardActivityRows,
} from "./dashboardActivityRows";
import { buildDashboardExpenseBreakdown } from "./dashboardExpenseBreakdown";
import {
  buildDashboardTankSnapshots,
  DEFAULT_VISIBLE_TANKS,
} from "./dashboardTankSnapshots";
import { ExpenseBreakdownCard } from "./ExpenseBreakdownCard";
import { MonthlyActivityPanel } from "./MonthlyActivityPanel";
import { SharedCompactCard } from "./SharedCompactCard";
import { TankWaterLevelStrip } from "./TankWaterLevelStrip";
import { useDashboardWorkspace } from "./useDashboardWorkspace";

/**
 * 總覽（Direction A1 — Water-Level Overview）：
 * 1. 本月收支脈搏 + 個人淨資產頂帶
 * 2. 水箱水位卡片列（桌面預設 4 張可展開；手機橫向滑動）
 * 3. 本月交易流水（含科目、水箱、全部／支出／收入／投資篩選）
 * 4. 副欄：本月支出分類（Top 5 + 剩餘）＋ 緊湊共享卡片（不進水箱）
 */
export default function DashboardWorkspace({
  onRecord,
}: {
  onRecord: () => void;
}) {
  const { t, i18n } = useTranslation("dashboard");
  const ws = useDashboardWorkspace();
  const transactions = useFinanceStore((s) => s.transactions || []);
  const [tanksExpanded, setTanksExpanded] = useState(false);
  const [activityFilter, setActivityFilter] = useState<ActivityFilter>("all");

  const monthBalance = ws.monthIncome - Math.abs(ws.monthExpense);
  const monthExpenseAbs = Math.abs(ws.monthExpense);
  const monthTitle = ws.monthKey.replace("-", ".");

  const tankStrip = useMemo(() => {
    void i18n.language;
    return buildDashboardTankSnapshots(
      ws.tanks,
      ws.tankTypes,
      ws.ratesMap,
      DEFAULT_VISIBLE_TANKS,
      ws.banks,
    );
  }, [ws.tanks, ws.tankTypes, ws.ratesMap, ws.banks, i18n.language]);

  const allActivityRows = useMemo(
    () =>
      buildDashboardActivityRows({
        monthKey: ws.monthKey,
        transactions,
        recentCashTx: ws.recentCashTx,
        recentInvestTx: ws.recentInvestTx,
        categoryName: ws.categoryName,
        tankNameMap: ws.tankNameMap,
        uncategorizedLabel: t("fallback.uncategorized"),
        investLabel: t("cash.investLabel"),
      }),
    [
      ws.monthKey,
      transactions,
      ws.recentCashTx,
      ws.recentInvestTx,
      ws.categoryName,
      ws.tankNameMap,
      t,
    ],
  );

  const filteredActivityRows = useMemo(
    () => filterDashboardActivityRows(allActivityRows, activityFilter),
    [allActivityRows, activityFilter],
  );

  const expenseBreakdown = useMemo(
    () =>
      buildDashboardExpenseBreakdown({
        monthKey: ws.monthKey,
        transactions,
        recentCashTx: ws.recentCashTx,
        categories: ws.categories,
        groups: ws.groups,
        ratesMap: ws.ratesMap,
        uncategorizedLabel: t("fallback.uncategorized"),
        otherLabel: t("breakdown.other"),
      }),
    [
      ws.monthKey,
      transactions,
      ws.recentCashTx,
      ws.categories,
      ws.groups,
      ws.ratesMap,
      t,
    ],
  );

  return (
    <div className="ft-overview">
      <DashboardPulseHeader
        monthTitle={monthTitle}
        monthIncome={ws.monthIncome}
        monthExpenseAbs={monthExpenseAbs}
        monthBalance={monthBalance}
        personalNetWorth={ws.personalNetWorth}
        monthStatsError={ws.monthStatsError}
        netWorthError={ws.netWorthError}
        onRecord={onRecord}
      />

      <TankWaterLevelStrip
        model={tankStrip}
        expanded={tanksExpanded}
        onToggleExpand={() => setTanksExpanded((prev) => !prev)}
        loading={ws.tanksLoading}
      />

      <div className="ft-overview-twin">
        <MonthlyActivityPanel
          rows={filteredActivityRows}
          filter={activityFilter}
          onFilterChange={setActivityFilter}
          loading={ws.recentStatsLoading}
          recentStatsError={ws.recentStatsError}
        />

        <div className="ft-overview-side">
          <ExpenseBreakdownCard
            breakdown={expenseBreakdown}
            loading={ws.recentStatsLoading}
          />
          <SharedCompactCard
            activeLedgers={ws.activeLedgers}
            activeSharedBooks={ws.activeSharedBooks}
            sharedLoadError={ws.sharedLoadError}
            loading={ws.sharedLoading}
          />
        </div>
      </div>
    </div>
  );
}
