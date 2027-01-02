import { useTranslation } from "react-i18next";
import { displayMoney } from "@/shared/lib/displayMoney";
import {
  isInstrumentPriceSyncable,
  isStockPriceProvider,
} from "@/shared/model/finance/fundNavSync";
import {
  canRecordDividendAssetClass,
  formatInstrumentLabel,
} from "@/shared/model/finance/portfolio";
import { normalizePortfolioAssetClass } from "@/shared/model/finance/portfolioBooks";
import type { PositionView } from "@/shared/model/finance/types";

export function PositionSummaryList({
  liveView,
  totalDividends,
  amountsVisible,
}: {
  liveView: PositionView;
  totalDividends: number;
  amountsVisible: boolean;
}) {
  const { t } = useTranslation("portfolio");
  const cls = normalizePortfolioAssetClass(liveView.instrument.asset_class);
  const cur = liveView.instrument.currency;

  const summaryRows: { label: string; value: string }[] = [
    {
      label: t("metrics.instrument"),
      value: formatInstrumentLabel(liveView.instrument),
    },
    { label: t("metrics.assetClass"), value: t(`assetClasses.${cls}`) },
    { label: t("metrics.currency"), value: cur },
    { label: t("metrics.quantity"), value: String(liveView.quantity) },
    {
      label: t("metrics.cost"),
      value: displayMoney(amountsVisible, liveView.cost_basis, cur),
    },
    {
      label: t("metrics.price"),
      value: displayMoney(amountsVisible, liveView.instrument.last_price, cur, {
        decimals: true,
      }),
    },
    {
      label: t("metrics.marketValue"),
      value: displayMoney(amountsVisible, liveView.market_value, cur),
    },
    {
      label: t("metrics.unrealizedPnl"),
      value: displayMoney(amountsVisible, liveView.unrealized_pnl, cur, {
        signed: true,
      }),
    },
    ...(canRecordDividendAssetClass(cls) || totalDividends > 0
      ? [
          {
            label: t("metrics.totalDividends"),
            value: displayMoney(amountsVisible, totalDividends, cur),
          },
        ]
      : []),
    ...(isInstrumentPriceSyncable(liveView.instrument) &&
    liveView.instrument.data_source_provider
      ? [
          {
            label: isStockPriceProvider(
              liveView.instrument.data_source_provider,
            )
              ? t("metrics.closePriceSource")
              : t("metrics.navSource"),
            value: liveView.instrument.last_synced_nav_date
              ? `${liveView.instrument.last_synced_nav_date} · ${t(`providers.${liveView.instrument.data_source_provider}`)}`
              : t("metrics.notSynced"),
          },
        ]
      : []),
  ];

  return (
    <dl
      style={{
        margin: 0,
        display: "grid",
        gap: "0.45rem",
        fontSize: "0.85rem",
      }}
    >
      {summaryRows.map((r) => (
        <div
          key={r.label}
          style={{
            display: "grid",
            gridTemplateColumns: "7rem 1fr",
            gap: 8,
          }}
        >
          <dt style={{ margin: 0, color: "var(--ft-text-muted)" }}>
            {r.label}
          </dt>
          <dd style={{ margin: 0, color: "var(--ft-text-secondary)" }}>
            {r.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}
