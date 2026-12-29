import type React from "react";
import { useId, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useShallow } from "zustand/shallow";
import {
  buildFundingSelectGroups,
  listInvestmentFunding,
} from "@/entities/bank";
import { PersonalCategorySelect } from "@/entities/category";
import { displayMoney } from "@/shared/lib/displayMoney";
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
  isInstrumentPriceSyncable,
  isStockPriceProvider,
} from "@/shared/model/finance/fundNavSync";
import {
  canRecordDividendAssetClass,
  formatInstrumentLabel,
  getPositionViews,
  listPositionTradeDetails,
  sumPositionDividends,
} from "@/shared/model/finance/portfolio";
import { normalizePortfolioAssetClass } from "@/shared/model/finance/portfolioBooks";
import { useFinanceStore } from "@/shared/model/finance/store";
import type { PositionView } from "@/shared/model/finance/types";
import AppSelect from "@/shared/ui/AppSelect";
import { DateField } from "@/shared/ui/DateField";
import { DialogShell } from "@/shared/ui/DialogShell";
import { ft } from "@/shared/ui/tokens";
import { btnGhost, btnPrimary, inputStyle } from "./personalPortfolioStyles";

type PositionDetailDialogProps = {
  view: PositionView;
  /** 列表無隱藏開關時顯示完整金額（FR-011） */
  amountsVisible?: boolean;
  onClose: () => void;
};

type EditFormState = {
  txId: string;
  kind: "buy" | "sell";
  date: string;
  quantity: string;
  amount: string;
  cashTankId: string;
  realizedCategoryId: string;
};

const rowActionBtnStyle: React.CSSProperties = {
  ...btnGhost,
  padding: `${ft.space1} ${ft.space2}`,
  margin: `${ft.space2} ${ft.space3} ${ft.space2} 0`,
  fontSize: ft.fontSm,
  flexShrink: 0,
};

