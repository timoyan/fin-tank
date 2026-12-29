import { Eye, EyeOff } from "lucide-react";
import { useTranslation } from "react-i18next";
import { formatMoney } from "@/shared/lib/formatMoney";
import { isInstrumentPriceSyncable } from "@/shared/model/finance/fundNavSync";
import {
  canRecordDividendAssetClass,
  formatInstrumentLabel,
} from "@/shared/model/finance/portfolio";
import { normalizePortfolioAssetClass } from "@/shared/model/finance/portfolioBooks";
import { DialogShell } from "@/shared/ui/DialogShell";
import { BlockBusy } from "@/shared/ui/partialLoad";
import { PortfolioAddInstrumentForm } from "./PortfolioAddInstrumentForm";
import { PortfolioBuyForm } from "./PortfolioBuyForm";
import { PortfolioDividendForm } from "./PortfolioDividendForm";
import { PortfolioSellForm } from "./PortfolioSellForm";
import { PortfolioSyncDataSourceForm } from "./PortfolioSyncDataSourceForm";
import { PortfolioUpdatePriceForm } from "./PortfolioUpdatePriceForm";
import { PositionDetailDialog } from "./PositionDetailDialog";
import {
  type AssetFilter,
  btnGhost,
  btnPrimary,
  chipStyle,
} from "./personalPortfolioStyles";
import { usePersonalPortfolioWorkspace } from "./usePersonalPortfolioWorkspace";

const ASSET_FILTER_VALUES: readonly AssetFilter[] = [
  "all",
  "stock",
  "etf",
  "fund",
];

