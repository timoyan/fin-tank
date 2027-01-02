import { type FormEvent, useState } from "react";
import { useTranslation } from "react-i18next";
import { formatMoney } from "@/shared/lib/formatMoney";
import type {
  PortfolioBookInstrument,
  PortfolioBookTrade,
} from "@/shared/model/finance/types";
import { OverlayDialogSurface } from "@/shared/ui/OverlayDialogSurface";
import { ft } from "@/shared/ui/tokens";
import {
  btnGhost,
  btnPrimary,
  closeBtnStyle,
  inputStyle,
} from "./portfolioBooksDrawerStyles";

type Props = {
  instrument: PortfolioBookInstrument;
  trades: PortfolioBookTrade[];
  canEdit: boolean;
  onEditInstrument: () => void;
  onDeleteInstrument: () => string | null;
  onUpdateTrade: (input: {
    id: string;
    date: string;
    quantity?: number;
    unit_price?: number;
    amount?: number;
    fee?: number;
    note?: string | null;
  }) => string | null;
  onDeleteTrade: (id: string) => string | null;
  onClose: () => void;
};

function fmtNum(n: number, maxFrac = 2): string {
  return new Intl.NumberFormat(undefined, {
    maximumFractionDigits: maxFrac,
  }).format(n);
}

export default function PortfolioHoldingDetailDialog({
  instrument,
  trades,
  canEdit,
  onEditInstrument,
  onDeleteInstrument,
  onUpdateTrade,
  onDeleteTrade,
  onClose,
}: Props) {
  const { t } = useTranslation("portfolioBooks");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState({
    date: "",
    quantity: "",
    unit_price: "",
    amount: "",
    fee: "",
    note: "",
  });
  const [err, setErr] = useState<string | null>(null);

  const startEdit = (tr: PortfolioBookTrade) => {
    setErr(null);
    setEditingId(tr.id);
    setEditForm({
      date: tr.date,
      quantity: tr.kind === "dividend" ? "" : String(tr.quantity),
      unit_price: tr.kind === "dividend" ? "" : String(tr.unit_price),
      amount: tr.kind === "dividend" ? String(tr.amount) : "",
      fee: tr.fee > 0 ? String(tr.fee) : "",
      note: tr.note ?? "",
    });
  };

  const handleSaveEdit = (e: FormEvent, tr: PortfolioBookTrade) => {
    e.preventDefault();
    const fee = editForm.fee.trim() !== "" ? Number(editForm.fee) : 0;
    const msg =
      tr.kind === "dividend"
        ? onUpdateTrade({
            id: tr.id,
            date: editForm.date,
            amount: Number(editForm.amount) || 0,
            fee,
            note: editForm.note || null,
          })
        : onUpdateTrade({
            id: tr.id,
            date: editForm.date,
            quantity: Number(editForm.quantity) || 0,
            unit_price: Number(editForm.unit_price) || 0,
            fee,
            note: editForm.note || null,
          });
    if (msg) {
      setErr(msg.startsWith("holdings.errors.") ? t(msg) : msg);
      return;
    }
    setErr(null);
    setEditingId(null);
  };

  const handleDeleteTrade = (id: string) => {
    if (!window.confirm(t("holdings.confirmDeleteTrade"))) return;
    const msg = onDeleteTrade(id);
    if (msg) {
      setErr(msg.startsWith("holdings.errors.") ? t(msg) : msg);
      return;
    }
    setErr(null);
  };

  const handleDeleteInstrument = () => {
    if (!window.confirm(t("holdings.confirmDeleteInstrument"))) return;
    const msg = onDeleteInstrument();
    if (msg) {
      setErr(msg.startsWith("holdings.errors.") ? t(msg) : msg);
      return;
    }
    onClose();
  };

  const kindLabel = (k: PortfolioBookTrade["kind"]) =>
    k === "buy"
      ? t("holdings.tradeBuy")
      : k === "sell"
        ? t("holdings.tradeSell")
        : t("holdings.tradeDividend");

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 110,
        background: "var(--ft-glass-bg)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: ft.space4,
      }}
    >
      <OverlayDialogSurface
        onClose={onClose}
        label={`${instrument.symbol} ${instrument.name}`}
        style={{
          width: "min(640px, 100%)",
          maxHeight: "90vh",
          overflowY: "auto",
          padding: ft.space5,
          borderRadius: ft.radiusLg,
          border: `1px solid ${ft.border}`,
          background: ft.surfaceRaised,
          display: "flex",
          flexDirection: "column",
          gap: ft.space3,
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-start",
            gap: ft.space2,
            flexWrap: "wrap",
          }}
        >
          <div>
            <h3 style={{ margin: 0, fontSize: ft.fontLg, color: ft.text }}>
              {instrument.symbol} · {instrument.name}
            </h3>
            <div style={{ fontSize: ft.fontXs, color: ft.textFaint }}>
              {instrument.currency} · {instrument.asset_class.toUpperCase()}
            </div>
          </div>
          <div style={{ display: "flex", gap: ft.space2, flexWrap: "wrap" }}>
            {canEdit ? (
              <>
                <button
                  type="button"
                  style={btnGhost}
                  onClick={onEditInstrument}
                >
                  {t("holdings.edit")}
                </button>
                <button
                  type="button"
                  style={closeBtnStyle}
                  onClick={handleDeleteInstrument}
                >
                  {t("holdings.deleteInstrument")}
                </button>
              </>
            ) : null}
            <button type="button" style={btnGhost} onClick={onClose}>
              {t("holdings.close")}
            </button>
          </div>
        </div>

        {err ? (
          <p
            role="alert"
            style={{ margin: 0, fontSize: ft.fontSm, color: ft.dangerText }}
          >
            {err}
          </p>
        ) : null}

        <div
          style={{
            fontSize: ft.fontSm,
            fontWeight: 600,
            color: ft.text,
          }}
        >
          {t("holdings.tradeHistoryTitle", { count: trades.length })}
        </div>

        {trades.length === 0 ? (
          <p style={{ margin: 0, fontSize: ft.fontSm, color: ft.textFaint }}>
            {t("holdings.noTrades")}
          </p>
        ) : (
          <div
            style={{ display: "flex", flexDirection: "column", gap: ft.space2 }}
          >
            {trades.map((tr) =>
              editingId === tr.id ? (
                <form
                  key={tr.id}
                  onSubmit={(e) => handleSaveEdit(e, tr)}
                  style={{
                    padding: ft.space3,
                    borderRadius: ft.radiusMd,
                    border: `1px solid ${ft.borderMuted}`,
                    background: ft.glassBg,
                    display: "flex",
                    flexDirection: "column",
                    gap: ft.space2,
                  }}
                >
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns:
                        "repeat(auto-fit, minmax(110px, 1fr))",
                      gap: ft.space2,
                    }}
                  >
                    <input
                      type="date"
                      value={editForm.date}
                      onChange={(e) =>
                        setEditForm({ ...editForm, date: e.target.value })
                      }
                      style={inputStyle}
                      required
                    />
                    {tr.kind === "dividend" ? (
                      <input
                        type="number"
                        step="any"
                        min="0"
                        value={editForm.amount}
                        onChange={(e) =>
                          setEditForm({ ...editForm, amount: e.target.value })
                        }
                        placeholder={t("holdings.fieldDividendAmount")}
                        style={inputStyle}
                        required
                      />
                    ) : (
                      <>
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
                          placeholder={t("holdings.fieldQuantity")}
                          style={inputStyle}
                          required
                        />
                        <input
                          type="number"
                          step="any"
                          min="0"
                          value={editForm.unit_price}
                          onChange={(e) =>
                            setEditForm({
                              ...editForm,
                              unit_price: e.target.value,
                            })
                          }
                          placeholder={t("holdings.fieldUnitPrice")}
                          style={inputStyle}
                          required
                        />
                      </>
                    )}
                    <input
                      type="number"
                      step="any"
                      min="0"
                      value={editForm.fee}
                      onChange={(e) =>
                        setEditForm({ ...editForm, fee: e.target.value })
                      }
                      placeholder={t("holdings.fieldFee")}
                      style={inputStyle}
                    />
                  </div>
                  <input
                    type="text"
                    value={editForm.note}
                    onChange={(e) =>
                      setEditForm({ ...editForm, note: e.target.value })
                    }
                    placeholder={t("holdings.fieldNote")}
                    style={inputStyle}
                  />
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "flex-end",
                      gap: ft.space2,
                    }}
                  >
                    <button
                      type="button"
                      style={btnGhost}
                      onClick={() => setEditingId(null)}
                    >
                      {t("holdings.cancel")}
                    </button>
                    <button type="submit" style={btnPrimary}>
                      {t("holdings.save")}
                    </button>
                  </div>
                </form>
              ) : (
                <div
                  key={tr.id}
                  style={{
                    padding: `${ft.space2} ${ft.space3}`,
                    borderRadius: ft.radiusMd,
                    border: `1px solid ${ft.border}`,
                    background: ft.glassBg,
                    display: "flex",
                    flexWrap: "wrap",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: ft.space2,
                    fontSize: ft.fontSm,
                    fontVariantNumeric: "tabular-nums",
                  }}
                >
                  <div
                    style={{ display: "flex", flexDirection: "column", gap: 2 }}
                  >
                    <div>
                      <strong style={{ color: ft.text }}>
                        {kindLabel(tr.kind)}
                      </strong>{" "}
                      <span style={{ color: ft.textFaint }}>{tr.date}</span>
                    </div>
                    <div style={{ fontSize: ft.fontXs, color: ft.textMuted }}>
                      {tr.kind === "dividend"
                        ? formatMoney(tr.amount, tr.currency)
                        : `${fmtNum(tr.quantity, 4)} × ${formatMoney(tr.unit_price, tr.currency, { decimals: true })} = ${formatMoney(tr.amount, tr.currency)}`}
                      {tr.fee > 0
                        ? ` · ${t("holdings.feeLabel")} ${formatMoney(tr.fee, tr.currency, { decimals: true })}`
                        : ""}
                      {tr.note ? ` · ${tr.note}` : ""}
                    </div>
                    {tr.kind === "sell" && tr.realized_pnl != null ? (
                      <div
                        style={{
                          fontSize: ft.fontXs,
                          fontWeight: 600,
                          color:
                            tr.realized_pnl > 0
                              ? ft.success
                              : tr.realized_pnl < 0
                                ? ft.dangerText
                                : ft.textMuted,
                        }}
                      >
                        {t("holdings.fieldRealizedPnl")}:{" "}
                        {formatMoney(tr.realized_pnl, tr.currency, {
                          signed: true,
                        })}
                      </div>
                    ) : null}
                  </div>
                  {canEdit ? (
                    <div style={{ display: "flex", gap: ft.space1 }}>
                      <button
                        type="button"
                        style={btnGhost}
                        onClick={() => startEdit(tr)}
                      >
                        {t("holdings.edit")}
                      </button>
                      <button
                        type="button"
                        style={btnGhost}
                        onClick={() => handleDeleteTrade(tr.id)}
                      >
                        {t("holdings.delete")}
                      </button>
                    </div>
                  ) : null}
                </div>
              ),
            )}
          </div>
        )}
      </OverlayDialogSurface>
    </div>
  );
}
