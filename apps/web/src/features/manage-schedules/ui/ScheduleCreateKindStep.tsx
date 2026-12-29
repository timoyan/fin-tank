import { useId } from "react";
import { useTranslation } from "react-i18next";
import type { ScheduleKind } from "@/entities/schedule";
import AppSelect from "@/shared/ui/AppSelect";
import { fieldLabel } from "./schedulePanelStyles";

export function ScheduleCreateKindStep({
  kind,
  name,
  onKindChange,
  onNameChange,
}: {
  kind: ScheduleKind;
  name: string;
  onKindChange: (kind: ScheduleKind) => void;
  onNameChange: (name: string) => void;
}) {
  const { t } = useTranslation("schedules");
  const kindLabelId = useId();
  return (
    <>
      <div style={fieldLabel}>
        <span id={kindLabelId}>{t("form.kindLabel")}</span>
        <AppSelect
          value={kind}
          onChange={(v) => onKindChange(v as ScheduleKind)}
          aria-labelledby={kindLabelId}
          options={[
            { value: "cash", label: t("kinds.cash") },
            { value: "transfer", label: t("kinds.transfer") },
            { value: "invest_buy", label: t("kinds.invest_buy_full") },
          ]}
        />
      </div>
      <label style={fieldLabel}>
        {t("form.nameLabel")}
        <input
          type="text"
          className="ark-input"
          placeholder={t("form.namePlaceholder")}
          value={name}
          onChange={(e) => onNameChange(e.target.value)}
          required
        />
      </label>
    </>
  );
}
