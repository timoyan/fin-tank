/** @vitest-environment node */
import { describe, expect, it } from "vitest";
import {
  buildChatUserContent,
  CHAT_IMAGE_ALLOWED_MIMES,
  CHAT_IMAGE_MAX_BYTES,
  chatLooksLikeImageFollowupConfirm,
  DEFAULT_IMAGE_PROMPT,
  defaultImagePromptForLocale,
  parseChatImage,
  stripImageDataUrlsForFollowup,
} from "./chatImage";

const ONE_PIXEL_PNG =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";

describe("chatImage", () => {
  it("exposes allowlisted MIME types and 1.5 MiB cap", () => {
    expect(CHAT_IMAGE_ALLOWED_MIMES).toEqual([
      "image/jpeg",
      "image/png",
      "image/webp",
    ]);
    expect(CHAT_IMAGE_MAX_BYTES).toBe(1_572_864);
  });

  it("returns null image when image field is omitted or null", () => {
    expect(parseChatImage({})).toEqual({ ok: true, image: null });
    expect(parseChatImage({ image: null })).toEqual({ ok: true, image: null });
    expect(parseChatImage({ image: undefined })).toEqual({
      ok: true,
      image: null,
    });
    expect(parseChatImage(null)).toEqual({ ok: true, image: null });
  });

  it("accepts valid JPEG, PNG, and WebP base64 data URIs and strips whitespace", () => {
    const res = parseChatImage({
      image: {
        dataUrl: `  data:image/png;base64,${ONE_PIXEL_PNG.slice(0, 12)}\n${ONE_PIXEL_PNG.slice(12)}  `,
      },
    });
    expect(res.ok).toBe(true);
    if (!res.ok || !res.image) return;
    expect(res.image.mimeType).toBe("image/png");
    expect(res.image.bytes).toBeGreaterThan(0);
    expect(res.image.dataUrl).toBe(`data:image/png;base64,${ONE_PIXEL_PNG}`);

    const webp = parseChatImage({
      image: { dataUrl: "data:image/webp;base64,UklGRh4AAABXRUJQVlA4" },
    });
    expect(webp.ok).toBe(true);
    if (webp.ok && webp.image) {
      expect(webp.image.mimeType).toBe("image/webp");
    }

    const jpeg = parseChatImage({
      image: { dataUrl: "data:image/jpeg;base64,/9j/4AAQ" },
    });
    expect(jpeg.ok).toBe(true);
    if (jpeg.ok && jpeg.image) {
      expect(jpeg.image.mimeType).toBe("image/jpeg");
    }
  });

  it("rejects malformed image objects and non-data URIs", () => {
    expect(parseChatImage({ image: "not-an-object" })).toEqual({
      ok: false,
      error: "圖片格式無效",
    });
    expect(parseChatImage({ image: {} })).toEqual({
      ok: false,
      error: "圖片格式無效",
    });
    expect(
      parseChatImage({ image: { dataUrl: "https://example.com/a.png" } }),
    ).toEqual({
      ok: false,
      error: "圖片格式無效",
    });
  });

  it("rejects unsupported MIME types", () => {
    for (const mime of ["image/gif", "image/svg+xml", "application/pdf"]) {
      expect(
        parseChatImage({ image: { dataUrl: `data:${mime};base64,AAAA` } }),
      ).toEqual({
        ok: false,
        error: "僅支援 JPEG、PNG 或 WebP 圖片",
      });
    }
  });

  it("rejects empty or invalid base64 payloads", () => {
    expect(
      parseChatImage({ image: { dataUrl: "data:image/png;base64," } }),
    ).toEqual({
      ok: false,
      error: "圖片資料無效",
    });
    expect(
      parseChatImage({ image: { dataUrl: "data:image/png;base64,ABC" } }),
    ).toEqual({
      ok: false,
      error: "圖片資料無效",
    });
    expect(
      parseChatImage({ image: { dataUrl: "data:image/png;base64,!!!!" } }),
    ).toEqual({
      ok: false,
      error: "圖片資料無效",
    });
  });

  it("accepts exact 1.5 MiB decoded payload and rejects 1.5 MiB + 1 byte", () => {
    const exactBase64Len = (CHAT_IMAGE_MAX_BYTES / 3) * 4;
    const exact = "A".repeat(exactBase64Len);
    const okRes = parseChatImage({
      image: { dataUrl: `data:image/jpeg;base64,${exact}` },
    });
    expect(okRes.ok).toBe(true);
    if (okRes.ok && okRes.image) {
      expect(okRes.image.bytes).toBe(CHAT_IMAGE_MAX_BYTES);
    }

    const over = `${exact}AQ==`; // +1 byte
    const errRes = parseChatImage({
      image: { dataUrl: `data:image/jpeg;base64,${over}` },
    });
    expect(errRes).toEqual({
      ok: false,
      error: "圖片超過大小上限（1.5 MB），請壓縮後重試",
    });
  });

  it("builds plain string for text-only and multimodal array when image is present", () => {
    expect(buildChatUserContent("本月支出？", null)).toBe("本月支出？");

    const img = {
      dataUrl: `data:image/png;base64,${ONE_PIXEL_PNG}`,
      mimeType: "image/png" as const,
      bytes: 68,
    };
    expect(buildChatUserContent("這張多少錢？", img)).toEqual([
      { type: "text", text: "這張多少錢？" },
      { type: "image_url", image_url: { url: img.dataUrl } },
    ]);
    expect(buildChatUserContent("   ", img)).toEqual([
      { type: "text", text: DEFAULT_IMAGE_PROMPT },
      { type: "image_url", image_url: { url: img.dataUrl } },
    ]);
    expect(buildChatUserContent("   ", img, "en")).toEqual([
      { type: "text", text: defaultImagePromptForLocale("en") },
      { type: "image_url", image_url: { url: img.dataUrl } },
    ]);
    expect(defaultImagePromptForLocale("ja")).toContain("要約");
    expect(defaultImagePromptForLocale("ko")).toContain("요약");
  });

  it("strips image_url data URLs from follow-up messages without mutating originals", () => {
    const dataUrl = `data:image/png;base64,${ONE_PIXEL_PNG}`;
    const original: Record<string, unknown>[] = [
      { role: "system", content: "sys" },
      {
        role: "user",
        content: [
          { type: "text", text: "Receipt" },
          { type: "image_url", image_url: { url: dataUrl } },
        ],
      },
    ];
    const stripped = stripImageDataUrlsForFollowup(original);
    expect(JSON.stringify(stripped)).not.toContain("data:image/");
    expect(stripped[1]).toEqual({
      role: "user",
      content: [
        { type: "text", text: "Receipt" },
        { type: "text", text: "[image already processed in round 1]" },
      ],
    });
    expect(JSON.stringify(original)).toContain(dataUrl);
  });

  it("matches short affirmative follow-ups after image summaries and rejects negatives/questions", () => {
    const positives = [
      "要",
      "好",
      "好啊",
      "好的",
      "可以",
      "行",
      "ok",
      "OK!",
      "yes",
      "麻煩",
      "幫我記",
      "幫我建",
      "建立草稿",
      "開草稿",
      "記吧",
      "記一下",
      "記這筆",
      "  好的。  ",
      "sure",
      "go ahead",
      "please",
      "record it",
      "create draft",
      "log it",
      "save it",
      "はい",
      "お願いします",
      "記録して",
      "下書き作成",
      "네",
      "좋아요",
      "기록해줘",
      "초안 만들어줘",
      "오케이",
    ];
    for (const msg of positives) {
      expect(chatLooksLikeImageFollowupConfirm(msg), msg).toBe(true);
    }

    const negatives = [
      "",
      "   ",
      "對",
      "對啊",
      "是",
      "是的",
      "不要",
      "不用",
      "不好",
      "不可以",
      "這筆是多少錢？",
      "要嗎？",
      "ok?",
      "好的，順便查本月支出",
    ];
    for (const msg of negatives) {
      expect(chatLooksLikeImageFollowupConfirm(msg), msg).toBe(false);
    }
  });
});
