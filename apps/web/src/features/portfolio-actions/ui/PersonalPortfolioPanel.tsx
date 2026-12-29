import { Eye, EyeOff } from "lucide-react";
import { formatMoney } from "@/shared/lib/formatMoney";
import {
  formatFundDataSourceProviderLabel,
  isInstrumentPriceSyncable,
} from "@/shared/model/finance/fundNavSync";
import {
  canRecordDividendAssetClass,
  formatInstrumentLabel,
} from "@/shared/model/finance/portfolio";
import {
  normalizePortfolioAssetClass,
  portfolioAssetClassLabel,
} from "@/shared/model/finance/portfolioBooks";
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
  ASSET_FILTERS,
  btnGhost,
  btnPrimary,
  chipStyle,
} from "./personalPortfolioStyles";
import { usePersonalPortfolioWorkspace } from "./usePersonalPortfolioWorkspace";

/** 個人投資持倉（扣可投資帳戶；與共享投資簿並存） */
export default function PersonalPortfolioPanel() {
  const ws = usePersonalPortfolioWorkspace();
  const rows = ws.showHidden ? ws.hiddenViews : ws.filteredViews;

  return (
    <BlockBusy
      busy={ws.sectionLoading}
      label="載入投資…"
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
          投資
        </h2>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          <button type="button" style={btnPrimary} onClick={ws.openAdd}>
            新增標的
          </button>
          <button type="button" style={btnGhost} onClick={() => ws.openBuy()}>
            買入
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
                ? "同步中…"
                : ws.syncAllCooldown
                  ? "請稍後再試"
                  : "一鍵同步"}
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
        個人持倉（股票／ETF／基金）。買賣會扣／入可投資水箱；與「共享 →
        投資」簿分開。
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
        {ASSET_FILTERS.map((f) => (
          <button
            key={f.value}
            type="button"
            style={chipStyle(ws.assetFilter === f.value)}
            onClick={() => ws.setAssetFilter(f.value)}
          >
            {f.label}
          </button>
        ))}
        {ws.hiddenViews.length > 0 ? (
          <button
            type="button"
            style={chipStyle(ws.showHidden)}
            aria-pressed={ws.showHidden}
            aria-label="已隱藏列表"
            onClick={() => ws.setShowHidden((on) => !on)}
          >
            {ws.showHidden ? "隱藏已隱藏" : "顯示已隱藏"}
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
              ? "尚無持倉。可直接從下方待買入標的點「買入」。"
              : "尚無持倉。請先新增標的再買入。"
            : ws.hiddenViews.length > 0
              ? "持倉都已隱藏。"
              : "此類別尚無持倉。"}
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
                  aria-label={`切換${formatInstrumentLabel(v.instrument)}顯示`}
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
                        {portfolioAssetClassLabel(cls)} · 數量 {v.quantity} ·
                        成本 {formatMoney(v.cost_basis, v.instrument.currency)}{" "}
                        · 市價{" "}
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
                            ? `${v.instrument.last_synced_nav_date} · ${formatFundDataSourceProviderLabel(v.instrument.data_source_provider)}`
                            : "尚未同步"}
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
                      加碼
                    </button>
                    <button
                      type="button"
                      style={btnGhost}
                      onClick={() => ws.openSell(v)}
                    >
                      賣出
                    </button>
                    {canRecordDividendAssetClass(cls) ? (
                      <button
                        type="button"
                        style={btnGhost}
                        onClick={() => ws.openDividend(v)}
                      >
                        配息
                      </button>
                    ) : null}
                    <button
                      type="button"
                      style={btnGhost}
                      onClick={() => ws.openPrice(v)}
                    >
                      改市價
                    </button>
                    {isInstrumentPriceSyncable(v.instrument) ? (
                      <button
                        type="button"
                        style={btnGhost}
                        onClick={() => ws.openDataSource(v)}
                      >
                        資料來源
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
          aria-label="待買入標的"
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
            待買入標的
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
                    {portfolioAssetClassLabel(cls)} · {inst.currency}
                    {inst.last_price > 0
                      ? ` · 市價 ${formatMoney(inst.last_price, inst.currency, { decimals: true })}`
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
                        ? `${inst.last_synced_nav_date} · ${formatFundDataSourceProviderLabel(inst.data_source_provider)}`
                        : "尚未同步"}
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
                    買入
                  </button>
                  <button
                    type="button"
                    style={btnGhost}
                    onClick={() => ws.openPriceForInstrument(inst)}
                  >
                    改市價
                  </button>
                  {isInstrumentPriceSyncable(inst) ? (
                    <button
                      type="button"
                      style={btnGhost}
                      onClick={() => ws.openDataSourceForInstrument(inst)}
                    >
                      資料來源
                    </button>
                  ) : null}
                  <button
                    type="button"
                    style={btnGhost}
                    onClick={() => ws.openDeleteInstrument(inst)}
                  >
                    刪除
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
              ? "新增標的"
              : ws.dialog === "buy"
                ? "買入"
                : ws.dialog === "sell"
                  ? "賣出"
                  : ws.dialog === "dividend"
                    ? "配息"
                    : ws.dialog === "price"
                      ? "更新市價"
                      : ws.dialog === "deleteInstrument"
                        ? "刪除標的"
                        : "資料來源"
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
                刪除標的
              </h3>
              <p
                style={{
                  margin: 0,
                  fontSize: "0.85rem",
                  color: "var(--ft-text-secondary)",
                }}
              >
                確定刪除「{formatInstrumentLabel(ws.activeInstrument)}」？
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
                  取消
                </button>
                <button
                  type="button"
                  style={btnPrimary}
                  onClick={ws.handleDeleteInstrumentConfirm}
                >
                  確定刪除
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
