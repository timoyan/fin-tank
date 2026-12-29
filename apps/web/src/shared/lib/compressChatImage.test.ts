/** @vitest-environment jsdom */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  CHAT_IMAGE_HARD_MAX_BYTES,
  CHAT_IMAGE_MAX_EDGE,
  CHAT_IMAGE_TARGET_BYTES,
  compressChatImage,
  computeScaledSize,
  estimateDataUrlBytes,
} from "./compressChatImage";

function makeDataUrl(mime: string, byteLength: number): string {
  const b64Len = Math.ceil(byteLength / 3) * 4;
  return `data:${mime};base64,${"A".repeat(b64Len)}`;
}

describe("compressChatImage helpers", () => {
  it("scales proportionally so longest edge <= maxEdge and keeps small images unchanged", () => {
    expect(computeScaledSize(4000, 3000)).toEqual({
      width: CHAT_IMAGE_MAX_EDGE,
      height: 960,
    });
    expect(computeScaledSize(1500, 3000)).toEqual({
      width: 640,
      height: CHAT_IMAGE_MAX_EDGE,
    });
    expect(computeScaledSize(800, 600)).toEqual({ width: 800, height: 600 });
    expect(computeScaledSize(0, 600)).toEqual({ width: 0, height: 0 });
  });

  it("estimates decoded byte length from base64 data URI", () => {
    expect(estimateDataUrlBytes("data:image/png;base64,AQID")).toBe(3);
    expect(estimateDataUrlBytes("data:image/png;base64,AQI=")).toBe(2);
    expect(estimateDataUrlBytes("data:image/png;base64,AQ==")).toBe(1);
    expect(estimateDataUrlBytes("invalid")).toBe(0);
  });
});

describe("compressChatImage", () => {
  const originalCreateImageBitmap = globalThis.createImageBitmap;
  const mockBitmapClose = vi.fn();

  beforeEach(() => {
    mockBitmapClose.mockReset();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    globalThis.createImageBitmap = originalCreateImageBitmap;
  });

  function stubImageBitmap(width: number, height: number) {
    globalThis.createImageBitmap = vi.fn(async () => ({
      width,
      height,
      close: mockBitmapClose,
    })) as unknown as typeof createImageBitmap;
  }

  function stubCanvas(toDataURLImpl: (mime?: string, q?: number) => string) {
    const drawImage = vi.fn();
    const canvas = {
      width: 0,
      height: 0,
      getContext: vi.fn(() => ({ drawImage })),
      toDataURL: vi.fn(toDataURLImpl),
    };
    const origCreateElement = document.createElement.bind(document);
    vi.spyOn(document, "createElement").mockImplementation((tag: string) => {
      if (tag === "canvas") return canvas as unknown as HTMLElement;
      return origCreateElement(tag);
    });
    return { canvas, drawImage };
  }

  it("rejects unsupported MIME types and empty files with Traditional Chinese errors", async () => {
    await expect(
      compressChatImage(new Blob(["pdf"], { type: "application/pdf" })),
    ).rejects.toThrow("僅支援 JPEG、PNG 或 WebP 圖片");
    await expect(
      compressChatImage(new Blob(["gif"], { type: "image/gif" })),
    ).rejects.toThrow("僅支援 JPEG、PNG 或 WebP 圖片");
    await expect(
      compressChatImage(new Blob([], { type: "image/png" })),
    ).rejects.toThrow("圖片資料無效");
  });

  it("rejects corrupt/undecodable images", async () => {
    globalThis.createImageBitmap = vi.fn(async () => {
      throw new Error("decode failed");
    }) as unknown as typeof createImageBitmap;

    await expect(
      compressChatImage(new Blob(["bad"], { type: "image/jpeg" })),
    ).rejects.toThrow("無法讀取此圖片，請確認檔案未損壞");
  });

  it("requests EXIF orientation, scales to 1280px, and prefers webp under target size", async () => {
    stubImageBitmap(4032, 3024);
    const { canvas, drawImage } = stubCanvas((mime) =>
      makeDataUrl(mime ?? "image/webp", 120 * 1024),
    );

    const result = await compressChatImage(
      new Blob(["img"], { type: "image/jpeg" }),
    );
    expect(globalThis.createImageBitmap).toHaveBeenCalledWith(
      expect.any(Blob),
      { imageOrientation: "from-image" },
    );
    expect(canvas.width).toBe(1280);
    expect(canvas.height).toBe(960);
    expect(drawImage).toHaveBeenCalledTimes(1);
    expect(result.mimeType).toBe("image/webp");
    expect(result.bytes).toBeLessThanOrEqual(CHAT_IMAGE_TARGET_BYTES);
    expect(mockBitmapClose).toHaveBeenCalledTimes(1);
  });

  it("falls back to jpeg when browser does not support webp encoding", async () => {
    stubImageBitmap(1000, 800);
    stubCanvas((mime) => {
      if (mime === "image/webp") {
        // Browsers without WebP encoding silently return PNG
        return makeDataUrl("image/png", 200 * 1024);
      }
      return makeDataUrl("image/jpeg", 90 * 1024);
    });

    const result = await compressChatImage(
      new Blob(["img"], { type: "image/png" }),
    );
    expect(result.mimeType).toBe("image/jpeg");
    expect(result.width).toBe(1000);
    expect(result.height).toBe(800);
  });

  it("rejects when compressed image still exceeds 1.5 MiB hard cap", async () => {
    stubImageBitmap(2000, 1500);
    stubCanvas((mime) =>
      makeDataUrl(mime ?? "image/webp", CHAT_IMAGE_HARD_MAX_BYTES + 1024),
    );

    await expect(
      compressChatImage(new Blob(["huge"], { type: "image/jpeg" })),
    ).rejects.toThrow("圖片壓縮後仍超過 1.5 MB");
    expect(mockBitmapClose).toHaveBeenCalledTimes(1);
  });
});
