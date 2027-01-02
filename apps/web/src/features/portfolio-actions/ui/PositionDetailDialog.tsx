import type React from "react";
import { useId, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useShallow } from "zustand/shallow";
import {
  buildFundingSelectGroups,
  listInvestmentFunding,
} from "@/entities/bank";
import { usePersonalReadsEnabled } from "@/shared/lib/personalReadsGate";
import { useMergedPositionTransactions } from "@/shared/lib/useMergedPositionTransactions";
import {
  useMergedBanks,
  useMergedFundingLocations,
} from "@/shared/lib/usePersonalCatalogQuery";
import {
  useMergedInstruments,
  useMergedPositions,
} from "@/shared/lib/usePersonalDomainQuery";
import {
  formatInstrumentLabel,
  getPositionViews,
  listPositionTradeDetails,
  sumPositionDividends,
} from "@/shared/model/finance/portfolio";
import { useFinanceStore } from "@/shared/model/finance/store";
import type { PositionView } from "@/shared/model/finance/types";
import { DialogShell } from "@/shared/ui/DialogShell";
import { PositionSummaryList } from "./PositionSummaryList";
import type { PositionEditFormState } from "./PositionTradeEditForm";
import { PositionTradeRow } from "./PositionTradeRow";
import { btnGhost, btnPrimary } from "./personalPortfolioStyles";

type PositionDetailDialogProps = {
  view: PositionView;
  /** 列表無隱藏開關時顯示完整金額（FR-011） */
  amountsVisible?: boolean;
  onClose: () => void;
};

