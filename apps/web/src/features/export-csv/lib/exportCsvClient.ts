import { StepUpRequiredError } from "@/shared/auth/sessionOpsApi";
import { i18n } from "@/shared/i18n";

export type CsvExportDataset = "transactions" | "investments" | "dividends";
export type CsvExportPeriod = "month" | "year";

export type CsvExportParams =
  | { dataset: CsvExportDataset; period: "year"; year: number }
  | { dataset: CsvExportDataset; period: "month"; year: number; month: number };

export type CsvExportResult = {
  filename: string;
  rowCount: number;
};

export type DownloadPersonalCsvOptions = {
  fetchImpl?: typeof fetch;
  triggerDownload?: (blob: Blob, filename: string) => void;
};

export function buildExportCsvUrl(params: CsvExportParams): string {
  const search = new URLSearchParams({
    dataset: params.dataset,
    period: params.period,
    year: String(params.year),
  });
  if (params.period === "month") {
    search.set("month", String(params.month));
  }
  return `/api/export/csv?${search.toString()}`;
}

export function fallbackExportFilename(params: CsvExportParams): string {
  const scopeTag =
    params.period === "year"
      ? String(params.year)
      : `${params.year}-${String(params.month).padStart(2, "0")}`;
  return `fin-tank-${params.dataset}-${scopeTag}.csv`;
}

export function parseFilenameFromDisposition(
  header: string | null | undefined,
): string | null {
  if (!header) return null;
  const quoted = header.match(/filename="([^"]+)"/i);
  if (quoted?.[1]) return quoted[1];
  const bare = header.match(/filename=([^;\s]+)/i);
  if (bare?.[1]) return bare[1].replace(/^"|"$/g, "");
  return null;
}

function defaultTriggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.style.display = "none";
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function downloadPersonalCsv(
  params: CsvExportParams,
  options?: DownloadPersonalCsvOptions,
): Promise<CsvExportResult> {
  const fetchFn = options?.fetchImpl ?? fetch;
  const trigger = options?.triggerDownload ?? defaultTriggerDownload;

  const response = await fetchFn(buildExportCsvUrl(params), {
    method: "GET",
    credentials: "include",
  });

  if (!response.ok) {
    let message = i18n.t("csvExport.errors.failedStatus", {
      ns: "tools",
      status: response.status,
    });
    let code = "";
    try {
      const data = (await response.json()) as {
        error?: unknown;
        code?: unknown;
      };
      if (typeof data?.code === "string") {
        code = data.code.trim();
      }
      if (typeof data?.error === "string" && data.error.trim()) {
        message = data.error.trim();
      }
    } catch {
      // Keep fallback status message when response body is not JSON.
    }
    if (response.status === 403 && code === "step_up_required") {
      throw new StepUpRequiredError(
        i18n.t("csvExport.errors.stepUpRequired", { ns: "tools" }),
      );
    }
    throw new Error(message);
  }

  const blob = await response.blob();
  const filename =
    parseFilenameFromDisposition(response.headers.get("Content-Disposition")) ??
    fallbackExportFilename(params);
  const rawCount = response.headers.get("X-Export-Row-Count");
  const parsedCount = rawCount != null ? Number.parseInt(rawCount, 10) : 0;
  const rowCount =
    Number.isFinite(parsedCount) && parsedCount >= 0 ? parsedCount : 0;

  trigger(blob, filename);
  return { filename, rowCount };
}
