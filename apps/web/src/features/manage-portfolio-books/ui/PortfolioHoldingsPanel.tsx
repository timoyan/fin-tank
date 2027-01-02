import { useTranslation } from "react-i18next";
import { formatMoney } from "@/shared/lib/formatMoney";
import { ft } from "@/shared/ui/tokens";
import PortfolioHoldingDetailDialog from "./PortfolioHoldingDetailDialog";
import {
  DataSourceDialog,
  InstrumentFormDialog,
  PriceUpdateDialog,
  TradeFormDialog,
} from "./PortfolioHoldingsDialogs";
import PortfolioHoldingsRow from "./PortfolioHoldingsRow";
import { btnGhost, btnPrimary } from "./portfolioBooksDrawerStyles";
import {
  type AssetClassFilter,
  usePortfolioBookHoldingsWorkspace,
} from "./usePortfolioBookHoldingsWorkspace";

type Props = {
  bookId: string;
  bookCurrency: "TWD" | "USD";
  canEdit: boolean;
  userId?: string | null;
};

export default function PortfolioHoldingsPanel({
  bookId,
  bookCurrency,
  canEdit,
  userId,
}: Props) {
  const { t } = useTranslation("portfolioBooks");
  const ws = usePortfolioBookHoldingsWorkspace({
    bookId,
    bookCurrency,
    canEdit,
    userId,
  });

  const filterItems: Array<{ key: AssetClassFilter; label: string }> = [
    { key: "all", label: t("holdings.filterAll") },
    { key: "stock", label: t("holdings.filterStock") },
    { key: "etf", label: t("holdings.filterEtf") },
    { key: "fund", label: t("holdings.filterFund") },
  ];

  const unrealizedColor =
    ws.summary.totalUnrealizedPnl > 0
      ? ft.success
      : ws.summary.totalUnrealizedPnl < 0
        ? ft.dangerText
        : ft.text;

  const activeInstrument = ws.activeInstrument;

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap: ft.space3,
        minWidth: 0,
      }}
    >
      <p style={{ margin: 0, fontSize: ft.fontXs, color: ft.textFaint }}>
        {t("holdings.subtitle")}
      </p>

      {!canEdit ? (
        <p
          role="note"
          style={{
            margin: 0,
            padding: `${ft.space2} ${ft.space3}`,
            borderRadius: ft.radiusMd,
            border: `1px solid ${ft.borderMuted}`,
            fontSize: ft.fontXs,
            color: ft.textMuted,
          }}
        >
          {t("holdings.readOnlyHint")}
        </p>
      ) : null}

      {/* Summary bar */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(135px, 1fr))",
          gap: ft.space2,
          padding: ft.space3,
          borderRadius: ft.radiusMd,
          border: `1px solid ${ft.border}`,
          background: ft.glassBg,
          fontVariantNumeric: "tabular-nums",
        }}
      >
        <div>
          <div style={{ fontSize: ft.fontXs, color: ft.textFaint }}>
            {t("holdings.summaryMarketValue")}
          </div>
          <div style={{ fontWeight: 700, fontSize: ft.fontMd, color: ft.text }}>
            {formatMoney(ws.summary.totalMarketValue, bookCurrency)}
          </div>
        </div>
        <div>
          <div style={{ fontSize: ft.fontXs, color: ft.textFaint }}>
            {t("holdings.summaryCostBasis")}
          </div>
          <div style={{ fontWeight: 700, fontSize: ft.fontMd, color: ft.text }}>
            {formatMoney(ws.summary.totalCostBasis, bookCurrency)}
          </div>
        </div>
        <div>
          <div style={{ fontSize: ft.fontXs, color: ft.textFaint }}>
            {t("holdings.summaryUnrealized")}
          </div>
          <div
            style={{
              fontWeight: 700,
              fontSize: ft.fontMd,
              color: unrealizedColor,
            }}
          >
            {formatMoney(ws.summary.totalUnrealizedPnl, bookCurrency, {
              signed: true,
            })}
            {ws.summary.totalUnrealizedPct != null
              ? ` (${ws.summary.totalUnrealizedPct > 0 ? "+" : ""}${ws.summary.totalUnrealizedPct.toFixed(1)}%)`
              : ""}
          </div>
        </div>
        <div>
          <div style={{ fontSize: ft.fontXs, color: ft.textFaint }}>
            {t("holdings.summaryRealized")}
          </div>
          <div style={{ fontWeight: 600, fontSize: ft.fontMd, color: ft.text }}>
            {formatMoney(ws.summary.totalRealizedPnl, bookCurrency, {
              signed: true,
            })}
          </div>
        </div>
        <div>
          <div style={{ fontSize: ft.fontXs, color: ft.textFaint }}>
            {t("holdings.summaryDividends")}
          </div>
          <div style={{ fontWeight: 600, fontSize: ft.fontMd, color: ft.text }}>
            {formatMoney(ws.summary.totalDividends, bookCurrency)}
          </div>
        </div>
        <div title={t("holdings.summaryUninvestedCashHint")}>
          <div style={{ fontSize: ft.fontXs, color: ft.textFaint }}>
            {t("holdings.summaryUninvestedCash")}
          </div>
          <div
            style={{
              fontWeight: 600,
              fontSize: ft.fontMd,
              color: ft.accentPale,
            }}
          >
            {formatMoney(ws.summary.uninvestedCashRef, bookCurrency)}
          </div>
        </div>
      </div>

      {/* Filter & Actions toolbar */}
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          justifyContent: "space-between",
          alignItems: "center",
          gap: ft.space2,
        }}
      >
        <fieldset
          aria-label={t("holdings.filterAria")}
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: ft.space1,
            border: "none",
            margin: 0,
            padding: 0,
          }}
        >
          {filterItems.map((item) => {
            const active = ws.assetFilter === item.key;
            return (
              <button
                key={item.key}
                type="button"
                aria-pressed={active}
                onClick={() => ws.setAssetFilter(item.key)}
                style={{
                  ...btnGhost,
                  borderColor: active ? ft.accentStrong : ft.borderMuted,
                  color: active ? ft.accentText : ft.textMuted,
                  fontWeight: active ? 700 : 500,
                }}
              >
                {item.label}
              </button>
            );
          })}
        </fieldset>

        {canEdit ? (
          <div style={{ display: "flex", flexWrap: "wrap", gap: ft.space2 }}>
            {ws.linkedCount > 0 ? (
              <button
                type="button"
                style={btnGhost}
                disabled={ws.syncingIds.length > 0}
                onClick={() =>
                  void ws.runPriceSync(
                    ws.instruments.map((i) => i.id),
                    false,
                  )
                }
              >
                {ws.syncingIds.length > 0
                  ? t("holdings.syncing")
                  : t("holdings.syncAllPrices")}
              </button>
            ) : null}
            <button
              type="button"
              style={btnPrimary}
              onClick={() => ws.setDialog({ type: "addInstrument" })}
            >
              {t("holdings.addInstrument")}
            </button>
          </div>
        ) : null}
      </div>

      {ws.statusMsg ? (
        <p
          role="status"
          style={{ margin: 0, fontSize: ft.fontSm, color: ft.accentText }}
        >
          {ws.statusMsg}
        </p>
      ) : null}
      {ws.errorMsg || ws.loadError ? (
        <p
          role="alert"
          style={{ margin: 0, fontSize: ft.fontSm, color: ft.dangerText }}
        >
          {ws.errorMsg || ws.loadError}
        </p>
      ) : null}

      {/* Holdings list */}
      {ws.allViews.length === 0 ? (
        <div
          style={{
            padding: ft.space5,
            borderRadius: ft.radiusMd,
            border: `1px solid ${ft.border}`,
            textAlign: "center",
            color: ft.textFaint,
            fontSize: ft.fontSm,
          }}
        >
          <div
            style={{ fontWeight: 600, color: ft.textMuted, marginBottom: 4 }}
          >
            {t("holdings.emptyTitle")}
          </div>
          <div>{t("holdings.emptyHint")}</div>
        </div>
      ) : ws.activeViews.length === 0 && ws.zeroViews.length === 0 ? (
        <p style={{ margin: 0, fontSize: ft.fontSm, color: ft.textFaint }}>
          {t("holdings.emptyFiltered")}
        </p>
      ) : (
        <div
          style={{ display: "flex", flexDirection: "column", gap: ft.space2 }}
        >
          {ws.activeViews.map((v) => (
            <PortfolioHoldingsRow
              key={v.instrument.id}
              view={v}
              bookCurrency={bookCurrency}
              canEdit={canEdit}
              syncing={ws.syncingIds.includes(v.instrument.id)}
              onBuy={() =>
                ws.setDialog({
                  type: "trade",
                  instrumentId: v.instrument.id,
                  kind: "buy",
                })
              }
              onSell={() =>
                ws.setDialog({
                  type: "trade",
                  instrumentId: v.instrument.id,
                  kind: "sell",
                })
              }
              onDividend={() =>
                ws.setDialog({
                  type: "trade",
                  instrumentId: v.instrument.id,
                  kind: "dividend",
                })
              }
              onUpdatePrice={() =>
                ws.setDialog({
                  type: "price",
                  instrumentId: v.instrument.id,
                })
              }
              onEditSource={() =>
                ws.setDialog({
                  type: "source",
                  instrumentId: v.instrument.id,
                })
              }
              onSyncOne={() => void ws.runPriceSync([v.instrument.id], false)}
              onOpenDetail={() =>
                ws.setDialog({
                  type: "detail",
                  instrumentId: v.instrument.id,
                })
              }
            />
          ))}

          {ws.zeroViews.length > 0 ? (
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: ft.space2,
                marginTop: ft.space2,
              }}
            >
              <div
                style={{
                  fontSize: ft.fontXs,
                  fontWeight: 600,
                  color: ft.textFaint,
                }}
              >
                {t("holdings.zeroSectionTitle", { count: ws.zeroViews.length })}
              </div>
              {ws.zeroViews.map((v) => (
                <PortfolioHoldingsRow
                  key={v.instrument.id}
                  view={v}
                  bookCurrency={bookCurrency}
                  canEdit={canEdit}
                  syncing={ws.syncingIds.includes(v.instrument.id)}
                  onBuy={() =>
                    ws.setDialog({
                      type: "trade",
                      instrumentId: v.instrument.id,
                      kind: "buy",
                    })
                  }
                  onSell={() =>
                    ws.setDialog({
                      type: "trade",
                      instrumentId: v.instrument.id,
                      kind: "sell",
                    })
                  }
                  onDividend={() =>
                    ws.setDialog({
                      type: "trade",
                      instrumentId: v.instrument.id,
                      kind: "dividend",
                    })
                  }
                  onUpdatePrice={() =>
                    ws.setDialog({
                      type: "price",
                      instrumentId: v.instrument.id,
                    })
                  }
                  onEditSource={() =>
                    ws.setDialog({
                      type: "source",
                      instrumentId: v.instrument.id,
                    })
                  }
                  onSyncOne={() =>
                    void ws.runPriceSync([v.instrument.id], false)
                  }
                  onOpenDetail={() =>
                    ws.setDialog({
                      type: "detail",
                      instrumentId: v.instrument.id,
                    })
                  }
                />
              ))}
            </div>
          ) : null}
        </div>
      )}

      {/* Dialogs */}
      {ws.dialog.type === "addInstrument" ? (
        <InstrumentFormDialog
          mode="add"
          defaultCurrency={bookCurrency}
          onSubmit={(vals) =>
            ws.addPortfolioInstrument({
              bookId,
              ...vals,
              instrumentsSeed: ws.instruments,
            })
          }
          onClose={() => ws.setDialog({ type: "none" })}
        />
      ) : null}

      {ws.dialog.type === "editInstrument" && activeInstrument ? (
        <InstrumentFormDialog
          mode="edit"
          initial={activeInstrument}
          defaultCurrency={bookCurrency}
          currencyLocked={ws.activeInstrumentTrades.length > 0}
          onSubmit={(vals) =>
            ws.updatePortfolioInstrument({
              id: activeInstrument.id,
              symbol: vals.symbol,
              name: vals.name,
              currency: vals.currency,
              asset_class: vals.asset_class,
              instrumentsSeed: ws.instruments,
              tradesSeed: ws.trades,
            })
          }
          onClose={() => ws.setDialog({ type: "none" })}
        />
      ) : null}

      {ws.dialog.type === "trade" && activeInstrument ? (
        <TradeFormDialog
          instrument={activeInstrument}
          initialKind={ws.dialog.kind}
          onSubmit={(vals) =>
            ws.recordPortfolioTrade({
              bookId,
              instrumentId: activeInstrument.id,
              ...vals,
              created_by: userId ?? null,
              instrumentsSeed: ws.instruments,
              tradesSeed: ws.trades,
            })
          }
          onClose={() => ws.setDialog({ type: "none" })}
        />
      ) : null}

      {ws.dialog.type === "price" && activeInstrument ? (
        <PriceUpdateDialog
          instrument={activeInstrument}
          onSubmit={(price) =>
            ws.updatePortfolioInstrumentPrice({
              instrumentId: activeInstrument.id,
              price,
              instrumentSeed: activeInstrument,
            })
          }
          onClose={() => ws.setDialog({ type: "none" })}
        />
      ) : null}

      {ws.dialog.type === "source" && activeInstrument ? (
        <DataSourceDialog
          instrument={activeInstrument}
          onSave={(provider, code) => {
            const msg = ws.updatePortfolioInstrumentDataSource({
              instrumentId: activeInstrument.id,
              provider,
              code,
              instrumentSeed: activeInstrument,
            });
            if (!msg) {
              ws.setStatusMsg(
                provider
                  ? t("holdings.sourceSaved")
                  : t("holdings.sourceUnlinked"),
              );
            }
            return msg;
          }}
          onClose={() => ws.setDialog({ type: "none" })}
        />
      ) : null}

      {ws.dialog.type === "detail" && activeInstrument ? (
        <PortfolioHoldingDetailDialog
          instrument={activeInstrument}
          trades={ws.activeInstrumentTrades}
          canEdit={canEdit}
          onEditInstrument={() =>
            ws.setDialog({
              type: "editInstrument",
              instrumentId: activeInstrument.id,
            })
          }
          onDeleteInstrument={() =>
            ws.deletePortfolioInstrument({
              id: activeInstrument.id,
              instrumentsSeed: ws.instruments,
              tradesSeed: ws.trades,
            })
          }
          onUpdateTrade={(vals) =>
            ws.updatePortfolioTrade({
              ...vals,
              tradesSeed: ws.trades,
            })
          }
          onDeleteTrade={(id) =>
            ws.deletePortfolioTrade({
              id,
              tradesSeed: ws.trades,
            })
          }
          onClose={() => ws.setDialog({ type: "none" })}
        />
      ) : null}
    </div>
  );
}
