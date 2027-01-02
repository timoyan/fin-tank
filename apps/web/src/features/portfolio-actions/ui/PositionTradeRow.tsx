import type React from "react";
import { useTranslation } from "react-i18next";
import { displayMoney } from "@/shared/lib/displayMoney";
import { ft } from "@/shared/ui/tokens";
import {
  type PositionEditFormState,
  PositionTradeEditForm,
} from "./PositionTradeEditForm";
import { btnGhost } from "./personalPortfolioStyles";

type PositionTradeRowData = {
  id: string;
  kind: string;
  quantity?: number | null;
  date: string;
  description?: string | null;
  fundingLabel: string;
  categoryLabel: string;
  amount: number;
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
  row: PositionTradeRowData;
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

export function PositionTradeRow({
  row,
  cur,
  amountsVisible,
  editDateId,
  editForm,
  editError,
  cashTankOpts,
  onOpenEdit,
  onCancelBuy,
  onDeleteDividend,
  onChangeEdit,
  onSubmitEdit,
  onCloseEdit,
}: {
  row: PositionTradeRowData;
  cur: string;
  amountsVisible: boolean;
  editDateId: string;
  editForm: PositionEditFormState | null;
  editError: string | null;
  cashTankOpts: { value: string; label: string }[];
  onOpenEdit: () => void;
  onCancelBuy: () => void;
  onDeleteDividend: () => void;
  onChangeEdit: (next: PositionEditFormState) => void;
  onSubmitEdit: (e: React.FormEvent) => void;
  onCloseEdit: () => void;
}) {
  const { t } = useTranslation("portfolio");
  const editable =
    (row.kind === "buy" && !row.id.startsWith("drip-")) || row.kind === "sell";
  const isEditing = editForm?.txId === row.id;

  return (
    <div>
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
          onEdit={onOpenEdit}
        />
        {row.kind === "buy" && !row.id.startsWith("drip-") ? (
          <button type="button" style={rowActionBtnStyle} onClick={onCancelBuy}>
            {t("actions.cancelBuy")}
          </button>
        ) : null}
        {row.kind === "dividend" ? (
          <button
            type="button"
            style={rowActionBtnStyle}
            onClick={onDeleteDividend}
          >
            {t("actions.deleteDividend")}
          </button>
        ) : null}
      </div>

      {isEditing && editForm ? (
        <PositionTradeEditForm
          editDateId={editDateId}
          editForm={editForm}
          editError={editError}
          cashTankOpts={cashTankOpts}
          onChange={onChangeEdit}
          onSubmit={onSubmitEdit}
          onCancel={onCloseEdit}
        />
      ) : null}
    </div>
  );
}
