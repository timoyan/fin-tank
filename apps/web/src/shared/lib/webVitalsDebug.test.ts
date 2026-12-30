// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  formatWebVitalMetric,
  installWebVitalsDebug,
  shouldEnableWebVitalsDebug,
  type WebVitalMetricLike,
} from "@/shared/lib/webVitalsDebug";

const mocks = vi.hoisted(() => ({
  onCLS: vi.fn(),
  onFCP: vi.fn(),
  onINP: vi.fn(),
  onLCP: vi.fn(),
  onTTFB: vi.fn(),
}));

vi.mock("web-vitals/attribution", () => mocks);

function setLocationSearch(search: string) {
  window.history.replaceState(null, "", `/${search}`);
}

describe("shouldEnableWebVitalsDebug", () => {
  it("returns true in dev regardless of query string", () => {
    expect(shouldEnableWebVitalsDebug("", true)).toBe(true);
    expect(shouldEnableWebVitalsDebug("?debug=other", true)).toBe(true);
  });

  it("returns true in prod only when debug=vitals is present", () => {
    expect(shouldEnableWebVitalsDebug("", false)).toBe(false);
    expect(shouldEnableWebVitalsDebug("?foo=bar", false)).toBe(false);
    expect(shouldEnableWebVitalsDebug("?debug=1", false)).toBe(false);
    expect(shouldEnableWebVitalsDebug("?debug=vitals", false)).toBe(true);
    expect(shouldEnableWebVitalsDebug("?foo=1&debug=vitals&bar=2", false)).toBe(
      true,
    );
  });
});

describe("formatWebVitalMetric", () => {
  it("formats good metrics without attribution", () => {
    const metric: WebVitalMetricLike = {
      name: "LCP",
      value: 1450.4,
      rating: "good",
    };
    expect(formatWebVitalMetric(metric)).toBe(
      "[web-vitals] LCP: 1450ms (good)",
    );
  });

  it("formats CLS with 3 decimal places and attribution target", () => {
    const metric: WebVitalMetricLike = {
      name: "CLS",
      value: 0.1234,
      rating: "needs-improvement",
      attribution: {
        largestShiftTarget: "div.hero-banner",
      },
    };
    expect(formatWebVitalMetric(metric)).toBe(
      "[web-vitals] CLS: 0.123 (needs-improvement) | target=div.hero-banner",
    );
  });

  it("extracts target and url attribution safely", () => {
    const metric: WebVitalMetricLike = {
      name: "LCP",
      value: 4200,
      rating: "poor",
      attribution: {
        target: "img.logo",
        url: "https://example.com/logo.png",
      },
    };
    expect(formatWebVitalMetric(metric)).toBe(
      "[web-vitals] LCP: 4200ms (poor) | target=img.logo | url=https://example.com/logo.png",
    );
  });

  it("handles INP interactionTarget and empty/missing attribution fields", () => {
    expect(
      formatWebVitalMetric({
        name: "INP",
        value: 250,
        rating: "needs-improvement",
        attribution: { interactionTarget: "button.submit", url: "   " },
      }),
    ).toBe(
      "[web-vitals] INP: 250ms (needs-improvement) | target=button.submit",
    );

    expect(
      formatWebVitalMetric({
        name: "TTFB",
        value: 300,
        rating: "good",
        attribution: null,
      }),
    ).toBe("[web-vitals] TTFB: 300ms (good)");
  });
});

describe("installWebVitalsDebug", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setLocationSearch("");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("does not import or register metrics when disabled in prod", async () => {
    vi.stubEnv("DEV", false);
    setLocationSearch("");

    installWebVitalsDebug();
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(mocks.onLCP).not.toHaveBeenCalled();
    expect(mocks.onINP).not.toHaveBeenCalled();
    expect(mocks.onCLS).not.toHaveBeenCalled();
    expect(mocks.onFCP).not.toHaveBeenCalled();
    expect(mocks.onTTFB).not.toHaveBeenCalled();
  });

  it("registers all 5 metrics in DEV mode without ?debug=vitals", async () => {
    vi.stubEnv("DEV", true);
    setLocationSearch("");

    installWebVitalsDebug();
    await vi.waitFor(() => {
      expect(mocks.onLCP).toHaveBeenCalledTimes(1);
    });

    expect(mocks.onINP).toHaveBeenCalledTimes(1);
    expect(mocks.onCLS).toHaveBeenCalledTimes(1);
    expect(mocks.onFCP).toHaveBeenCalledTimes(1);
    expect(mocks.onTTFB).toHaveBeenCalledTimes(1);
  });

  it("fails silently if web-vitals subscription throws", async () => {
    vi.stubEnv("DEV", false);
    setLocationSearch("?debug=vitals");
    mocks.onLCP.mockImplementationOnce(() => {
      throw new Error("boom");
    });

    expect(() => installWebVitalsDebug()).not.toThrow();
    await vi.waitFor(() => {
      expect(mocks.onLCP).toHaveBeenCalledTimes(1);
    });
  });

  it("fails silently when dynamic import rejects", async () => {
    vi.stubEnv("DEV", false);
    setLocationSearch("?debug=vitals");
    vi.resetModules();
    vi.doMock("web-vitals/attribution", () =>
      Promise.reject(new Error("chunk load failed")),
    );

    try {
      const { installWebVitalsDebug: isolatedInstall } = await import(
        "@/shared/lib/webVitalsDebug"
      );
      expect(() => isolatedInstall()).not.toThrow();
      await new Promise((resolve) => setTimeout(resolve, 0));
    } finally {
      vi.doMock("web-vitals/attribution", () => mocks);
      vi.resetModules();
    }
  });

  it("registers all 5 metrics when ?debug=vitals is set and logs by rating", async () => {
    vi.stubEnv("DEV", false);
    setLocationSearch("?debug=vitals");

    const infoSpy = vi.spyOn(console, "info").mockImplementation(() => {});
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});

    installWebVitalsDebug();
    await vi.waitFor(() => {
      expect(mocks.onLCP).toHaveBeenCalledTimes(1);
    });

    expect(mocks.onINP).toHaveBeenCalledTimes(1);
    expect(mocks.onCLS).toHaveBeenCalledTimes(1);
    expect(mocks.onFCP).toHaveBeenCalledTimes(1);
    expect(mocks.onTTFB).toHaveBeenCalledTimes(1);

    const onLcpCb = mocks.onLCP.mock.calls[0]?.[0] as (
      m: WebVitalMetricLike,
    ) => void;
    const goodMetric: WebVitalMetricLike = {
      name: "LCP",
      value: 1200,
      rating: "good",
    };
    const poorMetric: WebVitalMetricLike = {
      name: "LCP",
      value: 4500,
      rating: "poor",
      attribution: { target: "main" },
    };

    onLcpCb(goodMetric);
    expect(infoSpy).toHaveBeenCalledWith(
      "[web-vitals] LCP: 1200ms (good)",
      goodMetric,
    );

    onLcpCb(poorMetric);
    expect(warnSpy).toHaveBeenCalledWith(
      "[web-vitals] LCP: 4500ms (poor) | target=main",
      poorMetric,
    );
  });
});
