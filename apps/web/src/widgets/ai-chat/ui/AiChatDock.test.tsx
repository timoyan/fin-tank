import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { i18n } from "@/shared/i18n";
import { AiChatDock } from "./AiChatDock";

const streamMountSpy = vi.fn();
let shouldFailLoad = false;

vi.mock("./AiStreamPractice", async () => {
  const React = await import("react");
  return {
    AiStreamPractice: ({
      dock,
      openRequestNonce,
      initialOpen = false,
    }: {
      dock?: "desk" | "phone";
      openRequestNonce?: number;
      initialOpen?: boolean;
    }) => {
      if (shouldFailLoad) {
        throw new Error("chunk load failed");
      }
      const [open, setOpen] = React.useState(initialOpen);
      const openRef = React.useRef(initialOpen);
      openRef.current = open;
      React.useEffect(() => {
        streamMountSpy({ dock, openRequestNonce, initialOpen });
      }, [dock, openRequestNonce, initialOpen]);
      React.useEffect(() => {
        if (openRequestNonce !== undefined && openRequestNonce > 0) {
          if (!openRef.current) setOpen(true);
        }
      }, [openRequestNonce]);
      return (
        <div
          data-testid="mock-ai-stream"
          data-dock={dock ?? "desk"}
          data-open={String(open)}
          data-nonce={String(openRequestNonce ?? 0)}
        >
          {open ? (
            <button type="button" onClick={() => setOpen(false)}>
              收合聊聊
            </button>
          ) : (
            <button type="button" onClick={() => setOpen(true)}>
              聊聊
            </button>
          )}
        </div>
      );
    },
  };
});

describe("AiChatDock", () => {
  beforeEach(() => {
    streamMountSpy.mockClear();
    shouldFailLoad = false;
  });

  afterEach(() => {
    vi.restoreAllMocks();
    cleanup();
  });

  it("renders only the closed 聊聊 button initially without mounting AiStreamPractice", () => {
    render(<AiChatDock dock="desk" openRequestNonce={0} />);

    expect(screen.getByRole("button", { name: "聊聊" })).toBeInTheDocument();
    expect(screen.queryByTestId("mock-ai-stream")).toBeNull();
    expect(streamMountSpy).not.toHaveBeenCalled();
  });

  it("lazy-loads and opens AiStreamPractice when clicking 聊聊", async () => {
    const user = userEvent.setup();
    render(<AiChatDock dock="phone" openRequestNonce={0} />);

    await user.click(screen.getByRole("button", { name: "聊聊" }));

    const panel = await screen.findByTestId("mock-ai-stream");
    expect(panel).toHaveAttribute("data-dock", "phone");
    expect(panel).toHaveAttribute("data-open", "true");
    expect(streamMountSpy).toHaveBeenCalledWith(
      expect.objectContaining({ dock: "phone", initialOpen: true }),
    );
  });

  it("opens on positive openRequestNonce and re-opens when closed and incremented again", async () => {
    const user = userEvent.setup();
    const { rerender } = render(
      <AiChatDock dock="desk" openRequestNonce={0} />,
    );

    expect(screen.queryByTestId("mock-ai-stream")).toBeNull();

    rerender(<AiChatDock dock="desk" openRequestNonce={1} />);
    const panel = await screen.findByTestId("mock-ai-stream");
    expect(panel).toHaveAttribute("data-open", "true");
    expect(panel).toHaveAttribute("data-nonce", "1");

    await user.click(screen.getByRole("button", { name: "收合聊聊" }));
    expect(panel).toHaveAttribute("data-open", "false");

    rerender(<AiChatDock dock="desk" openRequestNonce={2} />);
    await waitFor(() => {
      expect(panel).toHaveAttribute("data-open", "true");
      expect(panel).toHaveAttribute("data-nonce", "2");
    });
  });

  it("catches lazy load failures locally, shows retry button, and recovers on retry", async () => {
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});
    shouldFailLoad = true;
    const user = userEvent.setup();
    render(<AiChatDock dock="desk" openRequestNonce={0} />);

    await user.click(screen.getByRole("button", { name: "聊聊" }));

    const retryBtn = await screen.findByRole("button", {
      name: "重試載入聊聊",
    });
    expect(retryBtn).toBeInTheDocument();

    shouldFailLoad = false;
    await user.click(retryBtn);

    const panel = await screen.findByTestId("mock-ai-stream");
    expect(panel).toHaveAttribute("data-open", "true");
    consoleError.mockRestore();
  });

  it("renders Chat label in English and switches live between en and zh-TW", async () => {
    await act(async () => {
      await i18n.changeLanguage("en");
    });
    render(<AiChatDock dock="desk" openRequestNonce={0} />);
    expect(screen.getByRole("button", { name: "Chat" })).toBeInTheDocument();

    await act(async () => {
      await i18n.changeLanguage("zh-TW");
    });
    expect(screen.getByRole("button", { name: "聊聊" })).toBeInTheDocument();
  });
});
