import { useEffect, useId, useRef, useState } from "react";
import { PersonalCategorySelect } from "@/entities/category";
import {
  AUTO_DIVIDEND_CATEGORY_VALUE,
  formatInstrumentLabel,
} from "@/shared/model/finance/portfolio";
import { todayLocalYmd } from "@/shared/model/finance/scheduleTime";
import type { PositionView } from "@/shared/model/finance/types";
import AppSelect from "@/shared/ui/AppSelect";
import { DateField } from "@/shared/ui/DateField";
import { Field } from "./PersonalPortfolioField";
import { btnGhost, btnPrimary, inputStyle } from "./personalPortfolioStyles";

export interface PortfolioDividendFormProps {
  activeView: PositionView;
  cashTankOpts: { value: string; label: string }[];
  defaultCashTankId: string;
  defaultCategoryId: string;
  onSubmit: (values: {
    date: string;
    cashTankId: string;
    amount: string;
    categoryId: string;
    description: string;
    reinvest: boolean;
    reinvestQuantity: string;
  }) => void;
  onCancel: () => void;
}

const AUTO_DIVIDEND_TOP_OPTIONS = [
  {
    value: AUTO_DIVIDEND_CATEGORY_VALUE,
    label: "投資 · 配息（送出時自動建立）",
  },
];

const labelWrapStyle: React.CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: 4,
  fontSize: "0.75rem",
  color: "var(--ft-text-dim)",
};

