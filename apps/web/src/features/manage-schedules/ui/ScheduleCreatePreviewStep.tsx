import { useId } from "react";
import { useTranslation } from "react-i18next";
import { ScheduleDateField } from "./ScheduleDateField";
import { fieldLabel } from "./schedulePanelStyles";

export function ScheduleCreatePreviewStep({
  browserTz,
  browserTzLabel,
  previewNext,
  startDate,
  endDate,
  onStartDateChange,
  onEndDateChange,
}: {
  browserTz: string;
  browserTzLabel: string;
  previewNext: string;
  startDate: string;
  endDate: string;
  onStartDateChange: (v: string) => void;
  onEndDateChange: (v: string) => void;
}) {
  const { t } = useTranslation("schedules");
  const baseId = useId();
  return (
    <>
      <div
        style={{
          padding: "8px 10px",
          borderRadius: "6px",
          background: "var(--ft-accent-soft)",
          border: "1px solid var(--ft-focus-ring)",
          fontSize: "0.7rem",
          color: "var(--ft-text-muted)",
          lineHeight: 1.45,
        }}
      >
        {t("form.previewPrefix")}{" "}
        <strong style={{ color: "var(--ft-text-secondary)" }}>
          {browserTzLabel}
        </strong>
        . {t("form.previewNextLabel")}{" "}
        <strong style={{ color: "var(--ft-text-secondary)" }}>
          {previewNext || t("status.noNext")}
        </strong>
      </div>
      <div className="settings-date-row">
        <label htmlFor={`${baseId}-start`} style={fieldLabel}>
          {t("form.startDateLabel", { tz: browserTz })}
          <ScheduleDateField
            id={`${baseId}-start`}
            value={startDate}
            onChange={onStartDateChange}
            required
          />
        </label>
        <label htmlFor={`${baseId}-end`} style={fieldLabel}>
          {t("form.endDateLabel")}
          <ScheduleDateField
            id={`${baseId}-end`}
            value={endDate}
            onChange={onEndDateChange}
          />
        </label>
      </div>
    </>
  );
}
