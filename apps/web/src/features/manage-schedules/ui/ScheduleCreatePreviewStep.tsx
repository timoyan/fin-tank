import { useId } from "react";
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
        日期依時區{" "}
        <strong style={{ color: "var(--ft-text-secondary)" }}>
          {browserTzLabel}
        </strong>{" "}
        解讀。下期預覽：{" "}
        <strong style={{ color: "var(--ft-text-secondary)" }}>
          {previewNext || "無後續期次"}
        </strong>
      </div>
      <div className="settings-date-row">
        <label htmlFor={`${baseId}-start`} style={fieldLabel}>
          開始日（{browserTz}）
          <ScheduleDateField
            id={`${baseId}-start`}
            value={startDate}
            onChange={onStartDateChange}
            required
          />
        </label>
        <label htmlFor={`${baseId}-end`} style={fieldLabel}>
          結束日（選填）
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
