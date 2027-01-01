import { Eye, EyeOff } from "lucide-react";
import { useTranslation } from "react-i18next";
import { formatMoney } from "@/shared/lib/formatMoney";
import { isInstrumentPriceSyncable } from "@/shared/model/finance/fundNavSync";
import {
  canRecordDividendAssetClass,
  formatInstrumentLabel,
} from "@/shared/model/finance/portfolio";
import { normalizePortfolioAssetClass } from "@/shared/model/finance/portfolioBooks";
import type { PersonalPortfolioWs } from "./PersonalPortfolioHeader";
import { btnGhost } from "./personalPortfolioStyles";

type View = PersonalPortfolioWs["views"][number];
type Instrument = PersonalPortfolioWs["unboughtInstruments"][number];

function SyncStatusLine({ instrument }: { instrument: Instrument }) {
  const { t } = useTranslation("portfolio");
  if (
    !(isInstrumentPriceSyncable(instrument) && instrument.data_source_provider)
  ) {
    return null;
  }
  return (
    <span
      style={{
        display: "block",
        fontSize: "0.7rem",
        color: instrument.last_synced_nav_date
          ? "var(--ft-accent)"
          : "var(--ft-warning-text)",
      }}
    >
      {instrument.last_synced_nav_date
        ? `${instrument.last_synced_nav_date} · ${t(`providers.${instrument.data_source_provider}`)}`
        : t("metrics.notSynced")}
    </span>
  );
}

function PositionSummaryButton({
  ws,
  v,
}: {
  ws: PersonalPortfolioWs;
  v: View;
}) {
  const { t } = useTranslation("portfolio");
  const cls = normalizePortfolioAssetClass(v.instrument.asset_class);
  return (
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
          {t(`assetClasses.${cls}`)} · {t("metrics.quantity")} {v.quantity} ·{" "}
          {t("metrics.cost")} {formatMoney(v.cost_basis, v.instrument.currency)}{" "}
          · {t("metrics.price")}{" "}
          {formatMoney(v.instrument.last_price, v.instrument.currency, {
            decimals: true,
          })}
        </span>
        <SyncStatusLine instrument={v.instrument} />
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
  );
}

function PositionActions({ ws, v }: { ws: PersonalPortfolioWs; v: View }) {
  const { t } = useTranslation("portfolio");
  const cls = normalizePortfolioAssetClass(v.instrument.asset_class);
  return (
    <div
      style={{
        display: "flex",
        gap: 6,
        flexWrap: "wrap",
        padding: "0 0.75rem 0.75rem 0.75rem",
      }}
    >
      <button type="button" style={btnGhost} onClick={() => ws.openBuy(v)}>
        {t("actions.addMore")}
      </button>
      <button type="button" style={btnGhost} onClick={() => ws.openSell(v)}>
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
      <button type="button" style={btnGhost} onClick={() => ws.openPrice(v)}>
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
  );
}

function PersonalPortfolioRow({ ws, v }: { ws: PersonalPortfolioWs; v: View }) {
  const { t } = useTranslation("portfolio");
  const hidden = ws.hiddenIds.includes(v.instrument.id);
  const selected = ws.active?.id === v.id;
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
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
          color: hidden ? "var(--ft-text-muted)" : "var(--ft-accent-text)",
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
          background: selected ? "var(--ft-accent-soft)" : "var(--ft-glass-bg)",
        }}
      >
        <PositionSummaryButton ws={ws} v={v} />
        <PositionActions ws={ws} v={v} />
      </div>
    </div>
  );
}

function WatchlistItem({
  ws,
  inst,
}: {
  ws: PersonalPortfolioWs;
  inst: Instrument;
}) {
  const { t } = useTranslation("portfolio");
  const cls = normalizePortfolioAssetClass(inst.asset_class);
  return (
    <div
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
        <SyncStatusLine instrument={inst} />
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
}

export function PersonalPortfolioWatchlist({
  ws,
}: {
  ws: PersonalPortfolioWs;
}) {
  const { t } = useTranslation("portfolio");
  return (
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
      {ws.unboughtInstruments.map((inst) => (
        <WatchlistItem key={inst.id} ws={ws} inst={inst} />
      ))}
    </section>
  );
}

export function PersonalPortfolioList({
  ws,
  rows,
}: {
  ws: PersonalPortfolioWs;
  rows: View[];
}) {
  const { t } = useTranslation("portfolio");
  if (rows.length === 0) {
    return (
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
    );
  }
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      {rows.map((v) => (
        <PersonalPortfolioRow key={v.id} ws={ws} v={v} />
      ))}
    </div>
  );
}