export function PortfolioDividendForm({
  activeView,
  cashTankOpts,
  defaultCashTankId,
  defaultCategoryId,
  onSubmit,
  onCancel,
}: PortfolioDividendFormProps) {
  const dateId = useId();
  const amountId = useId();
  const descId = useId();
  const reinvestQtyId = useId();

  const [form, setForm] = useState({
    date: todayLocalYmd(),
    cashTankId: defaultCashTankId,
    amount: "",
    categoryId: defaultCategoryId || AUTO_DIVIDEND_CATEGORY_VALUE,
    description: "",
    reinvest: false,
    reinvestQuantity: "",
  });
  const [error, setError] = useState<string | null>(null);
  const categoryTouchedRef = useRef(false);

  useEffect(() => {
    if (!defaultCategoryId && !defaultCashTankId) return;
    setForm((prev) => {
      const nextCategoryId =
        !categoryTouchedRef.current &&
        (prev.categoryId === "" ||
          prev.categoryId === AUTO_DIVIDEND_CATEGORY_VALUE) &&
        defaultCategoryId
          ? defaultCategoryId
          : prev.categoryId;
      const nextCashTankId =
        prev.cashTankId === "" && defaultCashTankId
          ? defaultCashTankId
          : prev.cashTankId;
      if (
        nextCategoryId === prev.categoryId &&
        nextCashTankId === prev.cashTankId
      ) {
        return prev;
      }
      return {
        ...prev,
        categoryId: nextCategoryId,
        cashTankId: nextCashTankId,
      };
    });
  }, [defaultCategoryId, defaultCashTankId]);

  const noCashTanks = cashTankOpts.length === 0;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (noCashTanks || !form.cashTankId) {
      setError("請先建立並選擇入帳水箱");
      return;
    }
    if (!form.date) {
      setError("請選擇配息日期");
      return;
    }
    const amt = Number.parseFloat(form.amount);
    if (!Number.isFinite(amt) || amt <= 0) {
      setError("請輸入大於 0 的配息金額");
      return;
    }
    if (!form.categoryId) {
      setError("請選擇收入科目");
      return;
    }
    if (form.reinvest) {
      const qty = Number.parseFloat(form.reinvestQuantity);
      if (!Number.isFinite(qty) || qty <= 0) {
        setError("勾選配息再投資時，請輸入大於 0 的再投資單位數");
        return;
      }
    }
    setError(null);
    onSubmit(form);
  };

  return (
    <form
      noValidate
      onSubmit={handleSubmit}
      className="glass-panel"
      style={{
        padding: "1.25rem",
        maxWidth: 400,
        width: "100%",
        display: "flex",
        flexDirection: "column",
        gap: 10,
        boxSizing: "border-box",
      }}
    >
      <h3
        style={{ margin: 0, color: "var(--ft-accent-pale)", fontSize: "1rem" }}
      >
        配息
      </h3>

      <p
        style={{
          margin: 0,
          fontSize: "0.85rem",
          color: "var(--ft-text-dim)",
        }}
      >
        {formatInstrumentLabel(activeView.instrument)}（持有{" "}
        {activeView.quantity}）
      </p>

      <label htmlFor={dateId} style={labelWrapStyle}>
        <span>日期</span>
        <DateField
          id={dateId}
          value={form.date}
          onChange={(date) => {
            setForm((prev) => ({ ...prev, date }));
            setError(null);
          }}
          required
        />
      </label>

      <Field label="入帳水箱">
        <AppSelect
          value={form.cashTankId}
          onChange={(cashTankId) => {
            setForm((prev) => ({ ...prev, cashTankId }));
            setError(null);
          }}
          required
          options={cashTankOpts}
          aria-label="入帳水箱"
        />
      </Field>

      {noCashTanks ? (
        <p
          style={{
            margin: 0,
            fontSize: "0.75rem",
            color: "var(--ft-warning-text)",
          }}
        >
          尚無可投資水箱，請先於帳戶建立可投資水箱。
        </p>
      ) : null}

      <label htmlFor={amountId} style={labelWrapStyle}>
        <span>配息金額（{activeView.instrument.currency}）</span>
        <input
          id={amountId}
          type="number"
          step="any"
          min="0"
          value={form.amount}
          onChange={(e) => {
            setForm((prev) => ({ ...prev, amount: e.target.value }));
            setError(null);
          }}
          required
          style={inputStyle}
        />
      </label>

      <Field label="收入科目">
        <PersonalCategorySelect
          mode="payment"
          value={form.categoryId}
          onChange={(categoryId) => {
            categoryTouchedRef.current = true;
            setForm((prev) => ({ ...prev, categoryId }));
            setError(null);
          }}
          extraTopOptions={
            defaultCategoryId ? undefined : AUTO_DIVIDEND_TOP_OPTIONS
          }
          required
          aria-label="收入科目"
        />
      </Field>

      <label htmlFor={descId} style={labelWrapStyle}>
        <span>備註（選填）</span>
        <input
          id={descId}
          type="text"
          value={form.description}
          onChange={(e) => {
            setForm((prev) => ({ ...prev, description: e.target.value }));
            setError(null);
          }}
          placeholder="例如：Q1 季配息"
          style={inputStyle}
        />
      </label>

      <label
        style={{
          display: "flex",
          alignItems: "center",
          gap: 8,
          fontSize: "0.8rem",
          color: "var(--ft-text-secondary)",
          cursor: "pointer",
        }}
      >
        <input
          type="checkbox"
          checked={form.reinvest}
          onChange={(e) => {
            const reinvest = e.target.checked;
            setForm((prev) => ({
              ...prev,
              reinvest,
              reinvestQuantity: reinvest ? prev.reinvestQuantity : "",
            }));
            setError(null);
          }}
        />
        <span>配息再投資（DRIP）</span>
      </label>

      {form.reinvest ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          <label htmlFor={reinvestQtyId} style={labelWrapStyle}>
            <span>再投資單位數</span>
            <input
              id={reinvestQtyId}
              type="number"
              step="any"
              min="0"
              value={form.reinvestQuantity}
              onChange={(e) => {
                setForm((prev) => ({
                  ...prev,
                  reinvestQuantity: e.target.value,
                }));
                setError(null);
              }}
              required
              style={inputStyle}
            />
          </label>
          <p
            style={{
              margin: 0,
              fontSize: "0.7rem",
              color: "var(--ft-text-muted)",
            }}
          >
            自動增加持股數與成本，水箱淨變動為 0
          </p>
        </div>
      ) : null}

      {error ? (
        <p
          role="alert"
          style={{
            margin: 0,
            fontSize: "0.75rem",
            color: "var(--ft-danger-text)",
          }}
        >
          {error}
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
        <button type="button" style={btnGhost} onClick={onCancel}>
          取消
        </button>
        <button type="submit" style={btnPrimary} disabled={noCashTanks}>
          確定
        </button>
      </div>
    </form>
  );
}
