import { useTranslation } from "react-i18next";
import { formatInstrumentLabel } from "@/shared/model/finance/portfolio";
import { DialogShell } from "@/shared/ui/DialogShell";
import type { PersonalPortfolioWs } from "./PersonalPortfolioHeader";
import { PortfolioAddInstrumentForm } from "./PortfolioAddInstrumentForm";
import { PortfolioBuyForm } from "./PortfolioBuyForm";
import { PortfolioDividendForm } from "./PortfolioDividendForm";
import { PortfolioSellForm } from "./PortfolioSellForm";
import { PortfolioSyncDataSourceForm } from "./PortfolioSyncDataSourceForm";
import { PortfolioUpdatePriceForm } from "./PortfolioUpdatePriceForm";
import { PositionDetailDialog } from "./PositionDetailDialog";
import { btnGhost, btnPrimary } from "./personalPortfolioStyles";

function DeleteInstrumentDialogBody({
  ws,
  name,
}: {
  ws: PersonalPortfolioWs;
  name: string;
}) {
  const { t } = useTranslation("portfolio");
  return (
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
        {t("dialogs.deleteConfirm", { name })}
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
  );
}

function BuyDialogBody({ ws }: { ws: PersonalPortfolioWs }) {
  return (
    <PortfolioBuyForm
      key={ws.active?.id ?? ws.activeInstrument?.id ?? "buy"}
      instruments={ws.instruments}
      activeView={ws.active}
      initialInstrumentId={ws.active ? null : (ws.activeInstrument?.id ?? null)}
      assetFilter={ws.assetFilter}
      cashTankOpts={ws.cashTankOpts}
      defaultCashTankId={ws.cashTanks[0]?.id || ""}
      onSubmit={ws.handleBuySubmit}
      onCancel={() => ws.setDialog(null)}
    />
  );
}

function SellDialogBody({
  ws,
  active,
}: {
  ws: PersonalPortfolioWs;
  active: NonNullable<PersonalPortfolioWs["active"]>;
}) {
  return (
    <PortfolioSellForm
      activeView={active}
      cashTankOpts={ws.cashTankOpts}
      defaultCashTankId={ws.cashTanks[0]?.id || ""}
      defaultCategoryId={ws.incomeCats[0]?.id || ws.expenseCats[0]?.id || ""}
      onSubmit={ws.handleSellSubmit}
      onCancel={() => ws.setDialog(null)}
    />
  );
}

function DividendDialogBody({
  ws,
  active,
}: {
  ws: PersonalPortfolioWs;
  active: NonNullable<PersonalPortfolioWs["active"]>;
}) {
  return (
    <PortfolioDividendForm
      activeView={active}
      cashTankOpts={ws.cashTankOpts}
      defaultCashTankId={ws.cashTanks[0]?.id || ""}
      defaultCategoryId={ws.defaultDividendCategoryId}
      onSubmit={ws.handleDividendSubmit}
      onCancel={() => ws.setDialog(null)}
    />
  );
}

function DataSourceDialogBody({
  ws,
  instrument,
}: {
  ws: PersonalPortfolioWs;
  instrument: NonNullable<PersonalPortfolioWs["activeInstrument"]>;
}) {
  return (
    <PortfolioSyncDataSourceForm
      key={instrument.id}
      activeInstrument={instrument}
      syncMessage={ws.syncMessage}
      dataSourceError={ws.dataSourceError}
      syncCooldown={ws.syncCooldown}
      instrumentHidden={ws.hiddenIds.includes(instrument.id)}
      onSubmit={ws.handleDataSourceSubmit}
      onUnlink={ws.handleUnlinkDataSource}
      onSyncNow={ws.handleSyncNow}
      onCancel={() => ws.setDialog(null)}
    />
  );
}

function DialogBody({ ws }: { ws: PersonalPortfolioWs }) {
  const { active, activeInstrument } = ws;
  return (
    <>
      {ws.dialog === "add" && (
        <PortfolioAddInstrumentForm
          onSubmit={ws.handleAddSubmit}
          onCancel={() => ws.setDialog(null)}
        />
      )}
      {ws.dialog === "buy" && <BuyDialogBody ws={ws} />}
      {ws.dialog === "sell" && active && (
        <SellDialogBody ws={ws} active={active} />
      )}
      {ws.dialog === "dividend" && active && (
        <DividendDialogBody ws={ws} active={active} />
      )}
      {ws.dialog === "price" && activeInstrument && (
        <PortfolioUpdatePriceForm
          initialPrice={String(activeInstrument.last_price || "")}
          onSubmit={ws.handlePriceSubmit}
          onCancel={() => ws.setDialog(null)}
        />
      )}
      {ws.dialog === "dataSource" && activeInstrument && (
        <DataSourceDialogBody ws={ws} instrument={activeInstrument} />
      )}
      {ws.dialog === "deleteInstrument" && activeInstrument && (
        <DeleteInstrumentDialogBody
          ws={ws}
          name={formatInstrumentLabel(activeInstrument)}
        />
      )}
    </>
  );
}

const DIALOG_TITLE_KEYS = {
  add: "dialogs.addTitle",
  buy: "dialogs.buyTitle",
  sell: "dialogs.sellTitle",
  dividend: "dialogs.dividendTitle",
  price: "dialogs.priceTitle",
  dataSource: "dialogs.dataSourceTitle",
  deleteInstrument: "dialogs.deleteTitle",
} as const satisfies Record<NonNullable<PersonalPortfolioWs["dialog"]>, string>;

export function PersonalPortfolioDialogs({ ws }: { ws: PersonalPortfolioWs }) {
  const { t } = useTranslation("portfolio");
  return (
    <>
      {ws.dialog ? (
        <DialogShell
          ariaLabel={t(DIALOG_TITLE_KEYS[ws.dialog])}
          onClose={() => ws.setDialog(null)}
          layer="dialog"
          contentStyle={{ maxWidth: 400, width: "100%" }}
        >
          <DialogBody ws={ws} />
        </DialogShell>
      ) : null}

      {ws.detailOpen && ws.active ? (
        <PositionDetailDialog
          view={ws.active}
          onClose={() => ws.setDetailOpen(false)}
        />
      ) : null}
    </>
  );
}
