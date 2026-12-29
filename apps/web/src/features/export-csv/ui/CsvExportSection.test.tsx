import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { StepUpRequiredError } from "@/shared/auth/sessionOpsApi";
import { CsvExportSection } from "./CsvExportSection";

const mockUseApp = vi.fn(() => ({
  user: { id: "u1", email: "test@example.com" },
  isOnline: true,
}));
const mockFetchIdentities = vi.fn();

vi.mock("@/shared/model/appContext", () => ({
  useApp: () => mockUseApp(),
}));

vi.mock("@/shared/auth/oidcApi", () => ({
  fetchIdentities: () => mockFetchIdentities(),
}));

vi.mock("@/shared/auth/StepUpModal", () => ({
  StepUpModal: ({
    isOpen,
    onVerified,
  }: {
    isOpen: boolean;
    onVerified: (expiresAt: number) => void;
  }) =>
    isOpen ? (
      <div data-testid="step-up-modal">
        <button type="button" onClick={() => onVerified(Date.now() + 600_000)}>
          完成驗證
        </button>
      </div>
    ) : null,
}));

afterEach(() => {
  cleanup();
  mockUseApp.mockReturnValue({
    user: { id: "u1", email: "test@example.com" },
    isOnline: true,
  });
});

describe("CsvExportSection", () => {
  it("renders defaults and hides month selector in year mode", () => {
    render(
      <CsvExportSection
        initialDataset="transactions"
        initialPeriod="year"
        initialYear={2026}
      />,
    );

    expect(screen.getByRole("button", { name: "匯出 CSV" })).toBeEnabled();
    expect(screen.queryByText("月份")).not.toBeInTheDocument();
  });

  it("shows month selector when period is month and submits exact params", async () => {
    const user = userEvent.setup();
    const downloadFn = vi.fn().mockResolvedValue({
      filename: "fin-tank-transactions-2026-12.csv",
      rowCount: 12,
    });

    render(
      <CsvExportSection
        initialDataset="transactions"
        initialPeriod="month"
        initialYear={2026}
        initialMonth={12}
        downloadFn={downloadFn}
      />,
    );

    expect(screen.getByText("月份")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "匯出 CSV" }));

    await waitFor(() => {
      expect(downloadFn).toHaveBeenCalledWith({
        dataset: "transactions",
        period: "month",
        year: 2026,
        month: 12,
      });
    });
    expect(
      await screen.findByText(
        "已下載 fin-tank-transactions-2026-12.csv（共 12 筆）",
      ),
    ).toBeInTheDocument();
  });

  it("displays explicit empty-period notice when rowCount is 0", async () => {
    const user = userEvent.setup();
    const downloadFn = vi.fn().mockResolvedValue({
      filename: "fin-tank-dividends-2026.csv",
      rowCount: 0,
    });

    render(
      <CsvExportSection
        initialDataset="dividends"
        initialPeriod="year"
        initialYear={2026}
        downloadFn={downloadFn}
      />,
    );

    await user.click(screen.getByRole("button", { name: "匯出 CSV" }));

    expect(
      await screen.findByText(
        "此期間無資料，已下載空表頭檔案（fin-tank-dividends-2026.csv）",
      ),
    ).toBeInTheDocument();
  });

  it("shows error alert when download fails", async () => {
    const user = userEvent.setup();
    const downloadFn = vi
      .fn()
      .mockRejectedValue(new Error("year 須為 1970–2100 整數"));

    render(
      <CsvExportSection
        initialDataset="investments"
        initialPeriod="year"
        initialYear={2026}
        downloadFn={downloadFn}
      />,
    );

    await user.click(screen.getByRole("button", { name: "匯出 CSV" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "year 須為 1970–2100 整數",
    );
  });

  it("disables export button when offline", () => {
    render(<CsvExportSection online={false} userId="u1" />);

    expect(screen.getByRole("button", { name: "匯出 CSV" })).toBeDisabled();
    expect(screen.getByText("需連線才能自遠端匯出 CSV")).toBeInTheDocument();
  });

  it("disables export button when unauthenticated", () => {
    mockUseApp.mockReturnValue({
      user: null as unknown as { id: string; email: string },
      isOnline: true,
    });

    render(<CsvExportSection />);

    expect(screen.getByRole("button", { name: "匯出 CSV" })).toBeDisabled();
    expect(screen.getByText("請先登入後再匯出 CSV")).toBeInTheDocument();
  });

  it("opens StepUpModal on step_up_required and retries download after verification", async () => {
    const user = userEvent.setup();
    mockFetchIdentities.mockResolvedValue({
      hasPassword: true,
      passkeyCount: 0,
      identities: [],
      configuredProviders: [],
      stepUpValid: false,
      stepUpExpiresAt: 0,
    });
    const downloadFn = vi
      .fn()
      .mockRejectedValueOnce(new StepUpRequiredError())
      .mockResolvedValueOnce({
        filename: "fin-tank-transactions-2026.csv",
        rowCount: 3,
      });

    render(
      <CsvExportSection
        initialDataset="transactions"
        initialPeriod="year"
        initialYear={2026}
        downloadFn={downloadFn}
      />,
    );

    await user.click(screen.getByRole("button", { name: "匯出 CSV" }));
    const verifyBtn = await screen.findByRole("button", { name: "完成驗證" });
    await user.click(verifyBtn);

    await waitFor(() => {
      expect(downloadFn).toHaveBeenCalledTimes(2);
      expect(
        screen.getByText("已下載 fin-tank-transactions-2026.csv（共 3 筆）"),
      ).toBeInTheDocument();
    });
  });
});
