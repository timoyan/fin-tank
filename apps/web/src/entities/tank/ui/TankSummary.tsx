import { Eye, EyeOff } from "lucide-react";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useShallow } from "zustand/shallow";
import { usePersonalReadsEnabled } from "@/shared/lib/personalReadsGate";
import { useNetWorthQuery } from "@/shared/lib/useNetWorthQuery";
import {
  useMergedBanks,
  useMergedFundingLocations,
} from "@/shared/lib/usePersonalCatalogQuery";
import { useMergedBankBillPayments } from "@/shared/lib/usePersonalDomainQuery";
import type { SyncStatusLite } from "@/shared/lib/useSyncReconcileEpoch";
import { applyProjectedBalances } from "@/shared/model/finance/fundingBalances";
import { groupFundingByBankAndOther } from "@/shared/model/finance/fundingSections";
import { getTanksWithBalances } from "@/shared/model/finance/projections";
import { useFinanceStore } from "@/shared/model/finance/store";
import type {
  FundingLocation,
  SystemState,
} from "@/shared/model/finance/types";
import { BlockBusy } from "@/shared/ui/partialLoad";
import { TankSummaryBankSection } from "./TankSummaryBankSection";
import { TankSummaryNetWorthCard } from "./TankSummaryNetWorthCard";
import {
  readAmountsVisible,
  useIsNarrow,
  writeAmountsVisible,
} from "./tankSummaryHelpers";

type TankSummaryProps = {
  /** 登入 user id；開 personal catalog／domain GET */
  userId?: string | null;
  /** App sync status（保留給呼叫端；淨值已走 GET／invalidate） */
  syncStatus?: SyncStatusLite;
  onTankClick?: (loc: FundingLocation) => void;
  onPayBill?: (bankId: string) => void;
  onViewHistory?: (bankId: string) => void;
  /** 帳戶長頁：關閉內層 flex 捲動，改由外層捲 */
  lockInnerScroll?: boolean;
};

