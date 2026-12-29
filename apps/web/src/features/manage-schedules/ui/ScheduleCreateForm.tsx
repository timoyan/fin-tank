import type React from "react";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useShallow } from "zustand/shallow";
import {
  buildFundingSelectGroups,
  listInvestmentFunding,
  listPayableFunding,
  listTransferEligible,
} from "@/entities/bank";
import {
  formatTimeZoneLabel,
  getBrowserTimeZone,
  nextOccurrence,
  type ScheduleFrequency,
  type ScheduleKind,
  type ScheduleRule,
  todayLocalYmd,
} from "@/entities/schedule";
import { usePersonalReadsEnabled } from "@/shared/lib/personalReadsGate";
import {
  useMergedBanks,
  useMergedCategoryCatalog,
  useMergedFundingLocations,
} from "@/shared/lib/usePersonalCatalogQuery";
import { useMergedInstruments } from "@/shared/lib/usePersonalDomainQuery";
import { useFinanceStore } from "@/shared/model/finance/store";
import { ScheduleCreateAmountStep } from "./ScheduleCreateAmountStep";
import { ScheduleCreateFrequencyStep } from "./ScheduleCreateFrequencyStep";
import { ScheduleCreateKindStep } from "./ScheduleCreateKindStep";
import { ScheduleCreatePreviewStep } from "./ScheduleCreatePreviewStep";
import {
  type ScheduleCreateValidationInput,
  validateScheduleCreateStep,
} from "./scheduleCreateValidation";
import {
  btnCancel,
  btnSuccess,
  formCardStyle,
  sectionTitle,
} from "./schedulePanelStyles";

const SECTION_BY_STEP: Record<number, string> = {
  1: "kind",
  2: "amount",
  3: "frequency",
  4: "preview",
};

export type ScheduleCreateFormProps = {
  initialRule?: ScheduleRule | null;
  rebuildFromId?: string | null;
  onSave: (
    rule: Omit<ScheduleRule, "updated_at">,
    rebuildLegacyId?: string | null,
  ) => void;
  onCancel: () => void;
};

