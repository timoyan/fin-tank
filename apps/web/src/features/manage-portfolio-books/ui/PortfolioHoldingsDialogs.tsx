import { type FormEvent, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  allowedDataSourceProvidersForInstrument,
  defaultDataSourceProviderForInstrument,
  isValidDataSourceCode,
  normalizeDataSourceCode,
} from "@/shared/model/finance/fundNavSync";
import type {
  PortfolioAssetClass,
  PortfolioBookInstrument,
  PortfolioBookTradeKind,
} from "@/shared/model/finance/types";
import AppSelect from "@/shared/ui/AppSelect";
import { OverlayDialogSurface } from "@/shared/ui/OverlayDialogSurface";
import { ft } from "@/shared/ui/tokens";
import {
  btnGhost,
  btnPrimary,
  inputStyle,
  todayLocalYmd,
} from "./portfolioBooksDrawerStyles";

const backdropStyle: React.CSSProperties = {
  position: "fixed",
  inset: 0,
  zIndex: 110,
  background: "var(--ft-glass-bg)",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  padding: ft.space4,
};

const cardStyle: React.CSSProperties = {
  width: "min(440px, 100%)",
  maxHeight: "90vh",
  overflowY: "auto",
  padding: ft.space5,
  borderRadius: ft.radiusLg,
  border: `1px solid ${ft.border}`,
  background: ft.surfaceRaised,
  display: "flex",
  flexDirection: "column",
  gap: ft.space3,
};

const labelStyle: React.CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: 4,
  fontSize: ft.fontSm,
  color: ft.textMuted,
};

function translateHoldingsError(
  t: (key: string) => string,
  msg: string,
): string {
  return msg.startsWith("holdings.errors.") ? t(msg) : msg;
}

export function InstrumentFormDialog(props: {
  mode: "add" | "edit";
  initial?: PortfolioBookInstrument | null;
  defaultCurrency: "TWD" | "USD";
  currencyLocked?: boolean;
  onSubmit: (values: {
    symbol: string;
    name: string;
    currency: "TWD" | "USD";
    asset_class: PortfolioAssetClass;
    last_price?: number;
  }) => string | null;
  onClose: () => void;
}) {
  const { t } = useTranslation("portfolioBooks");
  const [form, setForm] = useState({
    symbol: props.initial?.symbol ?? "",
    name: props.initial?.name ?? "",
    currency: (props.initial?.currency ?? props.defaultCurrency) as
      | "TWD"
      | "USD",
    asset_class: (props.initial?.asset_class ?? "stock") as PortfolioAssetClass,
    last_price:
      props.initial && props.initial.last_price > 0
        ? String(props.initial.last_price)
        : "",
  });
  const [err, setErr] = useState<string | null>(null);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const parsedPrice =
      form.last_price.trim() !== "" ? Number(form.last_price) : undefined;
    if (
      parsedPrice !== undefined &&
      (!Number.isFinite(parsedPrice) || parsedPrice < 0)
    ) {
      setErr(t("holdings.invalidPrice"));
      return;
    }
    const msg = props.onSubmit({
      symbol: form.symbol,
      name: form.name,
      currency: form.currency,
      asset_class: form.asset_class,
      ...(props.mode === "add" && parsedPrice !== undefined
        ? { last_price: parsedPrice }
        : {}),
    });
    if (msg) {
      setErr(translateHoldingsError(t, msg));
      return;
    }
    props.onClose();
  };

  return (
    <div style={backdropStyle}>
      <OverlayDialogSurface
        onClose={props.onClose}
        label={
          props.mode === "add"
            ? t("holdings.dialogAddInstrument")
            : t("holdings.dialogEditInstrument")
        }
        style={cardStyle}
      >
        <h3 style={{ margin: 0, fontSize: ft.fontLg, color: ft.text }}>
          {props.mode === "add"
            ? t("holdings.dialogAddInstrument")
            : t("holdings.dialogEditInstrument")}
        </h3>
        <form
          onSubmit={handleSubmit}
          style={{ display: "flex", flexDirection: "column", gap: ft.space3 }}
        >
          <label style={labelStyle}>
            <span>{t("holdings.fieldSymbol")}</span>
            <input
              type="text"
              value={form.symbol}
              placeholder={t("holdings.fieldSymbolPlaceholder")}
              onChange={(e) => setForm({ ...form, symbol: e.target.value })}
              style={inputStyle}
              required
            />
          </label>
          <label style={labelStyle}>
            <span>{t("holdings.fieldName")}</span>
            <input
              type="text"
              value={form.name}
              placeholder={t("holdings.fieldNamePlaceholder")}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              style={inputStyle}
              required
            />
          </label>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: ft.space2,
            }}
          >
            <div style={labelStyle}>
              <span>{t("holdings.fieldCurrency")}</span>
              <AppSelect
                value={form.currency}
                disabled={props.currencyLocked}
                onChange={(val) =>
                  setForm({
                    ...form,
                    currency: val === "USD" ? "USD" : "TWD",
                  })
                }
                options={[
                  { value: "TWD", label: "TWD" },
                  { value: "USD", label: "USD" },
                ]}
              />
              {props.currencyLocked ? (
                <span style={{ fontSize: ft.fontXs, color: ft.textFaint }}>
                  {t("holdings.currencyLockedHint")}
                </span>
              ) : null}
            </div>
            <div style={labelStyle}>
              <span>{t("holdings.fieldAssetClass")}</span>
              <AppSelect
                value={form.asset_class}
                onChange={(val) =>
                  setForm({
                    ...form,
                    asset_class:
                      val === "etf" || val === "fund" ? val : "stock",
                  })
                }
                options={[
                  { value: "stock", label: t("holdings.badgeStock") },
                  { value: "etf", label: t("holdings.badgeEtf") },
                  { value: "fund", label: t("holdings.badgeFund") },
                ]}
              />
            </div>
          </div>
          {props.mode === "add" ? (
            <label style={labelStyle}>
              <span>{t("holdings.fieldLastPrice")}</span>
              <input
                type="number"
                step="any"
                min="0"
                value={form.last_price}
                onChange={(e) =>
                  setForm({ ...form, last_price: e.target.value })
                }
                style={inputStyle}
              />
            </label>
          ) : null}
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
              display: "flex",
              justifyContent: "flex-end",
              gap: ft.space2,
            }}
          >
            <button type="button" style={btnGhost} onClick={props.onClose}>
              {t("holdings.cancel")}
            </button>
            <button type="submit" style={btnPrimary}>
              {t("holdings.save")}
            </button>
          </div>
        </form>
      </OverlayDialogSurface>
    </div>
  );
}