/** 個人投資持倉（扣可投資帳戶；與共享投資簿並存） */
export default function PersonalPortfolioPanel() {
  const { t } = useTranslation("portfolio");
  const ws = usePersonalPortfolioWorkspace();
  const rows = ws.showHidden ? ws.hiddenViews : ws.filteredViews;

  return (
    <BlockBusy
      busy={ws.sectionLoading}
      label={t("loading")}
      className="glass-panel"
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 12,
        padding: "1.25rem",
        boxSizing: "border-box",
        overflow: "hidden",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
          flexWrap: "wrap",
        }}
      >
        <h2
          style={{
            margin: 0,
            fontSize: "0.95rem",
            color: "var(--ft-text-secondary)",
            fontWeight: 600,
          }}
        >
          {t("title")}
        </h2>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          <button type="button" style={btnPrimary} onClick={ws.openAdd}>
            {t("actions.addInstrument")}
          </button>
          <button type="button" style={btnGhost} onClick={() => ws.openBuy()}>
            {t("actions.buy")}
          </button>
          {ws.syncableLinkedCount > 0 ? (
            <button
              type="button"
              style={btnGhost}
              disabled={ws.syncAllRunning || ws.syncAllCooldown}
              aria-busy={ws.syncAllRunning}
              onClick={() => void ws.handleSyncAll()}
            >
              {ws.syncAllRunning
                ? t("actions.syncing")
                : ws.syncAllCooldown
                  ? t("actions.tryLater")
                  : t("actions.syncAll")}
            </button>
          ) : null}
        </div>
      </div>
      <p
        style={{
          margin: 0,
          fontSize: "0.75rem",
          color: "var(--ft-text-muted)",
        }}
      >
        {t("subtitle")}
      </p>
      {ws.syncAllMessage ? (
        <p
          role={ws.syncAllTone === "error" ? "alert" : "status"}
          style={{
            margin: 0,
            fontSize: "0.75rem",
            color:
              ws.syncAllTone === "error"
                ? "var(--ft-danger-text)"
                : ws.syncAllTone === "warning"
                  ? "var(--ft-warning-text)"
                  : "var(--ft-success)",
          }}
        >
          {ws.syncAllMessage}
        </p>
      ) : null}

      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: 6,
          alignItems: "center",
        }}
      >
        {ASSET_FILTER_VALUES.map((value) => (
          <button
            key={value}
            type="button"
            style={chipStyle(ws.assetFilter === value)}
            onClick={() => ws.setAssetFilter(value)}
          >
            {t(`assetClasses.${value}`)}
          </button>
        ))}
        {ws.hiddenViews.length > 0 ? (
          <button
            type="button"
            style={chipStyle(ws.showHidden)}
            aria-pressed={ws.showHidden}
            aria-label={t("actions.hiddenListAria")}
            onClick={() => ws.setShowHidden((on) => !on)}
          >
            {ws.showHidden ? t("actions.hideHidden") : t("actions.showHidden")}
          </button>
        ) : null}
      </div>

      {rows.length === 0 ? (
        <p
          style={{
            margin: 0,
            fontSize: "0.8rem",
            color: "var(--ft-text-faint)",
          }}
        >
          {ws.views.length === 0
            ? ws.unboughtInstruments.length > 0
              ? t("empty.withUnbought")
              : t("empty.withoutUnbought")
            : ws.hiddenViews.length > 0
              ? t("empty.allHidden")
              : t("empty.inCategory")}
        </p>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {rows.map((v) => {
            const hidden = ws.hiddenIds.includes(v.instrument.id);
            const cls = normalizePortfolioAssetClass(v.instrument.asset_class);
            const selected = ws.active?.id === v.id;
            return (
              <div
                key={v.id}
                style={{ display: "flex", alignItems: "center", gap: 6 }}
              >
                <button
                  type="button"
                  aria-pressed={hidden}
                  aria-label={t("actions.toggleVisibilityAria", {
                    name: formatInstrumentLabel(v.instrument),
                  })}
                  onClick={() => ws.toggleInstrumentHidden(v.instrument.id)}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    width: 32,
                    height: 32,
                    padding: 0,
                    flexShrink: 0,
                    color: hidden
                      ? "var(--ft-text-muted)"
                      : "var(--ft-accent-text)",
                    background: "var(--ft-hover-wash)",
                    border: "1px solid var(--ft-border-subtle)",
                    borderRadius: 6,
                    cursor: "pointer",
                  }}
                >
                  {hidden ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
                <div
                  style={{
                    flex: 1,
                    minWidth: 0,
                    padding: 0,
                    borderRadius: 8,
                    border: selected
                      ? "1px solid var(--ft-accent-soft)"
                      : "1px solid var(--ft-border-subtle)",
                    background: selected
                      ? "var(--ft-accent-soft)"
                      : "var(--ft-glass-bg)",
                  }}
                >
                  <button
                    type="button"
                    onClick={() => ws.openDetail(v)}
                    style={{
                      width: "100%",
                      background: "transparent",
                      border: 0,
                      borderRadius: "7px 7px 0 0",
                      padding: "0.75rem 0.75rem 6px 0.75rem",
                      textAlign: "left",
                      font: "inherit",
                      color: "inherit",
                      cursor: "pointer",
                      display: "flex",
                      justifyContent: "space-between",
                      gap: 8,
                    }}
                  >
                    <span style={{ display: "block", minWidth: 0 }}>
                      <span
                        style={{
                          display: "block",
                          fontWeight: 600,
                          color: "var(--ft-text-secondary)",
                          fontSize: "0.85rem",
                        }}
                      >
                        {formatInstrumentLabel(v.instrument)}
                      </span>
                      <span
                        style={{
                          display: "block",
                          fontSize: "0.7rem",
                          color: "var(--ft-text-faint)",
                        }}
                      >
                        {t(`assetClasses.${cls}`)} · {t("metrics.quantity")}{" "}
                        {v.quantity} · {t("metrics.cost")}{" "}
                        {formatMoney(v.cost_basis, v.instrument.currency)} ·{" "}
                        {t("metrics.price")}{" "}
                        {formatMoney(
                          v.instrument.last_price,
                          v.instrument.currency,
                          { decimals: true },
                        )}
                      </span>
                      {isInstrumentPriceSyncable(v.instrument) &&
                      v.instrument.data_source_provider ? (
                        <span
                          style={{
                            display: "block",
                            fontSize: "0.7rem",
                            color: v.instrument.last_synced_nav_date
                              ? "var(--ft-accent)"
                              : "var(--ft-warning-text)",
                          }}
                        >
                          {v.instrument.last_synced_nav_date
                            ? `${v.instrument.last_synced_nav_date} · ${t(`providers.${v.instrument.data_source_provider}`)}`
                            : t("metrics.notSynced")}
                        </span>
                      ) : null}
                    </span>
                    <span
                      style={{
                        display: "block",
                        textAlign: "right",
                        flexShrink: 0,
                      }}
                    >
                      <span
                        style={{
                          display: "block",
                          fontWeight: 600,
                          color: "var(--ft-accent-pale)",
                          fontSize: "0.8rem",
                        }}
                      >
                        {formatMoney(v.market_value, v.instrument.currency)}
                      </span>
                      <span
                        style={{
                          display: "block",
                          fontSize: "0.75rem",
                          color:
                            v.unrealized_pnl >= 0
                              ? "var(--ft-success)"
                              : "var(--ft-danger-text)",
                        }}
                      >
                        {formatMoney(v.unrealized_pnl, v.instrument.currency, {
                          signed: true,
                        })}
                      </span>
                      <span
                        style={{
                          display: "block",
                          fontSize: "0.7rem",
                          color:
                            v.unrealized_pnl >= 0
                              ? "var(--ft-success-pale)"
                              : "var(--ft-danger-pale)",
                        }}
                      >
                        {v.cost_basis === 0
                          ? "—"
                          : `${v.unrealized_pnl >= 0 ? "+" : ""}${((v.unrealized_pnl / v.cost_basis) * 100).toFixed(2)}%`}
                      </span>
                    </span>
                  </button>
                  <div
                    style={{
                      display: "flex",
                      gap: 6,
                      flexWrap: "wrap",
                      padding: "0 0.75rem 0.75rem 0.75rem",
                    }}
                  >
                    <button
                      type="button"
                      style={btnGhost}
                      onClick={() => ws.openBuy(v)}
                    >
                      {t("actions.addMore")}
                    </button>
                    <button
                      type="button"
                      style={btnGhost}
                      onClick={() => ws.openSell(v)}
                    >
                      {t("actions.sell")}
                    </button>
                    {canRecordDividendAssetClass(cls) ? (
                      <button
                        type="button"
                        style={btnGhost}
                        onClick={() => ws.openDividend(v)}
                      >
                        {t("actions.dividend")}
                      </button>
                    ) : null}
                    <button
                      type="button"
                      style={btnGhost}
                      onClick={() => ws.openPrice(v)}
                    >
                      {t("actions.updatePrice")}
                    </button>
                    {isInstrumentPriceSyncable(v.instrument) ? (
                      <button
                        type="button"
                        style={btnGhost}
                        onClick={() => ws.openDataSource(v)}
                      >
                        {t("actions.dataSource")}
                      </button>
                    ) : null}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {!ws.showHidden && ws.unboughtInstruments.length > 0 ? (
        <section
          aria-label={t("watchlist.ariaLabel")}
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 8,
            marginTop: 4,
          }}
        >
          <h3
            style={{
              margin: 0,
              fontSize: "0.8rem",
              fontWeight: 600,
              color: "var(--ft-text-muted)",
            }}
          >
            {t("watchlist.title")}
          </h3>
          {ws.unboughtInstruments.map((inst) => {
            const cls = normalizePortfolioAssetClass(inst.asset_class);
            return (
              <div
                key={inst.id}
                style={{
                  borderRadius: 8,
                  border: "1px solid var(--ft-border-subtle)",
                  background: "var(--ft-glass-bg)",
                  padding: "0.75rem",
                  display: "flex",
                  flexDirection: "column",
                  gap: 6,
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <span
                    style={{
                      display: "block",
                      fontWeight: 600,
                      color: "var(--ft-text-secondary)",
                      fontSize: "0.85rem",
                    }}
                  >
                    {formatInstrumentLabel(inst)}
                  </span>
                  <span
                    style={{
                      display: "block",
                      fontSize: "0.7rem",
                      color: "var(--ft-text-faint)",
                    }}
                  >
                    {t(`assetClasses.${cls}`)} · {inst.currency}
                    {inst.last_price > 0
                      ? ` · ${t("metrics.price")} ${formatMoney(inst.last_price, inst.currency, { decimals: true })}`
                      : ""}
                  </span>
                  {isInstrumentPriceSyncable(inst) &&
                  inst.data_source_provider ? (
                    <span
                      style={{
                        display: "block",
                        fontSize: "0.7rem",
                        color: inst.last_synced_nav_date
                          ? "var(--ft-accent)"
                          : "var(--ft-warning-text)",
                      }}
                    >
                      {inst.last_synced_nav_date
                        ? `${inst.last_synced_nav_date} · ${t(`providers.${inst.data_source_provider}`)}`
                        : t("metrics.notSynced")}
                    </span>
                  ) : null}
                </div>
                <div
                  style={{
                    display: "flex",
                    gap: 6,
                    flexWrap: "wrap",
                  }}
                >
                  <button
                    type="button"
                    style={btnGhost}
                    onClick={() => ws.openBuyForInstrument(inst)}
                  >
                    {t("actions.buy")}
                  </button>
                  <button
                    type="button"
                    style={btnGhost}
                    onClick={() => ws.openPriceForInstrument(inst)}
                  >
                    {t("actions.updatePrice")}
                  </button>
                  {isInstrumentPriceSyncable(inst) ? (
                    <button
                      type="button"
                      style={btnGhost}
                      onClick={() => ws.openDataSourceForInstrument(inst)}
                    >
                      {t("actions.dataSource")}
                    </button>
                  ) : null}
                  <button
                    type="button"
                    style={btnGhost}
                    onClick={() => ws.openDeleteInstrument(inst)}
                  >
                    {t("actions.delete")}
                  </button>
                </div>
              </div>
            );
          })}
        </section>
      ) : null}

      {ws.dialog ? (
        <DialogShell
          ariaLabel={
            ws.dialog === "add"
              ? t("dialogs.addTitle")
              : ws.dialog === "buy"
                ? t("dialogs.buyTitle")
                : ws.dialog === "sell"
                  ? t("dialogs.sellTitle")
                  : ws.dialog === "dividend"
                    ? t("dialogs.dividendTitle")
                    : ws.dialog === "price"
                      ? t("dialogs.priceTitle")
                      : ws.dialog === "deleteInstrument"
                        ? t("dialogs.deleteTitle")
                        : t("dialogs.dataSourceTitle")
          }
          onClose={() => ws.setDialog(null)}
          layer="dialog"
          contentStyle={{ maxWidth: 400, width: "100%" }}
        >
          {ws.dialog === "add" && (
            <PortfolioAddInstrumentForm
              onSubmit={ws.handleAddSubmit}
              onCancel={() => ws.setDialog(null)}
            />
          )}
          {ws.dialog === "buy" && (
            <PortfolioBuyForm
              key={ws.active?.id ?? ws.activeInstrument?.id ?? "buy"}
              instruments={ws.instruments}
              activeView={ws.active}
              initialInstrumentId={
                ws.active ? null : (ws.activeInstrument?.id ?? null)
              }
              assetFilter={ws.assetFilter}
              cashTankOpts={ws.cashTankOpts}
              defaultCashTankId={ws.cashTanks[0]?.id || ""}
              onSubmit={ws.handleBuySubmit}
              onCancel={() => ws.setDialog(null)}
            />
          )}
          {ws.dialog === "sell" && ws.active && (
            <PortfolioSellForm
              activeView={ws.active}
              cashTankOpts={ws.cashTankOpts}
              defaultCashTankId={ws.cashTanks[0]?.id || ""}
              defaultCategoryId={
                ws.incomeCats[0]?.id || ws.expenseCats[0]?.id || ""
              }
              onSubmit={ws.handleSellSubmit}
              onCancel={() => ws.setDialog(null)}
            />
          )}
          {ws.dialog === "dividend" && ws.active && (
            <PortfolioDividendForm
              activeView={ws.active}
              cashTankOpts={ws.cashTankOpts}
              defaultCashTankId={ws.cashTanks[0]?.id || ""}
              defaultCategoryId={ws.defaultDividendCategoryId}
              onSubmit={ws.handleDividendSubmit}
              onCancel={() => ws.setDialog(null)}
            />
          )}
          {ws.dialog === "price" && ws.activeInstrument && (
            <PortfolioUpdatePriceForm
              initialPrice={String(ws.activeInstrument.last_price || "")}
              onSubmit={ws.handlePriceSubmit}
              onCancel={() => ws.setDialog(null)}
            />
          )}
          {ws.dialog === "dataSource" && ws.activeInstrument && (
            <PortfolioSyncDataSourceForm
              key={ws.activeInstrument.id}
              activeInstrument={ws.activeInstrument}
              syncMessage={ws.syncMessage}
              dataSourceError={ws.dataSourceError}
              syncCooldown={ws.syncCooldown}
              instrumentHidden={ws.hiddenIds.includes(ws.activeInstrument.id)}
              onSubmit={ws.handleDataSourceSubmit}
              onUnlink={ws.handleUnlinkDataSource}
              onSyncNow={ws.handleSyncNow}
              onCancel={() => ws.setDialog(null)}
            />
          )}
          {ws.dialog === "deleteInstrument" && ws.activeInstrument && (
            <div
              className="glass-panel"
              style={{
                padding: "1.25rem",
                maxWidth: 400,
                width: "100%",
                display: "flex",
                flexDirection: "column",
                gap: 10,
              }}
            >
              <h3
                style={{
                  margin: 0,
                  color: "var(--ft-accent-pale)",
                  fontSize: "1rem",
                }}
              >
                {t("dialogs.deleteTitle")}
              </h3>
              <p
                style={{
                  margin: 0,
                  fontSize: "0.85rem",
                  color: "var(--ft-text-secondary)",
                }}
              >
                {t("dialogs.deleteConfirm", {
                  name: formatInstrumentLabel(ws.activeInstrument),
                })}
              </p>
              {ws.deleteInstrumentError ? (
                <p
                  role="alert"
                  style={{
                    margin: 0,
                    fontSize: "0.75rem",
                    color: "var(--ft-danger-text)",
                  }}
                >
                  {ws.deleteInstrumentError}
                </p>
              ) : null}
              <div
                style={{
                  display: "flex",
                  justifyContent: "flex-end",
                  gap: 8,
                  flexWrap: "wrap",
                }}
              >
                <button
                  type="button"
                  style={btnGhost}
                  onClick={() => ws.setDialog(null)}
                >
                  {t("actions.cancel")}
                </button>
                <button
                  type="button"
                  style={btnPrimary}
                  onClick={ws.handleDeleteInstrumentConfirm}
                >
                  {t("actions.confirmDelete")}
                </button>
              </div>
            </div>
          )}
        </DialogShell>
      ) : null}

      {ws.detailOpen && ws.active ? (
        <PositionDetailDialog
          view={ws.active}
          onClose={() => ws.setDetailOpen(false)}
        />
      ) : null}
    </BlockBusy>
  );
}
