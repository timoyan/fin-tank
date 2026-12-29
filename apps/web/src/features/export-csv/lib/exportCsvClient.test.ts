import { describe, expect, it, vi } from "vitest";
import {
  buildExportCsvUrl,
  downloadPersonalCsv,
  parseFilenameFromDisposition,
} from "./exportCsvClient";

describe("exportCsvClient", () => {
  it("builds URLs for month and year periods", () => {
    expect(
      buildExportCsvUrl({
        dataset: "transactions",
        period: "year",
        year: 2026,
      }),
    ).toBe("/api/export/csv?dataset=transactions&period=year&year=2026");

    expect(
      buildExportCsvUrl({
        dataset: "dividends",
        period: "month",
        year: 2026,
        month: 12,
      }),
    ).toBe("/api/export/csv?dataset=dividends&period=month&year=2026&month=12");
  });

  it("parses filename from Content-Disposition header", () => {
    expect(
      parseFilenameFromDisposition(
        'attachment; filename="fin-tank-transactions-2026-12.csv"',
      ),
    ).toBe("fin-tank-transactions-2026-12.csv");
    expect(
      parseFilenameFromDisposition("attachment; filename=fin-tank-a-2026.csv"),
    ).toBe("fin-tank-a-2026.csv");
    expect(parseFilenameFromDisposition(null)).toBeNull();
    expect(parseFilenameFromDisposition("inline")).toBeNull();
  });

  it("downloads blob, reads row count, and uses Content-Disposition filename", async () => {
    const csv = "\uFEFF日期,類型\r\n2026-12-01,支出";
    const fetchImpl = vi.fn().mockResolvedValue(
      new Response(csv, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition":
            'attachment; filename="fin-tank-transactions-2026-12.csv"',
          "X-Export-Row-Count": "1",
        },
      }),
    );
    const triggerDownload = vi.fn();

    const result = await downloadPersonalCsv(
      { dataset: "transactions", period: "month", year: 2026, month: 12 },
      { fetchImpl, triggerDownload },
    );

    expect(fetchImpl).toHaveBeenCalledWith(
      "/api/export/csv?dataset=transactions&period=month&year=2026&month=12",
      { method: "GET", credentials: "include" },
    );
    expect(result).toEqual({
      filename: "fin-tank-transactions-2026-12.csv",
      rowCount: 1,
    });
    expect(triggerDownload).toHaveBeenCalledTimes(1);
    const [blob, filename] = triggerDownload.mock.calls[0] as [Blob, string];
    expect(blob).toBeInstanceOf(Blob);
    expect(filename).toBe("fin-tank-transactions-2026-12.csv");
  });

  it("surfaces JSON error message on non-ok response", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ error: "year 須為 1970–2100 整數" }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      }),
    );

    await expect(
      downloadPersonalCsv(
        { dataset: "investments", period: "year", year: 1800 },
        { fetchImpl, triggerDownload: vi.fn() },
      ),
    ).rejects.toThrow("year 須為 1970–2100 整數");
  });

  it("falls back to status code message when error body is not JSON", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(
      new Response("Internal Server Error", {
        status: 500,
        headers: { "Content-Type": "text/plain" },
      }),
    );

    await expect(
      downloadPersonalCsv(
        { dataset: "transactions", period: "year", year: 2026 },
        { fetchImpl, triggerDownload: vi.fn() },
      ),
    ).rejects.toThrow("匯出失敗（500）");
  });

  it("defers URL.revokeObjectURL by 1000ms for default download trigger", async () => {
    vi.useFakeTimers();
    const createObjectURL = vi
      .spyOn(URL, "createObjectURL")
      .mockReturnValue("blob:mock-csv");
    const revokeObjectURL = vi
      .spyOn(URL, "revokeObjectURL")
      .mockImplementation(() => {});
    const mockAnchor = {
      href: "",
      download: "",
      style: { display: "" },
      click: vi.fn(),
    };
    const appendChild = vi.fn();
    const removeChild = vi.fn();
    vi.stubGlobal("document", {
      createElement: vi.fn(() => mockAnchor),
      body: { appendChild, removeChild },
    });
    try {
      const fetchImpl = vi.fn().mockResolvedValue(
        new Response("\uFEFF日期\r\n2026-12-01", {
          status: 200,
          headers: {
            "Content-Type": "text/csv; charset=utf-8",
            "Content-Disposition":
              'attachment; filename="fin-tank-transactions-2026.csv"',
            "X-Export-Row-Count": "1",
          },
        }),
      );

      await downloadPersonalCsv(
        { dataset: "transactions", period: "year", year: 2026 },
        { fetchImpl },
      );

      expect(createObjectURL).toHaveBeenCalledTimes(1);
      expect(mockAnchor.download).toBe("fin-tank-transactions-2026.csv");
      expect(mockAnchor.click).toHaveBeenCalledTimes(1);
      expect(revokeObjectURL).not.toHaveBeenCalled();

      vi.advanceTimersByTime(1000);
      expect(revokeObjectURL).toHaveBeenCalledWith("blob:mock-csv");
    } finally {
      createObjectURL.mockRestore();
      revokeObjectURL.mockRestore();
      vi.unstubAllGlobals();
      vi.useRealTimers();
    }
  });
});
