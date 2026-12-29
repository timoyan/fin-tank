import { useId, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { formatMoney } from "@/shared/lib/formatMoney";
import type { ExchangeRates } from "@/shared/model/finance/types";
import AppSelect from "@/shared/ui/AppSelect";
import { useOverlayFocus } from "@/shared/ui/useOverlayFocus";

interface ExchangeRateDrawerProps {
  isOpen: boolean;
  onClose?: () => void;
  rates: ExchangeRates;
  variant?: "drawer" | "page";
  hideHeader?: boolean;
}

export function ExchangeRatePanel({
  onClose,
  rates,
  variant = "drawer",
  hideHeader = false,
}: Omit<ExchangeRateDrawerProps, "isOpen">) {
  const [calcAmount, setCalcAmount] = useState("100");
  const [calcFromCurrency, setCalcFromCurrency] = useState("USD");
  const [calcToCurrency, setCalcToCurrency] = useState("TWD");

  const convertedAmount = useMemo(() => {
    if (!rates.rates) return 0;
    const fromRate = rates.rates[calcFromCurrency] || 1;
    const toRate = rates.rates[calcToCurrency] || 1;
    const amount = Number.parseFloat(calcAmount) || 0;
    if (fromRate === 0) return 0;
    return (amount / fromRate) * toRate;
  }, [calcAmount, calcFromCurrency, calcToCurrency, rates.rates]);

  const currencyKeys = Object.keys(rates.rates || {});
  const isPage = variant === "page";
  const titleId = useId();
  const panelRef = useOverlayFocus(!isPage, onClose);

  const body = (
    <>
      {/* 匯率轉換器 — 放在上方 */}
      <div
        style={{
          padding: "1rem",
          backgroundColor: "var(--ft-accent-soft)",
          borderRadius: "8px",
          border: "1px solid var(--ft-accent-soft)",
          display: "flex",
          flexDirection: "column",
          gap: "12px",
        }}
      >
        <h3
          style={{
            margin: 0,
            fontSize: "0.95rem",
            color: "var(--ft-accent)",
            fontWeight: "bold",
          }}
        >
          🧮 匯率轉換小算盤
        </h3>

        <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
          <input
            type="number"
            className="ark-input"
            value={calcAmount}
            onChange={(e) => setCalcAmount(e.target.value)}
            style={{ flex: 1, width: "100%" }}
            min="0"
          />
        </div>

        <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
          <AppSelect
            value={calcFromCurrency}
            onChange={setCalcFromCurrency}
            options={currencyKeys.map((cur) => ({
              value: cur,
              label: cur,
            }))}
            style={{ flex: 1 }}
          />
          <span style={{ color: "var(--ft-text-muted)" }}>➡️</span>
          <AppSelect
            value={calcToCurrency}
            onChange={setCalcToCurrency}
            options={currencyKeys.map((cur) => ({
              value: cur,
              label: cur,
            }))}
            style={{ flex: 1 }}
          />
        </div>

        <div
          style={{
            marginTop: "4px",
            padding: "8px",
            backgroundColor: "var(--ft-hover-wash)",
            borderRadius: "6px",
            textAlign: "center",
            fontWeight: "bold",
            color: "var(--ft-success)",
            fontSize: "1.1rem",
          }}
        >
          = {formatMoney(convertedAmount, calcToCurrency)}
        </div>
      </div>

      {/* 更新時間 */}
      <div style={{ color: "var(--ft-text-muted)", fontSize: "0.85rem" }}>
        最後更新時間:{" "}
        {rates.updated_at
          ? new Date(rates.updated_at).toLocaleString()
          : "未知"}
      </div>

      {/* 匯率列表 */}
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: "8px",
          overflowY: "auto",
          flex: 1,
        }}
      >
        {Object.entries(rates.rates || {}).map(([currency, rate]) => (
          <div
            key={currency}
            style={{
              display: "flex",
              justifyContent: "space-between",
              padding: "12px",
              backgroundColor: "var(--ft-hover-wash)",
              borderRadius: "8px",
              border: "1px solid var(--ft-hover-wash)",
            }}
          >
            <span
              style={{ color: "var(--ft-text-secondary)", fontWeight: "bold" }}
            >
              {currency}
            </span>
            <span style={{ color: "var(--ft-accent)" }}>{rate.toFixed(4)}</span>
          </div>
        ))}
        {(!rates.rates || Object.keys(rates.rates).length === 0) && (
          <div style={{ color: "var(--ft-danger)", fontSize: "0.9rem" }}>
            暫無匯率資料
          </div>
        )}
      </div>
    </>
  );

  const inner = (
    <div
      style={{
        width: isPage ? "100%" : "350px",
        height: "100%",
        boxSizing: "border-box",
        backgroundColor: isPage ? "transparent" : "var(--ft-surface)",
        borderLeft: isPage ? "none" : "1px solid var(--ft-border)",
        padding: isPage ? 0 : "2rem",
        boxShadow: isPage ? "none" : "-4px 0 15px var(--ft-overlay-scrim)",
        display: "flex",
        flexDirection: "column",
        /* 更多子頁：標題列已有 padding-bottom，勿再疊 1.5rem gap（對齊設定／排程） */
        gap: isPage ? 0 : "1.5rem",
        minHeight: 0,
      }}
    >
      {/* Header */}
      {!hideHeader &&
        (isPage ? (
          <div className="ft-more-page-header">
            <div>
              <h2 className="ft-more-page-title">匯率表</h2>
              <p className="ft-more-page-subtitle">
                檢視匯率並用小算盤換算金額
              </p>
            </div>
            {onClose ? (
              <button type="button" className="ft-more-back" onClick={onClose}>
                返回
              </button>
            ) : null}
          </div>
        ) : (
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              gap: 8,
            }}
          >
            <h2
              id={titleId}
              style={{
                margin: 0,
                color: "var(--ft-accent)",
                fontSize: "1.25rem",
                fontWeight: "bold",
                minWidth: 0,
              }}
            >
              💱 匯率表
            </h2>
            <button
              type="button"
              aria-label="關閉"
              onClick={onClose}
              style={{
                background: "transparent",
                border: "none",
                color: "var(--ft-text-muted)",
                cursor: "pointer",
                fontSize: "1.05rem",
              }}
            >
              &times;
            </button>
          </div>
        ))}

      {isPage ? (
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "1.5rem",
            flex: 1,
            minHeight: 0,
          }}
        >
          {body}
        </div>
      ) : (
        body
      )}
    </div>
  );

  if (isPage) return inner;

  return createPortal(
    <div
      style={{
        position: "fixed",
        top: 0,
        left: 0,
        width: "100vw",
        height: "100vh",
        backgroundColor: "var(--ft-overlay-scrim)",
        zIndex: 2000,
        display: "flex",
        justifyContent: "flex-end",
      }}
    >
      <button
        type="button"
        aria-hidden
        tabIndex={-1}
        onClick={onClose}
        style={{
          position: "fixed",
          inset: 0,
          border: 0,
          padding: 0,
          margin: 0,
          background: "transparent",
          cursor: "default",
        }}
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        style={{ position: "relative", zIndex: 1, height: "100%" }}
      >
        {inner}
      </div>
    </div>,
    document.body,
  );
}

export default function ExchangeRateDrawer({
  isOpen,
  onClose,
  rates,
  variant = "drawer",
}: ExchangeRateDrawerProps) {
  if (!isOpen && variant !== "page") return null;
  return (
    <ExchangeRatePanel onClose={onClose} rates={rates} variant={variant} />
  );
}