export default function TankSummary({
  userId = null,
  syncStatus = "synced",
  onTankClick,
  onPayBill,
  onViewHistory,
  lockInnerScroll = false,
}: TankSummaryProps = {}) {
  const { t } = useTranslation("tanks");
  const isNarrow = useIsNarrow();
  const { storeBanks, storeFundingLocations, rates, storeBankBillPayments } =
    useFinanceStore(
      useShallow((s) => ({
        storeBanks: s.banks || [],
        storeFundingLocations: s.fundingLocations || [],
        rates: s.rates,
        storeBankBillPayments: s.bankBillPayments || [],
      })),
    );

  // Catalog reads are the base truth; the store array is the optimistic
  // overlay for a local edit that has not been pushed yet.
  const readsReady = usePersonalReadsEnabled();
  const catalogEnabled = userId != null && readsReady;
  const { value: banks, loading: banksLoading } = useMergedBanks(
    storeBanks,
    catalogEnabled,
  );
  const { value: fundingLocations, loading: locationsLoading } =
    useMergedFundingLocations(storeFundingLocations, catalogEnabled);
  const { value: bankBillPayments, loading: billsLoading } =
    useMergedBankBillPayments(storeBankBillPayments, catalogEnabled);
  // getTanksWithBalances only reads fundingLocations.balance (materialized).
  const tanks = useMemo(
    () => getTanksWithBalances({ fundingLocations } as SystemState),
    [fundingLocations],
  );

  const displayLocations = useMemo(
    () => applyProjectedBalances(fundingLocations, tanks),
    [fundingLocations, tanks],
  );

  const ratesMap = rates.rates;

  // 097: tanks／portfolio／shared_books come from GET /api/stats/net-worth
  // (server sharedEquityForUser) — not store portfolio* after slim pull.
  const { value: netWorthParts, loading: netWorthLoading } = useNetWorthQuery(
    null,
    syncStatus,
  );
  const sectionLoading =
    banksLoading ||
    locationsLoading ||
    billsLoading ||
    (readsReady && netWorthLoading);
  const netWorth = netWorthParts.total;
  const totalAssets = netWorthParts.tanks;
  const portfolioMarket = netWorthParts.portfolio;
  const sharedBooksEquity = netWorthParts.sharedBooks;

  const [showZeroBalances, setShowZeroBalances] = useState(false);
  const [amountsVisible, setAmountsVisible] = useState(readAmountsVisible);

  const toggleAmountsVisible = () => {
    setAmountsVisible((prev) => {
      const next = !prev;
      writeAmountsVisible(next);
      return next;
    });
  };

  const recentBillPayments = useMemo(() => {
    const map: Record<string, { bill_year_month: string; amount: number }> = {};
    for (const payment of bankBillPayments || []) {
      if (payment.is_deleted === 1) continue;
      const existing = map[payment.bank_id];
      if (!existing || payment.bill_year_month > existing.bill_year_month) {
        map[payment.bank_id] = {
          bill_year_month: payment.bill_year_month,
          amount: payment.amount,
        };
      }
    }
    return map;
  }, [bankBillPayments]);

  const fundingSections = useMemo(
    () => groupFundingByBankAndOther(banks, displayLocations),
    [banks, displayLocations],
  );

  const getTwdBalanceLoc = (loc: FundingLocation) => {
    if (loc.currency === "TWD") return loc.balance;
    const rate = ratesMap[loc.currency];
    if (!rate) return loc.balance;
    return loc.balance / rate;
  };

  const zeroCount = displayLocations.filter(
    (l) =>
      l.is_deleted !== 1 &&
      l.kind !== "credit_card" &&
      l.balance === 0 &&
      (l.kind === "bank_account" || l.kind === "cash" || l.kind === "other"),
  ).length;

  const pad = isNarrow ? "0.85rem" : "1.5rem";
  const gap = isNarrow ? "1rem" : "1.5rem";

  return (
    <BlockBusy
      busy={sectionLoading}
      label={t("summary.loading")}
      className="glass-panel ft-tank-summary"
      testId="tank-summary"
      style={{
        padding: pad,
        display: "flex",
        flexDirection: "column",
        gap,
        height: lockInnerScroll ? "auto" : "100%",
        minHeight: 0,
        overflow: lockInnerScroll ? "visible" : "hidden",
        boxSizing: "border-box",
      }}
    >
      <div
        data-testid="tank-summary-fixed"
        style={{
          display: "flex",
          flexDirection: "column",
          gap,
          flexShrink: 0,
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: "0.75rem",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 6,
              minWidth: 0,
            }}
          >
            <h2
              style={{
                margin: 0,
                fontSize: isNarrow ? "1.1rem" : "1.25rem",
                color: "var(--ft-accent)",
                fontWeight: "bold",
              }}
            >
              {t("summary.title")}
            </h2>
            <button
              type="button"
              className="ft-btn ft-tank-touch ft-tank-touch--compact ft-tank-touch--icon"
              onClick={toggleAmountsVisible}
              aria-pressed={!amountsVisible}
              aria-label={
                amountsVisible
                  ? t("summary.hideAmounts")
                  : t("summary.showAmounts")
              }
              title={
                amountsVisible
                  ? t("summary.hideAmounts")
                  : t("summary.showAmounts")
              }
              style={{
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                padding: 0,
                color: amountsVisible
                  ? "var(--ft-accent-text)"
                  : "var(--ft-text-muted)",
                background: "var(--ft-hover-wash)",
                border: "1px solid var(--ft-border-subtle)",
                borderRadius: 6,
                cursor: "pointer",
                flexShrink: 0,
              }}
            >
              {amountsVisible ? <Eye size={18} /> : <EyeOff size={18} />}
            </button>
          </div>
          {zeroCount > 0 ? (
            <button
              type="button"
              className="ft-btn ft-tank-touch ft-tank-touch--compact"
              onClick={() => setShowZeroBalances((v) => !v)}
              aria-pressed={showZeroBalances}
              style={{
                padding: "0 10px",
                fontSize: "0.72rem",
                fontWeight: 600,
                color: showZeroBalances
                  ? "var(--ft-accent-pale)"
                  : "var(--ft-text-muted)",
                background: showZeroBalances
                  ? "var(--ft-accent-soft)"
                  : "var(--ft-hover-wash)",
                border: "1px solid var(--ft-border-subtle)",
                borderRadius: 6,
                cursor: "pointer",
                flexShrink: 0,
              }}
            >
              {showZeroBalances
                ? t("summary.hideZero")
                : t("summary.showZero", { count: zeroCount })}
            </button>
          ) : null}
        </div>

        <TankSummaryNetWorthCard
          isNarrow={isNarrow}
          amountsVisible={amountsVisible}
          netWorth={netWorth}
          totalAssets={totalAssets}
          portfolioMarket={portfolioMarket}
          sharedBooksEquity={sharedBooksEquity}
        />
      </div>

      <div
        data-testid="tank-summary-scroll"
        style={{
          flex: lockInnerScroll ? "0 0 auto" : "1 1 0",
          minHeight: lockInnerScroll ? undefined : 0,
          overflowY: lockInnerScroll ? "visible" : "auto",
          overscrollBehavior: "contain",
          WebkitOverflowScrolling: "touch",
        }}
      >
        <TankSummaryBankSection
          bankSections={fundingSections.banks}
          other={fundingSections.other}
          amountsVisible={amountsVisible}
          showZeroBalances={showZeroBalances}
          getTwdBalance={getTwdBalanceLoc}
          onTankClick={onTankClick}
          onPayBill={onPayBill}
          onViewHistory={onViewHistory}
          recentBillPayments={recentBillPayments}
        />
      </div>
    </BlockBusy>
  );
}