export function PositionDetailDialog({
  view,
  amountsVisible = true,
  onClose,
}: PositionDetailDialogProps) {
  const { t } = useTranslation("portfolio");
  const editDateId = useId();
  const slice = useFinanceStore(
    useShallow((s) => ({
      transactions: s.transactions || [],
      storeBanks: s.banks || [],
      storeFundingLocations: s.fundingLocations || [],
      categories: s.categories || [],
      storePositions: s.positions || [],
      storeInstruments: s.instruments || [],
    })),
  );
  const catalogEnabled = usePersonalReadsEnabled();
  const { value: banks } = useMergedBanks(slice.storeBanks, catalogEnabled);
  const { value: fundingLocations } = useMergedFundingLocations(
    slice.storeFundingLocations,
    catalogEnabled,
  );
  const { value: instruments } = useMergedInstruments(
    slice.storeInstruments,
    catalogEnabled,
  );
  const { value: positions } = useMergedPositions(
    slice.storePositions,
    catalogEnabled,
  );
  const { value: mergedTransactions } = useMergedPositionTransactions(
    slice.transactions,
    view.id,
    catalogEnabled,
  );
  const editPositionTrade = useFinanceStore((s) => s.editPositionTrade);
  const deletePositionBuy = useFinanceStore((s) => s.deletePositionBuy);
  const deletePositionDividend = useFinanceStore(
    (s) => s.deletePositionDividend,
  );

  // 明細列表／彙總改動後即時反映，不依賴父層是否重算 `view` prop
  const liveView = useMemo(() => {
    const views = getPositionViews({
      instruments,
      positions,
    });
    return views.find((v) => v.id === view.id) || view;
  }, [instruments, positions, view]);

  const detailSlice = useMemo(
    () => ({
      ...slice,
      transactions: mergedTransactions,
      banks,
      fundingLocations,
      instruments,
      positions,
    }),
    [
      slice,
      mergedTransactions,
      banks,
      fundingLocations,
      instruments,
      positions,
    ],
  );

  const rows = useMemo(
    () => listPositionTradeDetails(detailSlice, view.id),
    [detailSlice, view.id],
  );
  const totalDividends = useMemo(
    () => sumPositionDividends(mergedTransactions, view.id),
    [mergedTransactions, view.id],
  );

  const cashTankOpts = useMemo(() => {
    const invTanks = listInvestmentFunding(fundingLocations);
    return buildFundingSelectGroups(invTanks, banks).flatMap((g) =>
      g.options.map((o) => ({
        value: o.value,
        label: `${g.label} · ${o.label}`,
      })),
    );
  }, [fundingLocations, banks]);

  const [editForm, setEditForm] = useState<PositionEditFormState | null>(null);
  const [editError, setEditError] = useState<string | null>(null);
  const [cancelError, setCancelError] = useState<string | null>(null);

  const cur = liveView.instrument.currency;

  function findRealizedCategoryId(sellTxId: string): string {
    if (!sellTxId.startsWith("sell-")) return "";
    const realizedId = `realized-${sellTxId.slice("sell-".length)}`;
    const realizedTx = mergedTransactions.find(
      (tx) => tx.id === realizedId && tx.is_deleted !== 1,
    );
    return realizedTx?.category_id || "";
  }

  function openEdit(row: (typeof rows)[number]) {
    if (
      (row.kind !== "buy" || row.id.startsWith("drip-")) &&
      row.kind !== "sell"
    ) {
      return;
    }
    const tx = mergedTransactions.find((item) => item.id === row.id);
    if (!tx) return;
    setEditError(null);
    setCancelError(null);
    setEditForm({
      txId: row.id,
      kind: row.kind,
      date: tx.date,
      quantity: String(Math.abs(tx.quantity ?? 0)),
      amount: String(Math.abs(tx.amount)),
      cashTankId: tx.source_funding_id,
      realizedCategoryId:
        row.kind === "sell" ? findRealizedCategoryId(row.id) : "",
    });
  }

  function closeEdit() {
    setEditForm(null);
    setEditError(null);
  }

  function cancelBuy(txId: string) {
    if (!window.confirm(t("confirm.cancelBuy"))) {
      return;
    }
    const error = deletePositionBuy({
      txId,
      positionSeed: liveView,
      positionTrades: mergedTransactions,
      fundingSeeds: fundingLocations,
    });
    if (error) {
      setCancelError(error);
      return;
    }
    setCancelError(null);
    if (editForm?.txId === txId) closeEdit();
  }

  function deleteDividend(txId: string) {
    const hasPairedDrip =
      txId.startsWith("div-") &&
      mergedTransactions.some(
        (item) =>
          item.id === `drip-${txId.slice("div-".length)}` &&
          item.is_deleted !== 1 &&
          item.kind === "buy" &&
          item.position_id === view.id,
      );
    const confirmMsg = hasPairedDrip
      ? t("confirm.deleteDividendWithDrip")
      : t("confirm.deleteDividend");
    if (!window.confirm(confirmMsg)) {
      return;
    }
    const error = deletePositionDividend({
      txId,
      positionSeed: liveView,
      positionTrades: mergedTransactions,
      fundingSeeds: fundingLocations,
    });
    if (error) {
      setCancelError(error);
      return;
    }
    setCancelError(null);
    const pairedDripId = txId.startsWith("div-")
      ? `drip-${txId.slice("div-".length)}`
      : null;
    if (
      editForm &&
      (editForm.txId === txId ||
        (pairedDripId !== null && editForm.txId === pairedDripId))
    ) {
      closeEdit();
    }
  }

  function submitEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editForm) return;
    const quantity = Number.parseFloat(editForm.quantity);
    const amount = Number.parseFloat(editForm.amount);
    if (
      !editForm.date ||
      Number.isNaN(quantity) ||
      quantity <= 0 ||
      Number.isNaN(amount) ||
      amount <= 0 ||
      !editForm.cashTankId ||
      (editForm.kind === "sell" && !editForm.realizedCategoryId)
    ) {
      setEditError(t("validation.editIncomplete"));
      return;
    }
    const error = editPositionTrade({
      txId: editForm.txId,
      date: editForm.date,
      quantity,
      amount,
      cashTankId: editForm.cashTankId,
      realizedCategoryId:
        editForm.kind === "sell" ? editForm.realizedCategoryId : undefined,
      positionSeed: liveView,
      positionTrades: mergedTransactions,
      fundingSeeds: fundingLocations,
    });
    if (error) {
      setEditError(error);
      return;
    }
    closeEdit();
  }

  return (
    <DialogShell
      ariaLabel={t("dialogs.detailAria", {
        name: formatInstrumentLabel(liveView.instrument),
      })}
      onClose={onClose}
      layer="dialog"
      contentClassName="glass-panel"
      contentStyle={{
        padding: "1.25rem",
        maxWidth: 460,
        display: "flex",
        flexDirection: "column",
        gap: 12,
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 8,
        }}
      >
        <strong style={{ color: "var(--ft-text-secondary)", fontSize: "1rem" }}>
          {t("dialogs.detailTitle")}
        </strong>
        <button type="button" style={btnGhost} onClick={onClose}>
          {t("actions.close")}
        </button>
      </div>

      <PositionSummaryList
        liveView={liveView}
        totalDividends={totalDividends}
        amountsVisible={amountsVisible}
      />

      <div
        style={{
          borderTop: "1px solid var(--ft-border-subtle)",
          paddingTop: 10,
        }}
      >
        <strong
          style={{
            color: "var(--ft-text-secondary)",
            fontSize: "0.85rem",
            display: "block",
            marginBottom: 8,
          }}
        >
          {t("dialogs.tradesTitle")}
        </strong>
        {cancelError ? (
          <p
            role="alert"
            style={{
              margin: "0 0 8px",
              fontSize: "0.75rem",
              color: "var(--ft-danger-text)",
            }}
          >
            {cancelError}
          </p>
        ) : null}
        {rows.length === 0 ? (
          <p
            style={{
              margin: 0,
              fontSize: "0.8rem",
              color: "var(--ft-text-faint)",
            }}
          >
            {t("empty.noTrades")}
          </p>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            {rows.map((row) => (
              <PositionTradeRow
                key={row.id}
                row={row}
                cur={cur}
                amountsVisible={amountsVisible}
                editDateId={editDateId}
                editForm={editForm}
                editError={editError}
                cashTankOpts={cashTankOpts}
                onOpenEdit={() => openEdit(row)}
                onCancelBuy={() => cancelBuy(row.id)}
                onDeleteDividend={() => deleteDividend(row.id)}
                onChangeEdit={setEditForm}
                onSubmitEdit={submitEdit}
                onCloseEdit={closeEdit}
              />
            ))}
          </div>
        )}
      </div>

      <div>
        <button type="button" style={btnPrimary} onClick={onClose}>
          {t("actions.close")}
        </button>
      </div>
    </DialogShell>
  );
}
