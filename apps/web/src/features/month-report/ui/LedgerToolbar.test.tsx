import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import LedgerToolbar from "@/features/month-report/ui/LedgerToolbar";

afterEach(() => {
  cleanup();
});

describe("LedgerToolbar expand-all", () => {
  it("renders expand/collapse label and invokes handler", async () => {
    const user = userEvent.setup();
    const onAll = vi.fn();
    const { rerender } = render(
      <LedgerToolbar
        variant="report"
        reportYear={2026}
        onReportYearChange={() => {}}
        onExportCSV={() => {}}
        onClose={() => {}}
        expandCollapseLabel="全部展開"
        onExpandCollapseAll={onAll}
      />,
    );

    const btn = screen.getByTestId("month-report-expand-all");
    expect(btn.textContent).toContain("全部展開");
    await user.click(btn);
    expect(onAll).toHaveBeenCalledTimes(1);

    rerender(
      <LedgerToolbar
        variant="report"
        reportYear={2026}
        onReportYearChange={() => {}}
        onExportCSV={() => {}}
        onClose={() => {}}
        expandCollapseLabel="全部收合"
        onExpandCollapseAll={onAll}
      />,
    );
    expect(screen.getByTestId("month-report-expand-all").textContent).toContain(
      "全部收合",
    );
  });

  it("shows expand control on page variant without title text", () => {
    render(
      <LedgerToolbar
        variant="page"
        reportYear={2026}
        onReportYearChange={() => {}}
        onExportCSV={() => {}}
        expandCollapseLabel="全部展開"
        onExpandCollapseAll={() => {}}
      />,
    );
    expect(screen.getByTestId("month-report-expand-all")).toBeTruthy();
  });
});
