import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { NetWorthSnapshotForm } from "./NetWorthSnapshotForm";

describe("NetWorthSnapshotForm", () => {
  it("validates future month and negative non-tank amounts", async () => {
    const onSubmit = vi.fn();
    render(
      <NetWorthSnapshotForm
        mode="create"
        currentMonth="2026-12"
        onSubmit={onSubmit}
        onCancel={() => {}}
      />,
    );

    fireEvent.change(screen.getByLabelText("月份（YYYY-MM）"), {
      target: { value: "2027-01" },
    });
    fireEvent.click(screen.getByRole("button", { name: "儲存快照" }));
    expect(screen.getByRole("alert")).toHaveTextContent(
      "不可建立或編輯未來月份快照",
    );
    expect(onSubmit).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText("月份（YYYY-MM）"), {
      target: { value: "2026-10" },
    });
    fireEvent.change(screen.getByLabelText("個人投資持倉（TWD）"), {
      target: { value: "-100" },
    });
    fireEvent.click(screen.getByRole("button", { name: "儲存快照" }));
    expect(screen.getByRole("alert")).toHaveTextContent(
      "個人投資持倉不可為負數",
    );
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("allows negative tank balance and calls onSubmit with parsed values", async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    render(
      <NetWorthSnapshotForm
        mode="create"
        currentMonth="2026-12"
        onSubmit={onSubmit}
        onCancel={() => {}}
      />,
    );

    fireEvent.change(screen.getByLabelText("月份（YYYY-MM）"), {
      target: { value: "2026-09" },
    });
    fireEvent.change(screen.getByLabelText("資產型水箱（TWD）"), {
      target: { value: "-5000" },
    });
    fireEvent.change(screen.getByLabelText("個人投資持倉（TWD）"), {
      target: { value: "120000" },
    });
    fireEvent.change(screen.getByLabelText("共享投資權益（TWD）"), {
      target: { value: "30000" },
    });
    fireEvent.change(screen.getByLabelText("進行中貸款餘額（TWD）"), {
      target: { value: "50000" },
    });

    fireEvent.click(screen.getByRole("button", { name: "儲存快照" }));
    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledWith("2026-09", {
        tanks_twd: -5000,
        portfolio_twd: 120000,
        shared_books_twd: 30000,
        loans_twd: 50000,
      });
    });
  });

  it("locks month input in edit mode", () => {
    render(
      <NetWorthSnapshotForm
        mode="edit"
        currentMonth="2026-12"
        initialSnapshot={{
          year_month: "2026-08",
          tanks_twd: 10000,
          portfolio_twd: 20000,
          shared_books_twd: 5000,
          loans_twd: 1000,
          total_twd: 35000,
          net_after_loans_twd: 34000,
          source: "manual",
          captured_at: 1796000000000,
        }}
        onSubmit={() => {}}
        onCancel={() => {}}
      />,
    );

    const monthInput = screen.getByLabelText("月份（YYYY-MM）");
    expect(monthInput).toBeDisabled();
    expect(monthInput).toHaveValue("2026-08");
  });

  it("rounds decimals with currency.js (1.005 -> 1.01) to match backend", async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    render(
      <NetWorthSnapshotForm
        mode="create"
        currentMonth="2026-12"
        onSubmit={onSubmit}
        onCancel={() => {}}
      />,
    );

    fireEvent.change(screen.getByLabelText("月份（YYYY-MM）"), {
      target: { value: "2026-10" },
    });
    fireEvent.change(screen.getByLabelText("資產型水箱（TWD）"), {
      target: { value: "1.005" },
    });
    fireEvent.click(screen.getByRole("button", { name: "儲存快照" }));
    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledWith("2026-10", {
        tanks_twd: 1.01,
        portfolio_twd: 0,
        shared_books_twd: 0,
        loans_twd: 0,
      });
    });
  });
});
