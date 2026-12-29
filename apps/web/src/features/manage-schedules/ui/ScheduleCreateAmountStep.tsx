import { useId } from "react";
import { useTranslation } from "react-i18next";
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
  const { t } = useTranslation("schedules");
  const baseId = useId();
  return (
    <>
      {kind === "cash" && (
        <div style={fieldLabel}>
          <span>{t("form.categoryLabel")}</span>
          <PersonalCategorySelect
            mode="payment"
            value={categoryId}
            onChange={onCategoryChange}
            placeholder={t("form.categoryPlaceholder")}
            required
            aria-label={t("form.categoryLabel")}
          />
        </div>
      )}
      {kind === "invest_buy" && (
        <div style={fieldLabel}>
          <span id={`${baseId}-inst`}>{t("form.instrumentLabel")}</span>
          <AppSelect
            value={instrumentId}
            onChange={onInstrumentChange}
            placeholder={t("form.instrumentPlaceholder")}
            required
            aria-labelledby={`${baseId}-inst`}
            options={instruments.map((inst) => ({
              value: inst.id,
              label: `${formatInstrumentLabel(inst, " · ")}（${t("form.instrumentPrice", { price: formatMoney(inst.last_price, inst.currency, { decimals: true }) })}）`,
            }))}
          />
        </div>
      )}
      <label style={fieldLabel}>
        {kind === "invest_buy"
          ? t("form.investAmountLabel")
          : t("form.amountLabel")}
        <input
          type="number"
          className="ark-input"
          placeholder={t("form.amountPlaceholder")}
          value={amount}
          onChange={(e) => onAmountChange(e.target.value)}
          required
        />
      </label>
      {kind === "transfer" ? (
        <div className="settings-form-row">
          <div style={fieldLabel}>
            <span id={`${baseId}-src`}>{t("form.sourceAccount")}</span>
            <AppSelect
              value={sourceTankId}
              onChange={onSourceChange}
              placeholder={t("form.selectShort")}
              required
              aria-labelledby={`${baseId}-src`}
              groups={sourceGroups}
            />
          </div>
          <div style={fieldLabel}>
            <span id={`${baseId}-dest`}>{t("form.destAccount")}</span>
            <AppSelect
              value={destTankId}
              onChange={onDestChange}
              placeholder={t("form.selectShort")}
              required
              aria-labelledby={`${baseId}-dest`}
              groups={destGroups}
            />
          </div>
        </div>
      ) : (
        <div style={fieldLabel}>
          <span id={`${baseId}-acct`}>{t("form.accountLabel")}</span>
          <AppSelect
            value={sourceTankId}
            onChange={onSourceChange}
            placeholder={t("form.selectAccount")}
            required
            aria-labelledby={`${baseId}-acct`}
            groups={sourceGroups}
          />
        </div>
      )}
    </>
  );
}
