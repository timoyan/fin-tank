import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { EmailInput, type EmailInputProps } from "@/shared/ui/EmailInput";

function ControlledEmailInput(
  props: Omit<EmailInputProps, "value" | "onValueChange"> & {
    initialValue?: string;
    onValueSpy?: (v: string) => void;
  },
) {
  const { initialValue = "", onValueSpy, ...rest } = props;
  const [value, setValue] = useState(initialValue);
  return (
    <EmailInput
      value={value}
      onValueChange={(next) => {
        setValue(next);
        onValueSpy?.(next);
      }}
      {...rest}
    />
  );
}

describe("EmailInput", () => {
  afterEach(() => {
    cleanup();
  });

  it("exposes combobox/listbox roles and shows dropdown only while focused", async () => {
    const user = userEvent.setup();
    render(
      <div>
        <ControlledEmailInput aria-label="Email" initialValue="alice" />
        <button type="button">Other</button>
      </div>,
    );

    const input = screen.getByRole("combobox", { name: "Email" });
    expect(input).toHaveAttribute("aria-expanded", "false");
    expect(
      screen.queryByRole("listbox", { name: "常用信箱網域建議" }),
    ).toBeNull();

    await user.click(input);
    expect(input).toHaveAttribute("aria-expanded", "true");
    expect(
      screen.getByRole("listbox", { name: "常用信箱網域建議" }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Other" }));
    expect(input).toHaveAttribute("aria-expanded", "false");
    expect(
      screen.queryByRole("listbox", { name: "常用信箱網域建議" }),
    ).toBeNull();
  });

  it("respects suggestMode always vs at", async () => {
    const user = userEvent.setup();
    const { rerender } = render(
      <EmailInput
        aria-label="Email"
        value="alice"
        onValueChange={vi.fn()}
        suggestMode="always"
      />,
    );

    await user.click(screen.getByRole("combobox", { name: "Email" }));
    expect(
      screen.getByRole("option", { name: "alice@gmail.com" }),
    ).toHaveTextContent("alice@gmail.com");

    rerender(
      <EmailInput
        aria-label="Email"
        value="alice"
        onValueChange={vi.fn()}
        suggestMode="at"
      />,
    );
    expect(
      screen.queryByRole("listbox", { name: "常用信箱網域建議" }),
    ).toBeNull();

    rerender(
      <EmailInput
        aria-label="Email"
        value="alice@"
        onValueChange={vi.fn()}
        suggestMode="at"
      />,
    );
    expect(
      screen.getByRole("option", { name: "alice@gmail.com" }),
    ).toBeInTheDocument();
  });

  it("cycles ArrowDown and ArrowUp with wrap-around, aria-selected, and aria-activedescendant", async () => {
    const user = userEvent.setup();
    render(<ControlledEmailInput aria-label="Email" />);

    const input = screen.getByRole("combobox", { name: "Email" });
    await user.type(input, "alice");

    const options = screen.getAllByRole("option");
    expect(options.length).toBeGreaterThan(1);
    expect(input).not.toHaveAttribute("aria-activedescendant");

    await user.keyboard("{ArrowDown}");
    expect(options[0]).toHaveAttribute("aria-selected", "true");
    expect(input).toHaveAttribute("aria-activedescendant", options[0].id);

    await user.keyboard("{ArrowUp}");
    const last = options[options.length - 1];
    expect(last).toHaveAttribute("aria-selected", "true");
    expect(options[0]).toHaveAttribute("aria-selected", "false");
    expect(input).toHaveAttribute("aria-activedescendant", last.id);

    await user.keyboard("{ArrowDown}");
    expect(options[0]).toHaveAttribute("aria-selected", "true");
    expect(input).toHaveAttribute("aria-activedescendant", options[0].id);
  });

  it("selects highlighted option on Enter without submitting enclosing form and keeps input focus", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn((e: React.FormEvent) => e.preventDefault());
    const spy = vi.fn();
    render(
      <form onSubmit={onSubmit}>
        <ControlledEmailInput aria-label="Email" onValueSpy={spy} />
        <button type="submit">Submit</button>
      </form>,
    );

    const input = screen.getByRole("combobox", {
      name: "Email",
    }) as HTMLInputElement;
    await user.type(input, "alice");
    await user.keyboard("{ArrowDown}{Enter}");

    expect(onSubmit).not.toHaveBeenCalled();
    expect(spy).toHaveBeenLastCalledWith("alice@gmail.com");
    expect(input.value).toBe("alice@gmail.com");
    expect(input).toHaveFocus();
    expect(
      screen.queryByRole("listbox", { name: "常用信箱網域建議" }),
    ).toBeNull();
  });

  it("submits enclosing form on Enter when no option is highlighted", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn((e: React.FormEvent) => e.preventDefault());
    render(
      <form noValidate onSubmit={onSubmit}>
        <ControlledEmailInput aria-label="Email" />
        <button type="submit">Submit</button>
      </form>,
    );

    const input = screen.getByRole("combobox", { name: "Email" });
    await user.type(input, "alice");
    await user.keyboard("{Enter}");

    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it("selects highlighted option on Tab and advances focus to next control", async () => {
    const user = userEvent.setup();
    const spy = vi.fn();
    render(
      <form>
        <ControlledEmailInput aria-label="Email" onValueSpy={spy} />
        <button type="button">Next</button>
      </form>,
    );

    const input = screen.getByRole("combobox", {
      name: "Email",
    }) as HTMLInputElement;
    await user.type(input, "alice");
    await user.keyboard("{ArrowDown}");
    await user.tab();

    expect(spy).toHaveBeenLastCalledWith("alice@gmail.com");
    expect(input.value).toBe("alice@gmail.com");
    expect(screen.getByRole("button", { name: "Next" })).toHaveFocus();
  });

  it("completes address on mouse click and hides dropdown", async () => {
    const user = userEvent.setup();
    const spy = vi.fn();
    render(<ControlledEmailInput aria-label="Email" onValueSpy={spy} />);

    const input = screen.getByRole("combobox", {
      name: "Email",
    }) as HTMLInputElement;
    await user.type(input, "alice");
    await user.click(screen.getByRole("option", { name: "alice@gmail.com" }));

    expect(spy).toHaveBeenLastCalledWith("alice@gmail.com");
    expect(input.value).toBe("alice@gmail.com");
    expect(
      screen.queryByRole("listbox", { name: "常用信箱網域建議" }),
    ).toBeNull();
  });

  it("dismisses dropdown on Escape with stopPropagation until value changes", async () => {
    const user = userEvent.setup();
    const parentKeyDown = vi.fn();
    render(
      <form onKeyDown={parentKeyDown}>
        <ControlledEmailInput aria-label="Email" />
      </form>,
    );

    const input = screen.getByRole("combobox", { name: "Email" });
    await user.type(input, "alice");
    expect(
      screen.getByRole("listbox", { name: "常用信箱網域建議" }),
    ).toBeInTheDocument();

    parentKeyDown.mockClear();
    await user.keyboard("{Escape}");
    expect(
      screen.queryByRole("listbox", { name: "常用信箱網域建議" }),
    ).toBeNull();
    expect(parentKeyDown).not.toHaveBeenCalled();

    await user.type(input, "b");
    expect(
      screen.getByRole("listbox", { name: "常用信箱網域建議" }),
    ).toBeInTheDocument();
  });

  it("reopens dropdown and highlights first option on ArrowDown after Escape", async () => {
    const user = userEvent.setup();
    render(<ControlledEmailInput aria-label="Email" />);

    const input = screen.getByRole("combobox", { name: "Email" });
    await user.type(input, "alice");
    await user.keyboard("{Escape}");
    expect(
      screen.queryByRole("listbox", { name: "常用信箱網域建議" }),
    ).toBeNull();

    await user.keyboard("{ArrowDown}");
    expect(
      screen.getByRole("listbox", { name: "常用信箱網域建議" }),
    ).toBeInTheDocument();
    const options = screen.getAllByRole("option");
    expect(options[0]).toHaveAttribute("aria-selected", "true");
    expect(input).toHaveAttribute("aria-activedescendant", options[0].id);
  });

  it("does not commit highlighted option on Shift+Tab", async () => {
    const user = userEvent.setup();
    const spy = vi.fn();
    render(
      <form>
        <button type="button">Previous</button>
        <ControlledEmailInput aria-label="Email" onValueSpy={spy} />
      </form>,
    );

    const input = screen.getByRole("combobox", {
      name: "Email",
    }) as HTMLInputElement;
    await user.type(input, "alice");
    await user.keyboard("{ArrowDown}");
    expect(
      screen.getByRole("option", { name: "alice@gmail.com" }),
    ).toHaveAttribute("aria-selected", "true");

    spy.mockClear();
    await user.tab({ shift: true });
    expect(spy).not.toHaveBeenCalled();
    expect(input.value).toBe("alice");
    expect(screen.getByRole("button", { name: "Previous" })).toHaveFocus();
  });

  it("flips portal dropdown above input when near bottom of viewport", async () => {
    const user = userEvent.setup();
    const originalInnerHeight = window.innerHeight;
    Object.defineProperty(window, "innerHeight", {
      configurable: true,
      value: 600,
    });
    try {
      render(<ControlledEmailInput aria-label="Email" />);
      const input = screen.getByRole("combobox", { name: "Email" });
      vi.spyOn(input, "getBoundingClientRect").mockReturnValue({
        top: 450,
        bottom: 490,
        left: 20,
        right: 300,
        width: 280,
        height: 40,
        x: 20,
        y: 450,
        toJSON: () => ({}),
      });

      await user.type(input, "alice");
      const listbox = screen.getByRole("listbox", { name: "常用信箱網域建議" });
      expect(listbox.style.bottom).toBe("154px");
      expect(listbox.style.top).toBe("");
      expect(listbox.style.left).toBe("20px");
      expect(listbox.style.width).toBe("280px");
    } finally {
      Object.defineProperty(window, "innerHeight", {
        configurable: true,
        value: originalInnerHeight,
      });
    }
  });

  it("uses visualViewport for iOS keyboard flip-up placement and cleans up listeners", async () => {
    const user = userEvent.setup();
    const originalInnerHeight = window.innerHeight;
    const originalVisualViewport = window.visualViewport;
    const addEventListener = vi.fn();
    const removeEventListener = vi.fn();

    Object.defineProperty(window, "innerHeight", {
      configurable: true,
      value: 800,
    });
    Object.defineProperty(window, "visualViewport", {
      configurable: true,
      value: {
        offsetTop: 0,
        height: 320,
        addEventListener,
        removeEventListener,
      },
    });

    try {
      const { unmount } = render(<ControlledEmailInput aria-label="Email" />);
      const input = screen.getByRole("combobox", { name: "Email" });
      vi.spyOn(input, "getBoundingClientRect").mockReturnValue({
        top: 240,
        bottom: 280,
        left: 16,
        right: 276,
        width: 260,
        height: 40,
        x: 16,
        y: 240,
        toJSON: () => ({}),
      });

      await user.type(input, "alice");
      const listbox = screen.getByRole("listbox", { name: "常用信箱網域建議" });
      expect(listbox.style.bottom).toBe("564px");
      expect(listbox.style.top).toBe("");
      expect(listbox.style.maxHeight).toBe("228px");
      expect(addEventListener).toHaveBeenCalledWith(
        "resize",
        expect.any(Function),
      );
      expect(addEventListener).toHaveBeenCalledWith(
        "scroll",
        expect.any(Function),
      );

      unmount();
      expect(removeEventListener).toHaveBeenCalledWith(
        "resize",
        expect.any(Function),
      );
      expect(removeEventListener).toHaveBeenCalledWith(
        "scroll",
        expect.any(Function),
      );
    } finally {
      Object.defineProperty(window, "innerHeight", {
        configurable: true,
        value: originalInnerHeight,
      });
      Object.defineProperty(window, "visualViewport", {
        configurable: true,
        value: originalVisualViewport,
      });
    }
  });
});
