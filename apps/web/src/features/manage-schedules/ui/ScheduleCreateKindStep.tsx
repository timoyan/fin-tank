import { useId } from "react";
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
  const kindLabelId = useId();
  return (
    <>
      <div style={fieldLabel}>
        <span id={kindLabelId}>類型</span>
        <AppSelect
          value={kind}
          onChange={(v) => onKindChange(v as ScheduleKind)}
          aria-labelledby={kindLabelId}
          options={[
            { value: "cash", label: "收支" },
            { value: "transfer", label: "轉帳" },
            { value: "invest_buy", label: "投資買入" },
          ]}
        />
      </div>
      <label style={fieldLabel}>
        排程名稱
        <input
          type="text"
          className="ark-input"
          placeholder="例如：房貸、薪水轉帳、0050 定期定額"
          value={name}
          onChange={(e) => onNameChange(e.target.value)}
          required
        />
      </label>
    </>
  );
}