function TradeRowBody({
  row,
  cur,
  amountsVisible,
  editable,
  onEdit,
}: {
  row: {
    id: string;
    kind: string;
    quantity?: number | null;
    date: string;
    description?: string | null;
    fundingLabel: string;
    categoryLabel: string;
    amount: number;
  };
  cur: string;
  amountsVisible: boolean;
  editable: boolean;
  onEdit: () => void;
}) {
  const { t } = useTranslation("portfolio");
  const customNote =
    row.kind === "dividend" &&
    row.description?.trim() &&
    row.description.trim() !== "配息"
      ? row.description.trim()
      : null;
  const kindLabel = t(`tradeKinds.${row.kind}`, { defaultValue: row.kind });
  const rowContent = (
    <>
      <span style={{ display: "block", minWidth: 0 }}>
        <span
          style={{
            display: "block",
            color: "var(--ft-text-secondary)",
            fontWeight: 600,
          }}
        >
          <span>{kindLabel}</span>
          {row.quantity != null ? (
            <span>
              {" "}
              · {t("metrics.quantity")} {row.quantity}
            </span>
          ) : null}
        </span>
        <span style={{ display: "block", color: "var(--ft-text-faint)" }}>
          {row.date} · {row.fundingLabel}
          {row.categoryLabel !== "—" ? ` · ${row.categoryLabel}` : ""}
          {customNote ? ` · ${customNote}` : ""}
        </span>
      </span>
      <span
        style={{
          display: "block",
          color:
            row.amount >= 0 ? "var(--ft-success)" : "var(--ft-danger-text)",
          fontWeight: 600,
          flexShrink: 0,
        }}
      >
        {displayMoney(amountsVisible, row.amount, cur, {
          signed: true,
        })}
      </span>
    </>
  );
  const hasTrailingAction =
    (row.kind === "buy" && !row.id.startsWith("drip-")) ||
    row.kind === "dividend";
  const rowStyle = {
    flex: "1 1 auto",
    minWidth: 0,
    display: "flex",
    justifyContent: "space-between",
    gap: 8,
    padding: hasTrailingAction ? "0.5rem 0 0.5rem 0.6rem" : "0.5rem 0.6rem",
  };
  return editable ? (
    <button
      type="button"
      onClick={onEdit}
      style={{
        ...rowStyle,
        background: "transparent",
        border: 0,
        textAlign: "left",
        font: "inherit",
        color: "inherit",
        cursor: "pointer",
      }}
    >
      {rowContent}
    </button>
  ) : (
    <div style={rowStyle}>{rowContent}</div>
  );
}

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

  const [editForm, setEditForm] = useState<EditFormState | null>(null);
  const [editError, setEditError] = useState<string | null>(null);
  const [cancelError, setCancelError] = useState<string | null>(null);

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

  function findRealizedCategoryId(sellTxId: string): string {
    if (!sellTxId.startsWith("sell-")) return "";
    const realizedId = `realized-${sellTxId.slice("sell-".length)}`;
    const realizedTx = mergedTransactions.find(
      (t) => t.id === realizedId && t.is_deleted !== 1,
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
    const tx = mergedTransactions.find((t) => t.id === row.id);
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
        (t) =>
          t.id === `drip-${txId.slice("div-".length)}` &&
          t.is_deleted !== 1 &&
          t.kind === "buy" &&
          t.position_id === view.id,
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
            {rows.map((row) => {
              const editable =
                (row.kind === "buy" && !row.id.startsWith("drip-")) ||
                row.kind === "sell";
              const isEditing = editForm?.txId === row.id;
              return (
                <div key={row.id}>
                  <div
                    style={{
                      padding: 0,
                      borderRadius: 6,
                      border: isEditing
                        ? "1px solid var(--ft-accent-soft)"
                        : "1px solid var(--ft-border-subtle)",
                      background: isEditing
                        ? "var(--ft-accent-soft)"
                        : "var(--ft-glass-bg)",
                      display: "flex",
                      alignItems: "flex-start",
                      gap: 8,
                      fontSize: "0.75rem",
                    }}
                  >
                    <TradeRowBody
                      row={row}
                      cur={cur}
                      amountsVisible={amountsVisible}
                      editable={editable}
                      onEdit={() => openEdit(row)}
                    />
                    {row.kind === "buy" && !row.id.startsWith("drip-") ? (
                      <button
                        type="button"
                        style={rowActionBtnStyle}
                        onClick={() => cancelBuy(row.id)}
                      >
                        {t("actions.cancelBuy")}
                      </button>
                    ) : null}
                    {row.kind === "dividend" ? (
                      <button
                        type="button"
                        style={rowActionBtnStyle}
                        onClick={() => deleteDividend(row.id)}
                      >
                        {t("actions.deleteDividend")}
                      </button>
                    ) : null}
                  </div>

                  {isEditing && editForm ? (
                    <form
                      onSubmit={submitEdit}
                      style={{
                        marginTop: 6,
                        padding: "0.6rem",
                        borderRadius: 6,
                        border: "1px solid var(--ft-accent-soft-strong)",
                        background: "var(--ft-accent-soft)",
                        display: "flex",
                        flexDirection: "column",
                        gap: 8,
                      }}
                    >
                      <label
                        htmlFor={editDateId}
                        style={{
                          fontSize: "0.7rem",
                          color: "var(--ft-text-dim)",
                          display: "flex",
                          flexDirection: "column",
                          gap: 4,
                        }}
                      >
                        {t("forms.date")}
                        <DateField
                          id={editDateId}
                          value={editForm.date}
                          onChange={(date) =>
                            setEditForm({
                              ...editForm,
                              date,
                            })
                          }
                          required
                        />
                      </label>
                      <label
                        style={{
                          fontSize: "0.7rem",
                          color: "var(--ft-text-dim)",
                          display: "flex",
                          flexDirection: "column",
                          gap: 4,
                        }}
                      >
                        {t("forms.quantity")}
                        <input
                          type="number"
                          step="any"
                          min="0"
                          value={editForm.quantity}
                          onChange={(e) =>
                            setEditForm({
                              ...editForm,
                              quantity: e.target.value,
                            })
                          }
                          required
                          style={inputStyle}
                        />
                      </label>
                      <label
                        style={{
                          fontSize: "0.7rem",
                          color: "var(--ft-text-dim)",
                          display: "flex",
                          flexDirection: "column",
                          gap: 4,
                        }}
                      >
                        {t("forms.tradeAmount")}
                        <input
                          type="number"
                          step="any"
                          min="0"
                          value={editForm.amount}
                          onChange={(e) =>
                            setEditForm({
                              ...editForm,
                              amount: e.target.value,
                            })
                          }
                          required
                          style={inputStyle}
                        />
                      </label>
                      <div
                        style={{
                          fontSize: "0.7rem",
                          color: "var(--ft-text-dim)",
                          display: "flex",
                          flexDirection: "column",
                          gap: 4,
                        }}
                      >
                        <span>
                          {editForm.kind === "buy"
                            ? t("forms.debitTank")
                            : t("forms.creditTank")}
                        </span>
                        <AppSelect
                          value={editForm.cashTankId}
                          onChange={(v) =>
                            setEditForm({ ...editForm, cashTankId: v })
                          }
                          required
                          options={cashTankOpts}
                          aria-label={
                            editForm.kind === "buy"
                              ? t("forms.debitTank")
                              : t("forms.creditTank")
                          }
                        />
                      </div>
                      {editForm.kind === "sell" ? (
                        <div
                          style={{
                            fontSize: "0.7rem",
                            color: "var(--ft-text-dim)",
                            display: "flex",
                            flexDirection: "column",
                            gap: 4,
                          }}
                        >
                          <span>{t("forms.realizedCategory")}</span>
                          <PersonalCategorySelect
                            mode="payment"
                            value={editForm.realizedCategoryId}
                            onChange={(v) =>
                              setEditForm({
                                ...editForm,
                                realizedCategoryId: v,
                              })
                            }
                            required
                            aria-label={t("forms.realizedCategory")}
                          />
                        </div>
                      ) : null}

                      {editError ? (
                        <p
                          role="alert"
                          style={{
                            margin: 0,
                            fontSize: "0.75rem",
                            color: "var(--ft-danger-text)",
                          }}
                        >
                          {editError}
                        </p>
                      ) : null}

                      <div
                        style={{
                          display: "flex",
                          justifyContent: "flex-end",
                          gap: 6,
                        }}
                      >
                        <button
                          type="button"
                          style={btnGhost}
                          onClick={closeEdit}
                        >
                          {t("actions.cancel")}
                        </button>
                        <button type="submit" style={btnPrimary}>
                          {t("actions.save")}
                        </button>
                      </div>
                    </form>
                  ) : null}
                </div>
              );
            })}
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
