import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { useOverlayFocus } from "./useOverlayFocus";

function Harness({ onClose }: { onClose: () => void }) {
  const [open, setOpen] = useState(false);
  const ref = useOverlayFocus(open, onClose);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        記帳
      </button>
      {open ? (
        <div ref={ref} role="dialog" aria-modal="true" aria-label="新增紀錄">
          <button type="button">關閉</button>
          <input aria-label="摘要" />
          <button type="button" onClick={() => setOpen(false)}>
            儲存
          </button>
        </div>
      ) : null}
    </>
  );
}

describe("useOverlayFocus", () => {
  it("moves focus in, traps Tab, closes on Escape, then restores focus", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<Harness onClose={onClose} />);

    const opener = screen.getByRole("button", { name: "記帳" });
    await user.click(opener);

    const dialog = screen.getByRole("dialog", { name: "新增紀錄" });
    expect(document.activeElement).toBe(dialog);

    await user.tab();
    expect(document.activeElement).toBe(
      screen.getByRole("button", { name: "關閉" }),
    );
    await user.tab();
    expect(document.activeElement).toBe(
      screen.getByRole("textbox", { name: "摘要" }),
    );
    await user.tab();
    expect(document.activeElement).toBe(
      screen.getByRole("button", { name: "儲存" }),
    );
    await user.tab();
    expect(document.activeElement).toBe(
      screen.getByRole("button", { name: "關閉" }),
    );

    await user.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("returns focus to the opener when the dialog closes", async () => {
    const user = userEvent.setup();
    render(<Harness onClose={() => undefined} />);
    const opener = screen.getByRole("button", { name: "記帳" });
    await user.click(opener);
    await user.click(screen.getByRole("button", { name: "儲存" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(opener);
  });
});
