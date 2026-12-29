import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ChatComposer, type PendingChatImage } from "./ChatComposer";

const compressMock = vi.hoisted(() => vi.fn());

vi.mock("@/shared/lib/compressChatImage", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/shared/lib/compressChatImage")>()),
  compressChatImage: compressMock,
}));

const sampleCompressed = {
  dataUrl: "data:image/webp;base64,UklGRh4AAABXRUJQ",
  mimeType: "image/webp" as const,
  bytes: 1234,
  width: 800,
  height: 600,
};

function Harness({
  busy = false,
  dock = "desk",
  resetNonce = 0,
  onSend = vi.fn(),
  onStop = vi.fn(),
  initialText = "",
}: {
  busy?: boolean;
  dock?: "desk" | "phone";
  resetNonce?: number;
  onSend?: (payload: { text: string; image: PendingChatImage | null }) => void;
  onStop?: () => void;
  initialText?: string;
}) {
  const [text, setText] = useState(initialText);
  return (
    <ChatComposer
      text={text}
      onTextChange={setText}
      busy={busy}
      dock={dock}
      resetNonce={resetNonce}
      onSend={(payload) => {
        onSend(payload);
        setText("");
      }}
      onStop={onStop}
    />
  );
}

beforeEach(() => {
  compressMock.mockReset();
  compressMock.mockResolvedValue(sampleCompressed);
});

afterEach(() => {
  cleanup();
});

