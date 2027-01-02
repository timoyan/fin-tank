import { useState } from "react";
import { useTranslation } from "react-i18next";
import { formatNumber } from "@/shared/i18n";
import type { RetirementCashflowEvent } from "@/shared/model/finance/types";
import { ft } from "@/shared/ui/tokens";
import { CashflowEventForm } from "./CashflowEventForm";
import {
  retirementDeleteBtnStyle,
  retirementHintStyle,
  retirementPrimaryBtnStyle,
  retirementRowActionBtnStyle,
  tabularNumStyle,
} from "./retirementUiStyles";

export interface CashflowEventsSectionProps {
  events: readonly RetirementCashflowEvent[];
  currentAge: number;
  lifeExpectancyAge: number;
  onSaveEvent: (event: Omit<RetirementCashflowEvent, "updated_at">) => void;
  onDeleteEvent: (id: string) => void;
}

/**
 * Milestone & phased cashflow events list and creation/edit form, extracted
 * from ParamsAndEventsSection with a one-line hint distinguishing future
 * cashflow events from existing external assets.
 */
export function CashflowEventsSection({
  events,
  currentAge,
  lifeExpectancyAge,
  onSaveEvent,
  onDeleteEvent,
}: CashflowEventsSectionProps) {
  const { t } = useTranslation("retirement");
  const [eventFormState, setEventFormState] = useState<{
    open: boolean;
    editing: RetirementCashflowEvent | null;
  }>({ open: false, editing: null });

  const freqLabel = (freq: string) =>
    freq === "one_time"
      ? t("params.freqOneTime")
      : freq === "monthly"
        ? t("params.freqMonthly")
        : t("params.freqYearly");

  return (
    <div style={{ display: "grid", gap: "14px" }}>
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "12px",
        }}
      >
        <div style={{ display: "grid", gap: "4px" }}>
          <p style={retirementHintStyle}>{t("params.eventsHint")}</p>
          <p style={retirementHintStyle}>{t("glossary.externalVsEvent")}</p>
        </div>
        {!eventFormState.open && (
          <button
            type="button"
            className="ft-btn"
            style={retirementPrimaryBtnStyle}
            onClick={() => setEventFormState({ open: true, editing: null })}
          >
            {t("params.addEvent")}
          </button>
        )}
      </div>

      {eventFormState.open && (
        <CashflowEventForm
          initial={eventFormState.editing}
          defaultStartAge={currentAge}
          onSubmit={(evt) => {
            onSaveEvent(evt);
            setEventFormState({ open: false, editing: null });
          }}
          onCancel={() => setEventFormState({ open: false, editing: null })}
        />
      )}

      {events.length === 0 ? (
        <div style={retirementHintStyle}>{t("params.noEvents")}</div>
      ) : (
        <div style={{ display: "grid", gap: "10px" }}>
          {events.map((ev) => (
            <div
              key={ev.id}
              className="glass-panel-light"
              style={{
                padding: "12px 16px",
                borderRadius: ft.radiusMd,
                display: "flex",
                flexWrap: "wrap",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "10px",
              }}
            >
              <div>
                <div
                  style={{
                    fontWeight: 600,
                    fontSize: "0.9rem",
                    color: ft.text,
                  }}
                >
                  {ev.name}
                </div>
                <div
                  style={{
                    fontSize: "0.8125rem",
                    color: ft.textMuted,
                    marginTop: "2px",
                  }}
                >
                  {ev.frequency === "one_time"
                    ? t("params.oneTimeAge", { age: ev.start_age })
                    : t("params.rangeAge", {
                        start: ev.start_age,
                        end: ev.end_age ?? lifeExpectancyAge,
                        freq: freqLabel(ev.frequency),
                      })}{" "}
                  ·{" "}
                  {ev.adjust_for_inflation
                    ? t("params.inflationAdjusted")
                    : t("params.fixedNominal")}
                </div>
              </div>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "8px",
                }}
              >
                <strong
                  style={{
                    ...tabularNumStyle,
                    fontSize: "0.95rem",
                    color:
                      ev.direction === "inflow" ? ft.success : ft.dangerText,
                    marginRight: "4px",
                  }}
                >
                  {ev.direction === "inflow" ? "+" : "-"}NT${" "}
                  {formatNumber(Math.round(ev.amount_twd))}
                </strong>
                <button
                  type="button"
                  className="ft-btn ft-btn--ghost"
                  style={retirementRowActionBtnStyle}
                  onClick={() => setEventFormState({ open: true, editing: ev })}
                >
                  {t("assetPool.edit")}
                </button>
                <button
                  type="button"
                  className="ft-btn ft-btn--ghost"
                  style={retirementDeleteBtnStyle}
                  onClick={() => onDeleteEvent(ev.id)}
                >
                  {t("assetPool.delete")}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
