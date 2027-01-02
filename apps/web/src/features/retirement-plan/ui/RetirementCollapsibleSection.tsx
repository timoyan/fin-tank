import { useId, useState } from "react";
import { ft } from "@/shared/ui/tokens";
import {
  retirementCardTitleStyle,
  retirementSectionStyle,
  tabularNumStyle,
} from "./retirementUiStyles";

export interface RetirementCollapsibleSectionProps {
  id?: string;
  title: string;
  summary: string;
  badge?: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
}

/**
 * Controlled accessible collapsible section for progressive disclosure of
 * advanced retirement settings. Uses <button aria-expanded> so keyboard,
 * screen-reader, RTL, and Playwright interactions stay reliable on all devices.
 */
export function RetirementCollapsibleSection({
  id,
  title,
  summary,
  badge,
  defaultOpen = false,
  children,
}: RetirementCollapsibleSectionProps) {
  const [open, setOpen] = useState(defaultOpen);
  const autoId = useId();
  const panelId = id ? `${id}-panel` : `${autoId}-panel`;

  return (
    <section className="glass-panel" style={{ borderRadius: ft.radiusLg }}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((prev) => !prev)}
        style={{
          width: "100%",
          minHeight: 56,
          padding: "14px 20px",
          background: "transparent",
          border: "none",
          cursor: "pointer",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "12px",
          textAlign: "left",
          color: ft.text,
          borderRadius: ft.radiusLg,
        }}
      >
        <div
          style={{
            minWidth: 0,
            display: "flex",
            flexDirection: "column",
            gap: "4px",
          }}
        >
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              alignItems: "center",
              gap: "8px",
            }}
          >
            <span style={retirementCardTitleStyle}>{title}</span>
            {badge && (
              <span
                style={{
                  fontSize: "0.75rem",
                  fontWeight: 600,
                  padding: "2px 8px",
                  borderRadius: 999,
                  background: ft.accentSoft,
                  border: `1px solid ${ft.accentBorder}`,
                  color: ft.accentText,
                  lineHeight: 1.4,
                }}
              >
                {badge}
              </span>
            )}
          </div>
          <span
            style={{
              ...tabularNumStyle,
              fontSize: "0.8125rem",
              color: ft.textMuted,
              lineHeight: 1.4,
            }}
          >
            {summary}
          </span>
        </div>

        <span
          aria-hidden="true"
          style={{
            flexShrink: 0,
            fontSize: "0.9rem",
            color: ft.textSecondary,
            transform: open ? "rotate(180deg)" : "rotate(0deg)",
            transition: "transform 0.16s ease",
          }}
        >
          ▾
        </span>
      </button>

      {open && (
        <div
          id={panelId}
          style={{
            ...retirementSectionStyle,
            paddingTop: 0,
            borderTop: `1px solid ${ft.borderSubtle}`,
            marginTop: 0,
          }}
        >
          <div style={{ paddingTop: "14px", display: "grid", gap: "18px" }}>
            {children}
          </div>
        </div>
      )}
    </section>
  );
}
