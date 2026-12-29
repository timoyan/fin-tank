import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  type CsvExportDataset,
  type CsvExportParams,
  type CsvExportPeriod,
  type CsvExportResult,
  downloadPersonalCsv,
} from "@/features/export-csv/lib/exportCsvClient";
import {
  fetchIdentities,
  type IdentitiesResponse,
} from "@/shared/auth/oidcApi";
import { StepUpModal } from "@/shared/auth/StepUpModal";
import { isStepUpRequiredError } from "@/shared/auth/sessionOpsApi";
import { useApp } from "@/shared/model/appContext";
import AppSelect, { type AppSelectOption } from "@/shared/ui/AppSelect";

export type CsvExportSectionProps = {
  initialDataset?: CsvExportDataset;
  initialPeriod?: CsvExportPeriod;
  initialYear?: number;
  initialMonth?: number;
  compact?: boolean;
  userId?: string | null;
  online?: boolean;
  downloadFn?: (params: CsvExportParams) => Promise<CsvExportResult>;
};

export function CsvExportSection({
  initialDataset = "transactions",
  initialPeriod = "year",
  initialYear,
  initialMonth,
  compact = false,
  userId: userIdProp,
  online: onlineProp,
  downloadFn = downloadPersonalCsv,
}: CsvExportSectionProps) {
  const { t } = useTranslation("tools");
  const { user, isOnline } = useApp();
  const userId = userIdProp ?? user?.id ?? null;
  const online = onlineProp ?? isOnline;

  const datasetOptions = useMemo<AppSelectOption[]>(
    () => [
      { value: "transactions", label: t("csvExport.datasets.transactions") },
      { value: "investments", label: t("csvExport.datasets.investments") },
      { value: "dividends", label: t("csvExport.datasets.dividends") },
    ],
    [t],
  );

  const periodOptions = useMemo<AppSelectOption[]>(
    () => [
      { value: "year", label: t("csvExport.periods.year") },
      { value: "month", label: t("csvExport.periods.month") },
    ],
    [t],
  );

  const monthOptions = useMemo<AppSelectOption[]>(
    () =>
      Array.from({ length: 12 }, (_, i) => ({
        value: String(i + 1),
        label: t("csvExport.fields.monthOption", { month: i + 1 }),
      })),
    [t],
  );

  const now = new Date();
  const currentYear = now.getFullYear();
  const defaultYear = initialYear ?? currentYear;
  const defaultMonth = initialMonth ?? now.getMonth() + 1;

  const [dataset, setDataset] = useState<CsvExportDataset>(initialDataset);
  const [period, setPeriod] = useState<CsvExportPeriod>(initialPeriod);
  const [year, setYear] = useState<number>(defaultYear);
  const [month, setMonth] = useState<number>(defaultMonth);
  const [downloading, setDownloading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [stepUpState, setStepUpState] = useState<{
    open: boolean;
    data: IdentitiesResponse | null;
    pendingParams: CsvExportParams | null;
  }>({ open: false, data: null, pendingParams: null });

  const yearOptions = useMemo<AppSelectOption[]>(() => {
    const maxYear = Math.max(currentYear + 1, year);
    const minYear = Math.min(2020, year);
    const opts: AppSelectOption[] = [];
    for (let y = maxYear; y >= minYear; y--) {
      opts.push({
        value: String(y),
        label: t("csvExport.fields.yearOption", { year: y }),
      });
    }
    return opts;
  }, [currentYear, year, t]);

  const disabled = !userId || !online || downloading;

  const runExport = async (params: CsvExportParams) => {
    setDownloading(true);
    try {
      const res = await downloadFn(params);
      if (res.rowCount === 0) {
        setMessage(t("csvExport.status.emptyFile", { filename: res.filename }));
      } else {
        setMessage(
          t("csvExport.status.downloaded", {
            filename: res.filename,
            count: res.rowCount,
          }),
        );
      }
    } catch (e) {
      if (await isStepUpRequiredError(e)) {
        try {
          const identities = await fetchIdentities();
          setStepUpState({
            open: true,
            data: identities,
            pendingParams: params,
          });
          setError(null);
        } catch {
          setError(t("csvExport.errors.stepUpRequired"));
        }
        return;
      }
      setError(
        e instanceof Error ? e.message : t("csvExport.errors.genericFailed"),
      );
    } finally {
      setDownloading(false);
    }
  };

  const handleExport = async () => {
    setMessage(null);
    setError(null);
    if (!userId) {
      setError(t("csvExport.errors.loginRequired"));
      return;
    }
    if (!online) {
      setError(t("csvExport.errors.onlineRequired"));
      return;
    }

    const params: CsvExportParams =
      period === "month"
        ? { dataset, period: "month", year, month }
        : { dataset, period: "year", year };

    await runExport(params);
  };

  const controls = (
    <>
      {!compact ? (
        <h3
          style={{
            margin: "0 0 0.5rem",
            fontSize: "0.95rem",
            color: "var(--ft-text)",
          }}
        >
          {t("csvExport.title")}
        </h3>
      ) : null}
      <p
        style={{
          margin: "0 0 0.75rem",
          fontSize: "0.8rem",
          color: "var(--ft-text-muted)",
          lineHeight: 1.45,
        }}
      >
        {t("csvExport.description")}
      </p>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))",
          gap: "0.75rem",
          marginBottom: "0.875rem",
          minWidth: 0,
        }}
      >
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "0.25rem",
            minWidth: 0,
          }}
        >
          <span style={{ fontSize: "0.75rem", color: "var(--ft-text-muted)" }}>
            {t("csvExport.fields.dataset")}
          </span>
          <AppSelect
            aria-label={t("csvExport.fields.dataset")}
            value={dataset}
            options={datasetOptions}
            onChange={(val) => {
              setDataset(val as CsvExportDataset);
              setMessage(null);
              setError(null);
            }}
            disabled={downloading}
          />
        </div>

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "0.25rem",
            minWidth: 0,
          }}
        >
          <span style={{ fontSize: "0.75rem", color: "var(--ft-text-muted)" }}>
            {t("csvExport.fields.period")}
          </span>
          <AppSelect
            aria-label={t("csvExport.fields.period")}
            value={period}
            options={periodOptions}
            onChange={(val) => {
              setPeriod(val as CsvExportPeriod);
              setMessage(null);
              setError(null);
            }}
            disabled={downloading}
          />
        </div>

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "0.25rem",
            minWidth: 0,
          }}
        >
          <span style={{ fontSize: "0.75rem", color: "var(--ft-text-muted)" }}>
            {t("csvExport.fields.year")}
          </span>
          <AppSelect
            aria-label={t("csvExport.fields.year")}
            value={String(year)}
            options={yearOptions}
            onChange={(val) => {
              const parsed = Number.parseInt(val, 10);
              if (Number.isInteger(parsed)) setYear(parsed);
              setMessage(null);
              setError(null);
            }}
            disabled={downloading}
          />
        </div>

        {period === "month" ? (
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "0.25rem",
              minWidth: 0,
            }}
          >
            <span
              style={{ fontSize: "0.75rem", color: "var(--ft-text-muted)" }}
            >
              {t("csvExport.fields.month")}
            </span>
            <AppSelect
              aria-label={t("csvExport.fields.month")}
              value={String(month)}
              options={monthOptions}
              onChange={(val) => {
                const parsed = Number.parseInt(val, 10);
                if (Number.isInteger(parsed)) setMonth(parsed);
                setMessage(null);
                setError(null);
              }}
              disabled={downloading}
            />
          </div>
        ) : null}
      </div>

      <button
        type="button"
        className="ft-btn ft-btn--panel-primary"
        disabled={disabled}
        aria-busy={downloading}
        onClick={() => void handleExport()}
        style={{
          minHeight: "var(--ft-control-h, 40px)",
          width: compact ? "100%" : undefined,
        }}
      >
        {downloading
          ? t("csvExport.actions.exporting")
          : t("csvExport.actions.export")}
      </button>

      {!userId ? (
        <p
          style={{
            margin: "0.5rem 0 0",
            fontSize: "0.8rem",
            color: "var(--ft-text-muted)",
          }}
        >
          {t("csvExport.errors.loginRequired")}
        </p>
      ) : !online ? (
        <p
          style={{
            margin: "0.5rem 0 0",
            fontSize: "0.8rem",
            color: "var(--ft-text-muted)",
          }}
        >
          {t("csvExport.errors.onlineRequired")}
        </p>
      ) : null}

      {message ? (
        <p
          role="status"
          style={{
            margin: "0.5rem 0 0",
            fontSize: "0.8rem",
            color: "var(--ft-success)",
          }}
        >
          {message}
        </p>
      ) : null}

      {error ? (
        <p
          role="alert"
          style={{
            margin: "0.5rem 0 0",
            fontSize: "0.8rem",
            color: "var(--ft-danger-text)",
          }}
        >
          {error}
        </p>
      ) : null}

      {stepUpState.data ? (
        <StepUpModal
          isOpen={stepUpState.open}
          onClose={() =>
            setStepUpState((prev) => ({
              ...prev,
              open: false,
              pendingParams: null,
            }))
          }
          onVerified={() => {
            const retryParams = stepUpState.pendingParams;
            setStepUpState((prev) => ({
              ...prev,
              open: false,
              pendingParams: null,
            }));
            if (retryParams) {
              void runExport(retryParams);
            }
          }}
          hasPassword={stepUpState.data.hasPassword}
          passkeyCount={stepUpState.data.passkeyCount}
          linkedIdentities={stepUpState.data.identities}
          description={t("csvExport.stepUpDescription")}
          oidcRedirect="/settings?settingsTab=export"
        />
      ) : null}
    </>
  );

  if (compact) {
    return <div style={{ minWidth: 0 }}>{controls}</div>;
  }

  return <div className="settings-section">{controls}</div>;
}
