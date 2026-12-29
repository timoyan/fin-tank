// @vitest-environment jsdom
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { StepUpRequiredError } from "@/shared/auth/sessionOpsApi";
import { i18n } from "@/shared/i18n";
import { CsvExportSection } from "./CsvExportSection";

vi.mock("@/shared/model/appContext", () => ({
  useApp: () => ({
    user: { id: "u-1", email: "test@example.com" },
    isOnline: true,
  }),
}));

vi.mock("@/shared/auth/oidcApi", () => ({
  fetchIdentities: vi.fn().mockResolvedValue({
    hasPassword: true,
    passkeyCount: 0,
    identities: [],
  }),
}));

vi.mock("@/shared/auth/StepUpModal", () => ({
  StepUpModal: ({
    isOpen,
    description,
  }: {
    isOpen: boolean;
    description: string;
  }) => (isOpen ? <div data-testid="step-up-modal">{description}</div> : null),
}));

describe("CsvExport i18n", () => {
  it("renders CsvExportSection in en and zh-TW with live switching", async () => {
    await i18n.changeLanguage("en");
    render(<CsvExportSection userId="u-1" online downloadFn={vi.fn()} />);

    expect(screen.getByRole("heading", { name: "CSV Export" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Export CSV" })).toBeVisible();
    expect(screen.getByText("Dataset")).toBeVisible();

    await act(async () => {
      await i18n.changeLanguage("zh-TW");
    });

    expect(screen.getByRole("heading", { name: "CSV 明細匯出" })).toBeVisible();
    expect(screen.getByRole("button", { name: "匯出 CSV" })).toBeVisible();
    expect(screen.getByText("資料集")).toBeVisible();
  });

  it("localizes empty dataset, downloaded count, fallback error, and step-up prompt", async () => {
    await i18n.changeLanguage("en");

    // 1. Empty dataset
    const emptyDl = vi
      .fn()
      .mockResolvedValue({ filename: "empty.csv", rowCount: 0 });
    const { unmount: unmount1 } = render(
      <CsvExportSection userId="u-1" online downloadFn={emptyDl} />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Export CSV" }));
    expect(
      await screen.findByText(
        "No records for this period; downloaded header-only file (empty.csv)",
      ),
    ).toBeVisible();
    unmount1();

    // 2. Non-empty dataset
    const okDl = vi
      .fn()
      .mockResolvedValue({ filename: "rows.csv", rowCount: 12 });
    const { unmount: unmount2 } = render(
      <CsvExportSection userId="u-1" online downloadFn={okDl} />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Export CSV" }));
    expect(
      await screen.findByText("Downloaded rows.csv (12 rows)"),
    ).toBeVisible();
    unmount2();

    // 3. Client fallback error
    const errDl = vi.fn().mockRejectedValue("unexpected");
    const { unmount: unmount3 } = render(
      <CsvExportSection userId="u-1" online downloadFn={errDl} />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Export CSV" }));
    expect(
      await screen.findByText("Export failed, please try again later"),
    ).toBeVisible();
    unmount3();

    // 4. Step-up prompt in zh-TW
    await i18n.changeLanguage("zh-TW");
    const stepUpDl = vi
      .fn()
      .mockRejectedValue(new StepUpRequiredError("step up"));
    render(<CsvExportSection userId="u-1" online downloadFn={stepUpDl} />);
    fireEvent.click(screen.getByRole("button", { name: "匯出 CSV" }));
    await waitFor(() => {
      expect(screen.getByTestId("step-up-modal")).toHaveTextContent(
        "匯出個人財務 CSV 屬於敏感操作",
      );
    });
  });
});
