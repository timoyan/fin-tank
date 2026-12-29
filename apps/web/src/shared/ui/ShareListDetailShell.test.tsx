import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ShareListDetailShell } from "./ShareListDetailShell";

describe("ShareListDetailShell", () => {
  afterEach(() => {
    cleanup();
  });

  it("desktop keeps list and detail side by side", () => {
    render(
      <ShareListDetailShell
        isMobile={false}
        hasSelection={false}
        list={<div>列表</div>}
        detail={<div>明細</div>}
      />,
    );
    expect(screen.getByText("列表")).toBeInTheDocument();
    expect(screen.getByText("明細")).toBeInTheDocument();
  });

  it("mobile without selection shows only list", () => {
    render(
      <ShareListDetailShell
        isMobile
        hasSelection={false}
        list={<div>列表</div>}
        detail={<div>明細</div>}
      />,
    );
    expect(screen.getByText("列表")).toBeInTheDocument();
    expect(screen.queryByText("明細")).not.toBeInTheDocument();
  });

  it("mobile with selection shows only detail", () => {
    render(
      <ShareListDetailShell
        isMobile
        hasSelection
        list={<div>列表</div>}
        detail={<div>明細</div>}
      />,
    );
    expect(screen.queryByText("列表")).not.toBeInTheDocument();
    expect(screen.getByText("明細")).toBeInTheDocument();
  });

  it("mobile onBack via backLabel", async () => {
    const user = userEvent.setup();
    const onBack = vi.fn();
    render(
      <ShareListDetailShell
        isMobile
        hasSelection
        onBack={onBack}
        backLabel="返回列表"
        list={<div>列表</div>}
        detail={<div>明細</div>}
      />,
    );
    await user.click(screen.getByRole("button", { name: "返回列表" }));
    expect(onBack).toHaveBeenCalledTimes(1);
  });
});