export function TradeFormDialog(props: {
  instrument: PortfolioBookInstrument;
  initialKind: PortfolioBookTradeKind;
  onSubmit: (values: {
    kind: PortfolioBookTradeKind;
    date: string;
    quantity?: number;
    unit_price?: number;
    amount?: number;
    fee?: number;
    note?: string | null;
  }) => string | null;
  onClose: () => void;
}) {
  const { t } = useTranslation("portfolioBooks");
  const [form, setForm] = useState({
    kind: props.initialKind,
    date: todayLocalYmd(),
    quantity: "",
    unit_price:
      props.instrument.last_price > 0
        ? String(props.instrument.last_price)
        : "",
    amount: "",
    fee: "",
    note: "",
  });
  const [err, setErr] = useState<string | null>(null);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const fee = form.fee.trim() !== "" ? Number(form.fee) : 0;
    const msg =
      form.kind === "dividend"
        ? props.onSubmit({
            kind: "dividend",
            date: form.date,
            amount: Number(form.amount) || 0,
            fee,
            note: form.note || null,
          })
        : props.onSubmit({
            kind: form.kind,
            date: form.date,
            quantity: Number(form.quantity) || 0,
            unit_price: Number(form.unit_price) || 0,
            fee,
            note: form.note || null,
          });
    if (msg) {
      setErr(translateHoldingsError(t, msg));
      return;
    }
    props.onClose();
  };

  return (
    <div style={backdropStyle}>
      <OverlayDialogSurface
        onClose={props.onClose}
        label={t("holdings.dialogTrade")}
        style={cardStyle}
      >
        <h3 style={{ margin: 0, fontSize: ft.fontLg, color: ft.text }}>
          {t("holdings.dialogTrade")} · {props.instrument.symbol}
        </h3>
        <form
          onSubmit={handleSubmit}
          style={{ display: "flex", flexDirection: "column", gap: ft.space3 }}
        >
          <div style={{ display: "flex", gap: ft.space2 }}>
            {(["buy", "sell", "dividend"] as const).map((k) => {
              const active = form.kind === k;
              const label =
                k === "buy"
                  ? t("holdings.tradeBuy")
                  : k === "sell"
                    ? t("holdings.tradeSell")
                    : t("holdings.tradeDividend");
              return (
                <button
                  key={k}
                  type="button"
                  onClick={() => setForm({ ...form, kind: k })}
                  style={{
                    ...btnGhost,
                    flex: 1,
                    borderColor: active ? ft.accentStrong : ft.borderMuted,
                    color: active ? ft.accentText : ft.textMuted,
                    fontWeight: active ? 700 : 500,
                  }}
                >
                  {label}
                </button>
              );
            })}
          </div>
          <label style={labelStyle}>
            <span>{t("holdings.fieldDate")}</span>
            <input
              type="date"
              value={form.date}
              onChange={(e) => setForm({ ...form, date: e.target.value })}
              style={inputStyle}
              required
            />
          </label>
          {form.kind === "dividend" ? (
            <label style={labelStyle}>
              <span>
                {t("holdings.fieldDividendAmount")} ({props.instrument.currency}
                )
              </span>
              <input
                type="number"
                step="any"
                min="0"
                value={form.amount}
                onChange={(e) => setForm({ ...form, amount: e.target.value })}
                style={inputStyle}
                required
              />
            </label>
          ) : (
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: ft.space2,
              }}
            >
              <label style={labelStyle}>
                <span>{t("holdings.fieldQuantity")}</span>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={form.quantity}
                  onChange={(e) =>
                    setForm({ ...form, quantity: e.target.value })
                  }
                  style={inputStyle}
                  required
                />
              </label>
              <label style={labelStyle}>
                <span>
                  {t("holdings.fieldUnitPrice")} ({props.instrument.currency})
                </span>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={form.unit_price}
                  onChange={(e) =>
                    setForm({ ...form, unit_price: e.target.value })
                  }
                  style={inputStyle}
                  required
                />
              </label>
            </div>
          )}
          <label style={labelStyle}>
            <span>
              {t("holdings.fieldFee")} ({props.instrument.currency})
            </span>
            <input
              type="number"
              step="any"
              min="0"
              value={form.fee}
              onChange={(e) => setForm({ ...form, fee: e.target.value })}
              style={inputStyle}
            />
          </label>
          <label style={labelStyle}>
            <span>{t("holdings.fieldNote")}</span>
            <input
              type="text"
              value={form.note}
              onChange={(e) => setForm({ ...form, note: e.target.value })}
              style={inputStyle}
            />
          </label>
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
              display: "flex",
              justifyContent: "flex-end",
              gap: ft.space2,
            }}
          >
            <button type="button" style={btnGhost} onClick={props.onClose}>
              {t("holdings.cancel")}
            </button>
            <button type="submit" style={btnPrimary}>
              {t("holdings.save")}
            </button>
          </div>
        </form>
      </OverlayDialogSurface>
    </div>
  );
}

