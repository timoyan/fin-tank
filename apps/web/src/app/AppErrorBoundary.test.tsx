import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AppErrorBoundary } from "@/app/AppErrorBoundary";

function Boom(): never {
  throw new Error("boom render fault");
}

let flakyShouldThrow = true;
function Flaky() {
  if (flakyShouldThrow) throw new Error("transient");
  return <div>已恢復</div>;
}

function BrokenOnQuery() {
  const location = useLocation();
  if (location.search.includes("broken=1")) {
    throw new Error("broken query state");
  }
  return <LocationProbe />;
}

function LocationProbe() {
  const location = useLocation();
  return (
    <div data-testid="location">
      {location.pathname}
      {location.search}
    </div>
  );
}

describe("AppErrorBoundary", () => {
  let errorSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    cleanup();
    errorSpy.mockRestore();
  });

  it("renders children normally when no error occurs", () => {
    render(
      <MemoryRouter initialEntries={["/personal"]}>
        <AppErrorBoundary>
          <div>正常內容</div>
        </AppErrorBoundary>
      </MemoryRouter>,
    );

    expect(screen.getByText("正常內容")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("catches render errors, logs them, and displays the recovery alert", () => {
    render(
      <MemoryRouter initialEntries={["/personal"]}>
        <AppErrorBoundary>
          <Boom />
        </AppErrorBoundary>
      </MemoryRouter>,
    );

    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(screen.getByText("頁面暫時無法顯示")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "回到總覽" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "重新載入" }),
    ).toBeInTheDocument();
    expect(errorSpy).toHaveBeenCalled();
  });

  it("clears error state and navigates to /dashboard when clicking 回到總覽", async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={["/boom"]}>
        <AppErrorBoundary>
          <Routes>
            <Route path="/boom" element={<Boom />} />
            <Route path="/dashboard" element={<LocationProbe />} />
          </Routes>
        </AppErrorBoundary>
      </MemoryRouter>,
    );

    expect(screen.getByRole("alert")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "回到總覽" }));

    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByTestId("location")).toHaveTextContent("/dashboard");
  });

  it("invokes onReload when clicking 重新載入", async () => {
    const user = userEvent.setup();
    const onReload = vi.fn();

    render(
      <MemoryRouter initialEntries={["/boom"]}>
        <AppErrorBoundary onReload={onReload}>
          <Boom />
        </AppErrorBoundary>
      </MemoryRouter>,
    );

    await user.click(screen.getByRole("button", { name: "重新載入" }));
    expect(onReload).toHaveBeenCalledTimes(1);
  });

  it("invokes custom onGoHome callback and resets error state", async () => {
    const user = userEvent.setup();
    flakyShouldThrow = true;
    const onGoHome = vi.fn(() => {
      flakyShouldThrow = false;
    });

    render(
      <MemoryRouter initialEntries={["/personal"]}>
        <AppErrorBoundary onGoHome={onGoHome}>
          <Flaky />
        </AppErrorBoundary>
      </MemoryRouter>,
    );

    expect(screen.getByRole("alert")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "回到總覽" }));
    expect(onGoHome).toHaveBeenCalledTimes(1);
    expect(screen.getByText("已恢復")).toBeInTheDocument();
  });

  it("recovers on /dashboard when fault clears and re-catches without looping when fault persists", async () => {
    const user = userEvent.setup();
    flakyShouldThrow = true;

    render(
      <MemoryRouter initialEntries={["/dashboard"]}>
        <AppErrorBoundary>
          <Flaky />
        </AppErrorBoundary>
      </MemoryRouter>,
    );

    expect(screen.getByRole("alert")).toBeInTheDocument();

    // Fault still persists: clicking 回到總覽 re-catches cleanly without looping
    await user.click(screen.getByRole("button", { name: "回到總覽" }));
    expect(screen.getByRole("alert")).toBeInTheDocument();

    // Fault clears: clicking 回到總覽 resets and renders recovered content
    flakyShouldThrow = false;
    await user.click(screen.getByRole("button", { name: "回到總覽" }));
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByText("已恢復")).toBeInTheDocument();
  });

  it("clears query string when clicking 回到總覽 from /dashboard?broken=1", async () => {
    const user = userEvent.setup();

    render(
      <MemoryRouter initialEntries={["/dashboard?broken=1"]}>
        <AppErrorBoundary>
          <BrokenOnQuery />
        </AppErrorBoundary>
      </MemoryRouter>,
    );

    expect(screen.getByRole("alert")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "回到總覽" }));

    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByTestId("location")).toHaveTextContent(/^\/dashboard$/);
  });
});
