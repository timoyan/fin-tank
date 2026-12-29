import { useId } from "react";
import { PersonalCategorySelect } from "@/entities/category";
import { formatInstrumentLabel, type Instrument } from "@/entities/portfolio";
import type { ScheduleKind } from "@/entities/schedule";
import { formatMoney } from "@/shared/lib/formatMoney";
import AppSelect from "@/shared/ui/AppSelect";
import { fieldLabel } from "./schedulePanelStyles";

type SelectGroup = {
  label: string;
  options: { value: string; label: string }[];
};

export function ScheduleCreateAmountStep({
  kind,
  categoryId,
  instrumentId,
  amount,
  sourceTankId,
  destTankId,
  sourceGroups,
  destGroups,
  instruments,
  onCategoryChange,
  onInstrumentChange,
  onAmountChange,
  onSourceChange,
  onDestChange,
}: {
  kind: ScheduleKind;
  categoryId: string;
  instrumentId: string;
  amount: string;
  sourceTankId: string;
  destTankId: string;
  sourceGroups: SelectGroup[];
  destGroups: SelectGroup[];
  instruments: Instrument[];
  onCategoryChange: (id: string) => void;
  onInstrumentChange: (id: string) => void;
  onAmountChange: (amount: string) => void;
  onSourceChange: (id: string) => void;
  onDestChange: (id: string) => void;
}) {
  const baseId = useId();
  return (
    <>
      {kind === "cash" && (
        <div style={fieldLabel}>
          <span>關聯科目</span>
          <PersonalCategorySelect
            mode="payment"
            value={categoryId}
            onChange={onCategoryChange}
            placeholder="-- 選擇科目 --"
            required
            aria-label="關聯科目"
          />
        </div>
      )}
      {kind === "invest_buy" && (
        <div style={fieldLabel}>
          <span id={`${baseId}-inst`}>投資標的</span>
          <AppSelect
            value={instrumentId}
            onChange={onInstrumentChange}
            placeholder="-- 選擇標的 --"
            required
            aria-labelledby={`${baseId}-inst`}
            options={instruments.map((inst) => ({
              value: inst.id,
              label: `${formatInstrumentLabel(inst, " · ")}（市價 ${formatMoney(inst.last_price, inst.currency, { decimals: true })}）`,
            }))}
          />
        </div>
      )}
      <label style={fieldLabel}>
        {kind === "invest_buy" ? "投入金額 (TWD)" : "金額 (TWD)"}
        <input
          type="number"
          className="ark-input"
          placeholder="例如: 20000"
          value={amount}
          onChange={(e) => onAmountChange(e.target.value)}
          required
        />
      </label>
      {kind === "transfer" ? (
        <div className="settings-form-row">
          <div style={fieldLabel}>
            <span id={`${baseId}-src`}>轉出帳戶</span>
            <AppSelect
              value={sourceTankId}
              onChange={onSourceChange}
              placeholder="-- 選擇 --"
              required
              aria-labelledby={`${baseId}-src`}
              groups={sourceGroups}
            />
          </div>
          <div style={fieldLabel}>
            <span id={`${baseId}-dest`}>轉入帳戶</span>
            <AppSelect
              value={destTankId}
              onChange={onDestChange}
              placeholder="-- 選擇 --"
              required
              aria-labelledby={`${baseId}-dest`}
              groups={destGroups}
            />
          </div>
        </div>
      ) : (
        <div style={fieldLabel}>
          <span id={`${baseId}-acct`}>出入金帳戶</span>
          <AppSelect
            value={sourceTankId}
            onChange={onSourceChange}
            placeholder="-- 選擇帳戶 --"
            required
            aria-labelledby={`${baseId}-acct`}
            groups={sourceGroups}
          />
        </div>
      )}
    </>
  );
}
