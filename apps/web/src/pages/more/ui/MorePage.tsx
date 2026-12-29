import { lazy, Suspense } from "react";
import { useTranslation } from "react-i18next";
import { ExchangeRatePanel } from "@/features/manage-exchange-rates";
import { useMoreTab } from "@/shared/lib/uiQuery";
import { useFinanceStore } from "@/shared/model/finance/store";
import MoreLayout from "@/widgets/more-workspace";
import RetirementLayout from "@/widgets/retirement-workspace";
import ScheduleLayout from "@/widgets/schedule-workspace";
import { MoreAccountPanel } from "./MoreAccountPanel";

const SettingsPanel = lazy(() =>
  import("@/widgets/settings-drawer").then((m) => ({
    default: m.SettingsPanel,
  })),
);

function MoreRatesTab() {
  const rates = useFinanceStore((s) => s.rates);
  return <ExchangeRatePanel variant="page" rates={rates} hideHeader />;
}

/** `/more` — 窄螢幕更多工作區（帳號｜排程｜退休｜設定｜匯率 Tab） */
export default function MorePage() {
  const { t } = useTranslation("common");
  const { moreTab, setMoreTab } = useMoreTab();

  return (
    <MoreLayout activeTab={moreTab} onTabChange={setMoreTab}>
      {moreTab === "account" && <MoreAccountPanel />}
      {moreTab === "schedule" && <ScheduleLayout embedInMore />}
      {moreTab === "retirement" && <RetirementLayout embedInMore />}
      {moreTab === "settings" && (
        <Suspense
          fallback={
            <div
              style={{
                padding: "var(--ft-space-4)",
                color: "var(--ft-text-muted)",
                fontSize: "var(--ft-font-sm)",
              }}
            >
              {t("loading")}
            </div>
          }
        >
          <SettingsPanel variant="page" hideHeader />
        </Suspense>
      )}
      {moreTab === "rates" && <MoreRatesTab />}
    </MoreLayout>
  );
}
