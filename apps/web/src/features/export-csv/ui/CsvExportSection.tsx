import { useMemo, useState } from "react";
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

const DATASET_OPTIONS: AppSelectOption[] = [
  { value: "transactions", label: "日常流水" },
  { value: "investments", label: "投資交易明細" },
  { value: "dividends", label: "配息明細" },
];

const PERIOD_OPTIONS: AppSelectOption[] = [
  { value: "year", label: "全年度" },
  { value: "month", label: "單月" },
];

const MONTH_OPTIONS: AppSelectOption[] = Array.from({ length: 12 }, (_, i) => ({
  value: String(i + 1),
  label: `${i + 1} 月`,
}));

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
  const { user, isOnline } = useApp();
  const userId = userIdProp ?? user?.id ?? null;
  const online = onlineProp ?? isOnline;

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
      opts.push({ value: String(y), label: `${y} 年` });
    }
    return opts;
  }, [currentYear, year]);

  const disabled = !userId || !online || downloading;

  const runExport = async (params: CsvExportParams) => {
    setDownloading(true);
    try {
      const res = await downloadFn(params);
      if (res.rowCount === 0) {
        setMessage(`此期間無資料，已下載空表頭檔案（${res.filename}）`);
      } else {
        setMessage(`已下載 ${res.filename}（共 ${res.rowCount} 筆）`);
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
          setError("請先重新驗證身份後再匯出 CSV");
        }
        return;
      }
      setError(e instanceof Error ? e.message : "匯出失敗，請稍後再試");
    } finally {
      setDownloading(false);
    }
  };

  const handleExport = async () => {
    setMessage(null);
    setError(null);
    if (!userId) {
      setError("請先登入後再匯出 CSV");
      return;
    }
    if (!online) {
      setError("需連線才能自遠端匯出 CSV");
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
          CSV 明細匯出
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
        自雲端匯出個人 UTF-8 BOM CSV 明細檔，可直接於 Excel 或 Google Sheets
        開啟與加總（不包含共享帳本與共享投資簿）。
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
            資料集
          </span>
          <AppSelect
            aria-label="資料集"
            value={dataset}
            options={DATASET_OPTIONS}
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
            期間
          </span>
          <AppSelect
            aria-label="期間"
            value={period}
            options={PERIOD_OPTIONS}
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
            年份
          </span>
          <AppSelect
            aria-label="年份"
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
              月份
            </span>
            <AppSelect
              aria-label="月份"
              value={String(month)}
              options={MONTH_OPTIONS}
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
        {downloading ? "匯出中…" : "匯出 CSV"}
      </button>

      {!userId ? (
        <p
          style={{
            margin: "0.5rem 0 0",
            fontSize: "0.8rem",
            color: "var(--ft-text-muted)",
          }}
        >
          請先登入後再匯出 CSV
        </p>
      ) : !online ? (
        <p
          style={{
            margin: "0.5rem 0 0",
            fontSize: "0.8rem",
            color: "var(--ft-text-muted)",
          }}
        >
          需連線才能自遠端匯出 CSV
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
          description="匯出個人財務 CSV 屬於敏感操作，請先重新驗證身份（驗證後 10 分鐘內有效）。"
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
