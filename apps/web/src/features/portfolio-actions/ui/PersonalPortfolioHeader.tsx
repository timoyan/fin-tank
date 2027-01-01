import { useTranslation } from "react-i18next";
import {
  type AssetFilter,
  btnGhost,
  btnPrimary,
  chipStyle,
} from "./personalPortfolioStyles";
import type { usePersonalPortfolioWorkspace } from "./usePersonalPortfolioWorkspace";

export type PersonalPortfolioWs = ReturnType<
  typeof usePersonalPortfolioWorkspace
>;

const ASSET_FILTER_VALUES: readonly AssetFilter[] = [
  "all",
  "stock",
  "etf",
  "fund",
];

function SyncAllButton({ ws }: { ws: PersonalPortfolioWs }) {
  const { t } = useTranslation("portfolio");
  return (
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
  );
}

function SyncAllMessage({ ws }: { ws: PersonalPortfolioWs }) {
  return (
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
  );
}

export function PersonalPortfolioHeader({ ws }: { ws: PersonalPortfolioWs }) {
  const { t } = useTranslation("portfolio");
  return (
    <>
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
          {ws.syncableLinkedCount > 0 ? <SyncAllButton ws={ws} /> : null}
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
      {ws.syncAllMessage ? <SyncAllMessage ws={ws} /> : null}
    </>
  );
}

export function PersonalPortfolioFilterChips({
  ws,
}: {
  ws: PersonalPortfolioWs;
}) {
  const { t } = useTranslation("portfolio");
  return (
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
  );
}