describe("ChatComposer (157-chat-image-analysis)", () => {
  it("disables send when both text and image are empty, enables when image-only or text-only", async () => {
    const onSend = vi.fn();
    render(<Harness onSend={onSend} />);
    const sendBtn = screen.getByRole("button", { name: "送出" });
    expect(sendBtn).toBeDisabled();

    const fileInput = screen.getByLabelText("選擇圖片檔案");
    const file = new File(["img"], "receipt.jpg", { type: "image/jpeg" });
    fireEvent.change(fileInput, { target: { files: [file] } });

    await waitFor(() => {
      expect(screen.getByAltText("待送出圖片預覽")).toBeInTheDocument();
    });
    expect(sendBtn).toBeEnabled();

    fireEvent.click(sendBtn);
    expect(onSend).toHaveBeenCalledTimes(1);
    expect(onSend).toHaveBeenCalledWith({
      text: "",
      image: { ...sampleCompressed, name: "receipt.jpg" },
    });
    expect(screen.queryByAltText("待送出圖片預覽")).toBeNull();
    expect(sendBtn).toBeDisabled();
  });

  it("supports clipboard paste and replaces existing image", async () => {
    compressMock
      .mockResolvedValueOnce({
        ...sampleCompressed,
        dataUrl: "data:image/webp;base64,FIRST",
      })
      .mockResolvedValueOnce({
        ...sampleCompressed,
        dataUrl: "data:image/webp;base64,SECOND",
      });

    render(<Harness />);
    const input = screen.getByLabelText("要送給模型的句子");
    const first = new File(["1"], "first.png", { type: "image/png" });
    const second = new File(["2"], "second.webp", { type: "image/webp" });

    fireEvent.paste(input, {
      clipboardData: {
        items: [{ kind: "file", type: "image/png", getAsFile: () => first }],
        files: [first],
      },
    });
    await waitFor(() => {
      expect(screen.getByAltText("待送出圖片預覽")).toHaveAttribute(
        "src",
        "data:image/webp;base64,FIRST",
      );
    });

    fireEvent.paste(input, {
      clipboardData: {
        items: [{ kind: "file", type: "image/webp", getAsFile: () => second }],
        files: [second],
      },
    });
    await waitFor(() => {
      expect(screen.getByAltText("待送出圖片預覽")).toHaveAttribute(
        "src",
        "data:image/webp;base64,SECOND",
      );
    });
    expect(screen.getByText("second.webp")).toBeInTheDocument();
  });

  it("supports drag-and-drop with multi-file notice taking the first image", async () => {
    render(<Harness />);
    const form = screen.getByLabelText("要送給模型的句子").closest("form");
    expect(form).toBeTruthy();
    const pdf = new File(["pdf"], "doc.pdf", { type: "application/pdf" });
    const img1 = new File(["1"], "one.jpg", { type: "image/jpeg" });
    const img2 = new File(["2"], "two.jpg", { type: "image/jpeg" });

    fireEvent.drop(form as HTMLFormElement, {
      dataTransfer: { files: [pdf, img1, img2] },
    });

    await waitFor(() => {
      expect(screen.getByAltText("待送出圖片預覽")).toBeInTheDocument();
    });
    expect(compressMock).toHaveBeenCalledWith(img1);
    expect(
      screen.getByText("單次限附一張圖片，已選取第一張"),
    ).toBeInTheDocument();
  });

  it("removes preview on remove click and clears preview when resetNonce increments", async () => {
    const view = render(<Harness resetNonce={0} />);
    const fileInput = screen.getByLabelText("選擇圖片檔案");
    fireEvent.change(fileInput, {
      target: {
        files: [new File(["img"], "r1.png", { type: "image/png" })],
      },
    });
    await waitFor(() => {
      expect(screen.getByAltText("待送出圖片預覽")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: "移除圖片" }));
    expect(screen.queryByAltText("待送出圖片預覽")).toBeNull();

    fireEvent.change(fileInput, {
      target: {
        files: [new File(["img2"], "r2.png", { type: "image/png" })],
      },
    });
    await waitFor(() => {
      expect(screen.getByText("r2.png")).toBeInTheDocument();
    });

    view.rerender(<Harness resetNonce={1} />);
    expect(screen.queryByAltText("待送出圖片預覽")).toBeNull();
  });

  it("rejects unsupported files and surfaces compression errors without calling onSend", async () => {
    const onSend = vi.fn();
    render(<Harness onSend={onSend} />);
    const fileInput = screen.getByLabelText("選擇圖片檔案");

    fireEvent.change(fileInput, {
      target: {
        files: [new File(["pdf"], "bill.pdf", { type: "application/pdf" })],
      },
    });
    expect(screen.getByRole("alert")).toHaveTextContent(
      "僅支援 JPEG、PNG 或 WebP 圖片",
    );
    expect(compressMock).not.toHaveBeenCalled();

    compressMock.mockRejectedValueOnce(
      new Error("無法讀取此圖片，請確認檔案未損壞"),
    );
    fireEvent.change(fileInput, {
      target: {
        files: [new File(["bad"], "bad.jpg", { type: "image/jpeg" })],
      },
    });
    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(
        "無法讀取此圖片，請確認檔案未損壞",
      );
    });
    expect(onSend).not.toHaveBeenCalled();
  });

  it("enforces --ft-touch-min on phone dock and locks controls while busy", async () => {
    const view = render(<Harness dock="phone" busy={false} />);
    const attachBtn = screen.getByRole("button", { name: "附加圖片" });
    expect(attachBtn.style.minHeight).toBe("var(--ft-touch-min)");
    expect(attachBtn.style.minWidth).toBe("var(--ft-touch-min)");

    const fileInput = screen.getByLabelText("選擇圖片檔案");
    fireEvent.change(fileInput, {
      target: {
        files: [new File(["img"], "p.jpg", { type: "image/jpeg" })],
      },
    });
    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "移除圖片" }),
      ).toBeInTheDocument();
    });
    const removeBtn = screen.getByRole("button", { name: "移除圖片" });
    expect(removeBtn.style.minHeight).toBe("var(--ft-touch-min)");
    expect(removeBtn.style.minWidth).toBe("var(--ft-touch-min)");

    view.rerender(<Harness dock="phone" busy={true} />);
    expect(screen.getByRole("button", { name: "附加圖片" })).toBeDisabled();
    expect(screen.getByLabelText("選擇圖片檔案")).toBeDisabled();
    expect(screen.getByRole("button", { name: "送出" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "停止" })).toBeEnabled();
  });

  it("ignores a late-resolving compression when resetNonce increments mid-flight", async () => {
    let resolveCompress: ((val: typeof sampleCompressed) => void) | undefined;
    compressMock.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveCompress = resolve;
        }),
    );

    const view = render(<Harness resetNonce={0} />);
    const fileInput = screen.getByLabelText("選擇圖片檔案");
    expect(fileInput).toHaveAttribute("tabindex", "-1");

    fireEvent.change(fileInput, {
      target: {
        files: [new File(["img"], "slow.jpg", { type: "image/jpeg" })],
      },
    });
    expect(screen.getByText("圖片處理中…")).toBeInTheDocument();

    view.rerender(<Harness resetNonce={1} />);
    expect(screen.queryByText("圖片處理中…")).toBeNull();

    resolveCompress?.(sampleCompressed);
    await Promise.resolve();
    await Promise.resolve();
    expect(screen.queryByAltText("待送出圖片預覽")).toBeNull();
  });

  it("always prevents default on dragover even while busy and sets dropEffect", () => {
    render(<Harness busy={true} />);
    const form = screen.getByLabelText("要送給模型的句子").closest("form");
    expect(form).toBeTruthy();

    const dataTransfer = { dropEffect: "copy" };
    const event = new Event("dragover", { bubbles: true, cancelable: true });
    Object.defineProperty(event, "dataTransfer", { value: dataTransfer });
    const notCanceled = (form as HTMLFormElement).dispatchEvent(event);

    expect(notCanceled).toBe(false);
    expect(dataTransfer.dropEffect).toBe("none");
  });
});