export function PriceUpdateDialog(props: {
  instrument: PortfolioBookInstrument;
  onSubmit: (price: number) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation("portfolioBooks");
  const [price, setPrice] = useState(
    props.instrument.last_price > 0 ? String(props.instrument.last_price) : "",
  );
  const [err, setErr] = useState<string | null>(null);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const val = Number(price);
    if (!Number.isFinite(val) || val < 0) {
      setErr(t("holdings.invalidPrice"));
      return;
    }
    props.onSubmit(val);
    props.onClose();
  };

  return (
    <div style={backdropStyle}>
      <OverlayDialogSurface
        onClose={props.onClose}
        label={t("holdings.dialogPrice")}
        style={cardStyle}
      >
        <h3 style={{ margin: 0, fontSize: ft.fontLg, color: ft.text }}>
          {t("holdings.dialogPrice")} · {props.instrument.symbol}
        </h3>
        <form
          onSubmit={handleSubmit}
          style={{ display: "flex", flexDirection: "column", gap: ft.space3 }}
        >
          <label style={labelStyle}>
            <span>
              {t("holdings.fieldPriceValue", {
                currency: props.instrument.currency,
              })}
            </span>
            <input
              type="number"
              step="any"
              min="0"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              style={inputStyle}
              required
            />
          </label>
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
              display: "flex",
              justifyContent: "flex-end",
              gap: ft.space2,
            }}
          >
            <button type="button" style={btnGhost} onClick={props.onClose}>
              {t("holdings.cancel")}
            </button>
            <button type="submit" style={btnPrimary}>
              {t("holdings.save")}
            </button>
          </div>
        </form>
      </OverlayDialogSurface>
    </div>
  );
}