function scrollToSection(step: number) {
  const sectionId = SECTION_BY_STEP[step];
  if (!sectionId || typeof document === "undefined") return;
  document
    .querySelector(`[data-section="${sectionId}"]`)
    ?.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

type ScheduleFormFields = {
  kind: ScheduleKind;
  name: string;
  amount: string;
  categoryId: string;
  sourceTankId: string;
  destTankId: string;
  instrumentId: string;
  frequency: ScheduleFrequency;
  interval: string;
  intervalYears: string;
  intervalMonths: string;
  intervalWeeks: string;
  intervalDays: string;
  dayOfMonth: string;
  weekday: string;
  monthOfYear: string;
  startDate: string;
  endDate: string;
};

function createInitialScheduleFormFields(
  initialRule?: ScheduleRule | null,
): ScheduleFormFields {
  return {
    kind: initialRule?.kind || "cash",
    name: initialRule?.name || "",
    amount: initialRule ? String(Math.abs(initialRule.amount) || "") : "",
    categoryId: initialRule?.category_id || "",
    sourceTankId: initialRule?.source_funding_id || "",
    destTankId: initialRule?.dest_funding_id || "",
    instrumentId: initialRule?.instrument_id || "",
    frequency: initialRule?.frequency || "monthly",
    interval: String(initialRule?.interval || 1),
    intervalYears: String(initialRule?.intervalYears || 0),
    intervalMonths: String(initialRule?.intervalMonths || 0),
    intervalWeeks: String(initialRule?.intervalWeeks || 0),
    intervalDays: String(initialRule?.intervalDays || 0),
    dayOfMonth: String(initialRule?.dayOfMonth ?? 5),
    weekday: String(initialRule?.weekday ?? 1),
    monthOfYear: String(initialRule?.monthOfYear ?? 1),
    startDate: initialRule?.startDate || todayLocalYmd(),
    endDate: initialRule?.endDate || "",
  };
}

export function ScheduleCreateForm({
  initialRule,
  rebuildFromId,
  onSave,
  onCancel,
}: ScheduleCreateFormProps) {
  const { t } = useTranslation("schedules");
  const storeCategories = useFinanceStore(useShallow((s) => s.categories));
  const storeGroups = useFinanceStore(useShallow((s) => s.groups));
  const catalogEnabled = usePersonalReadsEnabled();
  const {
    value: { categories },
  } = useMergedCategoryCatalog(storeGroups, storeCategories, catalogEnabled);
  const storeBanks = useFinanceStore(useShallow((s) => s.banks || []));
  const storeFundingLocations = useFinanceStore(
    useShallow((s) => s.fundingLocations || []),
  );
  const { value: banks } = useMergedBanks(storeBanks, catalogEnabled);
  const { value: fundingLocations } = useMergedFundingLocations(
    storeFundingLocations,
    catalogEnabled,
  );
  const storeInstruments = useFinanceStore(useShallow((s) => s.instruments));
  const { value: instruments } = useMergedInstruments(
    storeInstruments,
    catalogEnabled,
  );

  const [formError, setFormError] = useState<string | null>(null);
  const [form, setForm] = useState<ScheduleFormFields>(() =>
    createInitialScheduleFormFields(initialRule),
  );
  const patchForm = <K extends keyof ScheduleFormFields>(
    key: K,
    value: ScheduleFormFields[K],
  ) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };
  const {
    kind,
    name,
    amount,
    categoryId,
    sourceTankId,
    destTankId,
    instrumentId,
    frequency,
    interval,
    intervalYears,
    intervalMonths,
    intervalWeeks,
    intervalDays,
    dayOfMonth,
    weekday,
    monthOfYear,
    startDate,
    endDate,
  } = form;

  const browserTz = getBrowserTimeZone();
  const browserTzLabel = formatTimeZoneLabel(browserTz);

  const locs = useMemo(
    () => fundingLocations.filter((l) => l.is_deleted !== 1),
    [fundingLocations],
  );
  const payableLocs = useMemo(() => listPayableFunding(locs), [locs]);
  const investLocs = useMemo(() => listInvestmentFunding(locs), [locs]);
  const activeInstruments = instruments.filter((i) => i.is_deleted === 0);

  const sourceGroups = useMemo(() => {
    if (kind === "invest_buy") {
      return buildFundingSelectGroups(investLocs, banks);
    }
    if (kind === "transfer") {
      return buildFundingSelectGroups(
        payableLocs.filter((l) => l.kind !== "credit_card"),
        banks,
      );
    }
    return buildFundingSelectGroups(payableLocs, banks);
  }, [kind, payableLocs, investLocs, banks]);

  const destGroups = useMemo(
    () =>
      buildFundingSelectGroups(listTransferEligible(locs, sourceTankId), banks),
    [locs, sourceTankId, banks],
  );

  const previewNext = useMemo(() => {
    if (!startDate) return null;
    return nextOccurrence(
      {
        id: "preview",
        name: name || t("form.previewNameFallback"),
        kind,
        amount: Number.parseFloat(amount) || 0,
        currency: "TWD",
        frequency,
        interval: Number.parseInt(interval, 10) || 1,
        intervalYears: Number.parseInt(intervalYears, 10) || 0,
        intervalMonths: Number.parseInt(intervalMonths, 10) || 0,
        intervalWeeks: Number.parseInt(intervalWeeks, 10) || 0,
        intervalDays: Number.parseInt(intervalDays, 10) || 0,
        dayOfMonth: Number.parseInt(dayOfMonth, 10) || null,
        weekday: Number.parseInt(weekday, 10),
        monthOfYear: Number.parseInt(monthOfYear, 10) || null,
        startDate,
        endDate: endDate || null,
        timezone: browserTz,
        source_funding_id: sourceTankId || "x",
        dest_funding_id: destTankId || null,
        category_id: categoryId || null,
        instrument_id: instrumentId || null,
        rule_model: "v2",
        is_paused: 0,
        legacy_status: null,
        updated_at: 1,
        is_deleted: 0,
      },
      todayLocalYmd(),
    );
  }, [
    name,
    kind,
    amount,
    frequency,
    interval,
    intervalYears,
    intervalMonths,
    intervalWeeks,
    intervalDays,
    dayOfMonth,
    weekday,
    monthOfYear,
    startDate,
    endDate,
    browserTz,
    sourceTankId,
    destTankId,
    categoryId,
    instrumentId,
    t,
  ]);

  const validationInput = (): ScheduleCreateValidationInput => ({
    name,
    amount,
    sourceTankId,
    destTankId,
    kind,
    categoryId,
    instrumentId,
    investSourceOk: !!investLocs.find((t) => t.id === sourceTankId),
    frequency,
    interval,
    intervalYears,
    intervalMonths,
    intervalWeeks,
    intervalDays,
    dayOfMonth,
    weekday,
    monthOfYear,
    startDate,
  });

  const validateStep = (step: number): string | null =>
    validateScheduleCreateStep(step, validationInput());

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    for (let s = 1; s <= 4; s++) {
      const err = validateStep(s);
      if (err) {
        setFormError(err);
        scrollToSection(s);
        return;
      }
    }

    const numAmount = Number.parseFloat(amount);
    const numInterval = Number.parseInt(interval, 10);
    const numYears = Number.parseInt(intervalYears, 10);
    const numMonths = Number.parseInt(intervalMonths, 10);
    const numWeeks = Number.parseInt(intervalWeeks, 10);
    const numCustomDays = Number.parseInt(intervalDays, 10);
    const numDay = Number.parseInt(dayOfMonth, 10);
    const numWeekday = Number.parseInt(weekday, 10);
    const numMonth = Number.parseInt(monthOfYear, 10);

    let signedAmount = Math.abs(numAmount);
    if (kind === "cash") {
      const targetCategory = categories.find((c) => c.id === categoryId);
      const isInflow = targetCategory?.type === "income";
      signedAmount = isInflow ? Math.abs(numAmount) : -Math.abs(numAmount);
    }

    const id =
      initialRule?.id ||
      `sched-${Date.now()}${rebuildFromId ? `-from-${rebuildFromId.slice(-6)}` : ""}`;

    const keepPaused = initialRule ? (initialRule.is_paused ?? 0) : 0;

    const payload: Omit<ScheduleRule, "updated_at"> = {
      id,
      name: name.trim(),
      kind,
      amount: signedAmount,
      currency: "TWD",
      frequency,
      interval: frequency === "custom" ? 1 : numInterval,
      intervalYears: frequency === "custom" ? numYears : 0,
      intervalMonths: frequency === "custom" ? numMonths : 0,
      intervalWeeks: frequency === "custom" ? numWeeks : 0,
      intervalDays: frequency === "custom" ? numCustomDays : 0,
      dayOfMonth:
        frequency === "monthly" || frequency === "yearly" ? numDay : null,
      weekday: frequency === "weekly" ? numWeekday : null,
      monthOfYear: frequency === "yearly" ? numMonth : null,
      startDate,
      endDate: endDate || null,
      timezone: browserTz,
      source_funding_id: sourceTankId,
      dest_funding_id: kind === "transfer" ? destTankId : null,
      category_id:
        kind === "cash"
          ? categoryId
          : kind === "transfer"
            ? "system-transfer"
            : "system-buy",
      instrument_id: kind === "invest_buy" ? instrumentId : null,
      rule_model: "v2",
      is_paused: keepPaused,
      legacy_status: null,
      is_deleted: 0,
    };

    onSave(payload, rebuildFromId);
  };

  return (
    <form
      noValidate
      onSubmit={handleSave}
      className="glass-panel-light"
      style={formCardStyle}
      data-testid="schedule-edit-form"
    >
      {formError && (
        <p
          role="alert"
          style={{
            margin: 0,
            fontSize: "0.75rem",
            color: "var(--ft-danger-text)",
          }}
        >
          {formError}
        </p>
      )}

      <section
        data-section="kind"
        data-testid="schedule-section-kind"
        style={{ display: "flex", flexDirection: "column", gap: 8 }}
      >
        <h3 style={sectionTitle}>{t("form.sections.kind")}</h3>
        <ScheduleCreateKindStep
          kind={kind}
          name={name}
          onKindChange={(v) => {
            patchForm("kind", v);
            setFormError(null);
          }}
          onNameChange={(v) => patchForm("name", v)}
        />
      </section>

      <section
        data-section="amount"
        data-testid="schedule-section-amount"
        style={{ display: "flex", flexDirection: "column", gap: 8 }}
      >
        <h3 style={sectionTitle}>{t("form.sections.amount")}</h3>
        <ScheduleCreateAmountStep
          kind={kind}
          categoryId={categoryId}
          instrumentId={instrumentId}
          amount={amount}
          sourceTankId={sourceTankId}
          destTankId={destTankId}
          sourceGroups={sourceGroups}
          destGroups={destGroups}
          instruments={activeInstruments}
          onCategoryChange={(v) => patchForm("categoryId", v)}
          onInstrumentChange={(v) => patchForm("instrumentId", v)}
          onAmountChange={(v) => patchForm("amount", v)}
          onSourceChange={(v) => patchForm("sourceTankId", v)}
          onDestChange={(v) => patchForm("destTankId", v)}
        />
      </section>

      <section
        data-section="frequency"
        data-testid="schedule-section-frequency"
        style={{ display: "flex", flexDirection: "column", gap: 8 }}
      >
        <h3 style={sectionTitle}>{t("form.sections.frequency")}</h3>
        <ScheduleCreateFrequencyStep
          frequency={frequency}
          interval={interval}
          intervalYears={intervalYears}
          intervalMonths={intervalMonths}
          intervalWeeks={intervalWeeks}
          intervalDays={intervalDays}
          dayOfMonth={dayOfMonth}
          weekday={weekday}
          monthOfYear={monthOfYear}
          onFrequencyChange={(v) => patchForm("frequency", v)}
          onIntervalChange={(v) => patchForm("interval", v)}
          onIntervalYearsChange={(v) => patchForm("intervalYears", v)}
          onIntervalMonthsChange={(v) => patchForm("intervalMonths", v)}
          onIntervalWeeksChange={(v) => patchForm("intervalWeeks", v)}
          onIntervalDaysChange={(v) => patchForm("intervalDays", v)}
          onDayOfMonthChange={(v) => patchForm("dayOfMonth", v)}
          onWeekdayChange={(v) => patchForm("weekday", v)}
          onMonthOfYearChange={(v) => patchForm("monthOfYear", v)}
        />
      </section>

      <section
        data-section="preview"
        data-testid="schedule-section-preview"
        style={{ display: "flex", flexDirection: "column", gap: 8 }}
      >
        <h3 style={sectionTitle}>{t("form.sections.preview")}</h3>
        <ScheduleCreatePreviewStep
          browserTz={browserTz}
          browserTzLabel={browserTzLabel}
          previewNext={previewNext || ""}
          startDate={startDate}
          endDate={endDate}
          onStartDateChange={(v) => patchForm("startDate", v)}
          onEndDateChange={(v) => patchForm("endDate", v)}
        />
      </section>

      <div className="settings-form-actions" style={{ marginTop: 4 }}>
        <button type="submit" style={{ ...btnSuccess, flex: 1 }}>
          {t("actions.save")}
        </button>
        <button
          type="button"
          style={{ ...btnCancel, flex: 1 }}
          onClick={() => onCancel()}
        >
          {t("actions.cancel")}
        </button>
      </div>
    </form>
  );
}
