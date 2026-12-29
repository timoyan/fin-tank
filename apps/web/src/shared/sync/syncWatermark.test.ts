import { describe, expect, it } from "vitest";
import {
  SYNC_WATERMARK_FUTURE_SKEW_MS,
  saneSyncWatermark,
} from "./syncWatermark";

describe("saneSyncWatermark", () => {
  const now = 1_700_000_000_000;

  it("keeps a normal watermark", () => {
    expect(saneSyncWatermark(now - 1000, now)).toBe(now - 1000);
  });

  it("keeps a stamp inside the future skew", () => {
    expect(saneSyncWatermark(now + SYNC_WATERMARK_FUTURE_SKEW_MS, now)).toBe(
      now + SYNC_WATERMARK_FUTURE_SKEW_MS,
    );
  });

  it("resets a far-future watermark so new writes are not stuck", () => {
    expect(
      saneSyncWatermark(now + SYNC_WATERMARK_FUTURE_SKEW_MS + 1, now),
    ).toBe(0);
  });

  it("treats junk as unset", () => {
    expect(saneSyncWatermark("nope", now)).toBe(0);
    expect(saneSyncWatermark(-1, now)).toBe(0);
  });
});