export function DataSourceDialog(props: {
  instrument: PortfolioBookInstrument;
  onSave: (provider: string | null, code: string | null) => string | null;
  onClose: () => void;
}) {
  const { t } = useTranslation("portfolioBooks");
  const allowed = allowedDataSourceProvidersForInstrument(props.instrument);
  const initialProvider =
    props.instrument.data_source_provider &&
    allowed.includes(
      props.instrument.data_source_provider as (typeof allowed)[number],
    )
      ? props.instrument.data_source_provider
      : (defaultDataSourceProviderForInstrument(props.instrument) ?? "");
  const [provider, setProvider] = useState(initialProvider);
  const [code, setCode] = useState(
    props.instrument.data_source_code ?? props.instrument.symbol,
  );
  const [err, setErr] = useState<string | null>(null);

  const providerLabel = (p: string) => {
    if (p === "sitca_fund") return t("holdings.providerSitca");
    if (p === "tdcc_fund") return t("holdings.providerTdcc");
    if (p === "tw_stock") return t("holdings.providerTwStock");
    if (p === "us_stock") return t("holdings.providerUsStock");
    return p;
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const norm = normalizeDataSourceCode(provider, code);
    if (!isValidDataSourceCode(provider, norm)) {
      setErr(t("holdings.invalidSourceCode"));
      return;
    }
    const msg = props.onSave(provider, norm);
    if (msg) {
      setErr(translateHoldingsError(t, msg));
      return;
    }
    props.onClose();
  };

  return (
    <div style={backdropStyle}>
      <OverlayDialogSurface
        onClose={props.onClose}
        label={t("holdings.dialogDataSource")}
        style={cardStyle}
      >
        <h3 style={{ margin: 0, fontSize: ft.fontLg, color: ft.text }}>
          {t("holdings.dialogDataSource")} · {props.instrument.symbol}
        </h3>
        {allowed.length === 0 ? (
          <p style={{ margin: 0, fontSize: ft.fontSm, color: ft.textMuted }}>
            {t("holdings.noSourceAvailable")}
          </p>
        ) : (
          <form
            onSubmit={handleSubmit}
            style={{ display: "flex", flexDirection: "column", gap: ft.space3 }}
          >
            <div style={labelStyle}>
              <span>{t("holdings.fieldProvider")}</span>
              <AppSelect
                value={provider}
                onChange={setProvider}
                options={allowed.map((p) => ({
                  value: p,
                  label: providerLabel(p),
                }))}
              />
            </div>
            <label style={labelStyle}>
              <span>{t("holdings.fieldSourceCode")}</span>
              <input
                type="text"
                value={code}
                placeholder={t("holdings.fieldSourceCodePlaceholder")}
                onChange={(e) => setCode(e.target.value)}
                style={inputStyle}
                required
              />
            </label>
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
                display: "flex",
                justifyContent: "space-between",
                gap: ft.space2,
              }}
            >
              {props.instrument.data_source_provider ? (
                <button
                  type="button"
                  style={btnGhost}
                  onClick={() => {
                    props.onSave(null, null);
                    props.onClose();
                  }}
                >
                  {t("holdings.unlinkSource")}
                </button>
              ) : (
                <span />
              )}
              <div style={{ display: "flex", gap: ft.space2 }}>
                <button type="button" style={btnGhost} onClick={props.onClose}>
                  {t("holdings.cancel")}
                </button>
                <button type="submit" style={btnPrimary}>
                  {t("holdings.save")}
                </button>
              </div>
            </div>
          </form>
        )}
      </OverlayDialogSurface>
    </div>
  );
}
