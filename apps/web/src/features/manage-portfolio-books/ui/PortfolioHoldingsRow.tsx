import { useTranslation } from "react-i18next";
import { formatMoney } from "@/shared/lib/formatMoney";
import { formatFundDataSourceProviderLabel } from "@/shared/model/finance/fundNavSync";
import type { PortfolioBookPositionView } from "@/shared/model/finance/types";
import { ft } from "@/shared/ui/tokens";
import { btnGhost } from "./portfolioBooksDrawerStyles";

type Props = {
  view: PortfolioBookPositionView;
  bookCurrency: "TWD" | "USD";
  canEdit: boolean;
  syncing?: boolean;
  onBuy: () => void;
  onSell: () => void;
  onDividend: () => void;
  onUpdatePrice: () => void;
  onEditSource: () => void;
  onSyncOne: () => void;
  onOpenDetail: () => void;
};

function fmtQty(n: number): string {
  return new Intl.NumberFormat(undefined, {
    maximumFractionDigits: 4,
  }).format(n);
}

export default function PortfolioHoldingsRow({
  view,
  bookCurrency,
  canEdit,
  syncing = false,
  onBuy,
  onSell,
  onDividend,
  onUpdatePrice,
  onEditSource,
  onSyncOne,
  onOpenDetail,
}: Props) {
  const { t } = useTranslation("portfolioBooks");
  const { instrument } = view;
  const assetBadge =
    instrument.asset_class === "etf"
      ? t("holdings.badgeEtf")
      : instrument.asset_class === "fund"
        ? t("holdings.badgeFund")
        : t("holdings.badgeStock");

  const pnlColor =
    view.unrealizedPnl > 0
      ? ft.success
      : view.unrealizedPnl < 0
        ? ft.dangerText
        : ft.textMuted;

  const isForeign = instrument.currency !== bookCurrency;
  const hasSource = Boolean(
    instrument.data_source_provider && instrument.data_source_code,
  );
  const providerLabel = hasSource
    ? formatFundDataSourceProviderLabel(instrument.data_source_provider)
    : "";

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap: ft.space2,
        padding: `${ft.space3} ${ft.space4}`,
        borderRadius: ft.radiusMd,
        border: `1px solid ${ft.border}`,
        background: ft.glassBg,
      }}
    >
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          justifyContent: "space-between",
          alignItems: "flex-start",
          gap: ft.space2,
        }}
      >
        <div style={{ minWidth: 0, flex: 1 }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              flexWrap: "wrap",
              gap: ft.space2,
            }}
          >
            <span
              style={{
                fontWeight: 700,
                fontSize: ft.fontBase,
                color: ft.text,
              }}
            >
              {instrument.symbol}
            </span>
            <span
              style={{
                fontSize: ft.fontSm,
                color: ft.textMuted,
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }}
            >
              {instrument.name}
            </span>
            <span
              style={{
                fontSize: ft.fontXs,
                padding: `1px ${ft.space2}`,
                borderRadius: ft.radiusSm,
                border: `1px solid ${ft.borderMuted}`,
                color: ft.accentPale,
              }}
            >
              {assetBadge}
            </span>
            <span
              style={{
                fontSize: ft.fontXs,
                color: ft.textFaint,
              }}
            >
              {instrument.currency}
            </span>
          </div>
          {hasSource ? (
            <div
              style={{
                marginTop: 2,
                fontSize: ft.fontXs,
                color: ft.textFaint,
              }}
            >
              {t("holdings.linkedBadge", {
                provider: providerLabel || instrument.data_source_provider,
              })}
              {instrument.last_synced_nav_date
                ? ` · ${t("holdings.lastSynced", { date: instrument.last_synced_nav_date })}`
                : ""}
            </div>
          ) : null}
        </div>

        <div style={{ textAlign: "right", flexShrink: 0 }}>
          <div
            style={{
              fontSize: ft.fontBase,
              fontWeight: 700,
              color: ft.text,
              fontVariantNumeric: "tabular-nums",
            }}
          >
            {formatMoney(view.marketValue, instrument.currency)}
          </div>
          {isForeign ? (
            <div
              style={{
                fontSize: ft.fontXs,
                color: ft.textFaint,
                fontVariantNumeric: "tabular-nums",
              }}
            >
              ≈ {formatMoney(view.marketValueBookCcy, bookCurrency)}
            </div>
          ) : null}
        </div>
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(92px, 1fr))",
          gap: ft.space2,
          fontSize: ft.fontXs,
          fontVariantNumeric: "tabular-nums",
        }}
      >
        <div>
          <span style={{ color: ft.textFaint }}>{t("holdings.colQty")} </span>
          <span style={{ color: ft.text }}>{fmtQty(view.quantity)}</span>
        </div>
        <div>
          <span style={{ color: ft.textFaint }}>
            {t("holdings.colAvgCost")}{" "}
          </span>
          <span style={{ color: ft.text }}>
            {view.quantity > 0
              ? formatMoney(view.avgCost, instrument.currency, {
                  decimals: true,
                })
              : "—"}
          </span>
        </div>
        <div>
          <span style={{ color: ft.textFaint }}>{t("holdings.colPrice")} </span>
          <span style={{ color: ft.text }}>
            {instrument.last_price > 0
              ? formatMoney(instrument.last_price, instrument.currency, {
                  decimals: true,
                })
              : "—"}
          </span>
        </div>
        <div>
          <span style={{ color: ft.textFaint }}>
            {t("holdings.colCostBasis")}{" "}
          </span>
          <span style={{ color: ft.text }}>
            {formatMoney(view.costBasis, instrument.currency)}
          </span>
        </div>
        <div>
          <span style={{ color: ft.textFaint }}>
            {t("holdings.colUnrealized")}{" "}
          </span>
          <span style={{ color: pnlColor, fontWeight: 600 }}>
            {formatMoney(view.unrealizedPnl, instrument.currency, {
              signed: true,
            })}
            {view.unrealizedPct != null
              ? ` (${view.unrealizedPct > 0 ? "+" : ""}${view.unrealizedPct.toFixed(1)}%)`
              : ""}
          </span>
        </div>
      </div>

      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: ft.space2,
          paddingTop: ft.space1,
        }}
      >
        {canEdit ? (
          <>
            <button type="button" style={btnGhost} onClick={onBuy}>
              {t("holdings.actionBuy")}
            </button>
            <button
              type="button"
              style={btnGhost}
              onClick={onSell}
              disabled={view.quantity <= 0}
            >
              {t("holdings.actionSell")}
            </button>
            <button type="button" style={btnGhost} onClick={onDividend}>
              {t("holdings.actionDividend")}
            </button>
            <button type="button" style={btnGhost} onClick={onUpdatePrice}>
              {t("holdings.actionPrice")}
            </button>
            <button type="button" style={btnGhost} onClick={onEditSource}>
              {t("holdings.actionSource")}
            </button>
            {hasSource ? (
              <button
                type="button"
                style={btnGhost}
                onClick={onSyncOne}
                disabled={syncing}
              >
                {syncing ? t("holdings.syncing") : t("holdings.syncOne")}
              </button>
            ) : null}
          </>
        ) : null}
        <button type="button" style={btnGhost} onClick={onOpenDetail}>
          {t("holdings.actionDetail")}
        </button>
      </div>
    </div>
  );
}
