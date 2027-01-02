import { ft } from "@/shared/ui/tokens";
import {
  retirementCheckboxStyle,
  retirementSectionStyle,
  tabularNumStyle,
} from "./retirementUiStyles";

export interface PensionPillarCardProps {
  ariaLabel: string;
  title: string;
  checked: boolean;
  onToggle: (checked: boolean) => void;
  summaryText: string;
  helperHint?: string;
  banners?: React.ReactNode;
  children?: React.ReactNode;
}

/**
 * Shared card shell for Taiwan's 3 retirement pension pillars
 * (Labor Insurance, Labor Pension, National Pension).
 */
export function PensionPillarCard({
  ariaLabel,
  title,
  checked,
  onToggle,
  summaryText,
  helperHint,
  banners,
  children,
}: PensionPillarCardProps) {
  return (
    <section
      className="glass-panel-light"
      aria-label={ariaLabel}
      style={retirementSectionStyle}
    >
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "12px",
        }}
      >
        <label
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "8px",
            fontSize: "0.95rem",
            fontWeight: 700,
            color: ft.text,
            cursor: "pointer",
          }}
        >
          <input
            type="checkbox"
            style={retirementCheckboxStyle}
            checked={checked}
            onChange={(e) => onToggle(e.target.checked)}
          />
          <span>{title}</span>
        </label>
        <strong
          style={{
            ...tabularNumStyle,
            fontSize: "0.95rem",
            color: ft.accentText,
          }}
        >
          {summaryText}
        </strong>
      </div>

      {helperHint && (
        <p
          style={{
            margin: 0,
            fontSize: "0.8125rem",
            color: ft.textMuted,
            lineHeight: 1.5,
          }}
        >
          {helperHint}
        </p>
      )}

      {checked && banners}
      {checked && children && (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(185px, 1fr))",
            gap: ft.space3,
            alignItems: "end",
          }}
        >
          {children}
        </div>
      )}
    </section>
  );
}
