import type { MetricWithAttribution } from "web-vitals/attribution";

export type WebVitalMetricLike =
  | MetricWithAttribution
  | {
      name: string;
      value: number;
      rating: string;
      attribution?: object | null;
    };

function readStringProp(obj: object, key: string): string | undefined {
  const value = (obj as Record<string, unknown>)[key];
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

/**
 * Enable Web Vitals diagnostics in dev builds or when `?debug=vitals` is present.
 */
export function shouldEnableWebVitalsDebug(
  search: string,
  isDev: boolean,
): boolean {
  if (isDev) return true;
  try {
    return new URLSearchParams(search).get("debug") === "vitals";
  } catch {
    return false;
  }
}

/**
 * Format a Web Vital metric with optional attribution details without throwing
 * on missing or partial fields.
 */
export function formatWebVitalMetric(metric: WebVitalMetricLike): string {
  const formattedValue =
    metric.name === "CLS"
      ? metric.value.toFixed(3)
      : `${Math.round(metric.value)}ms`;
  const base = `[web-vitals] ${metric.name}: ${formattedValue} (${metric.rating})`;

  const attr = metric.attribution;
  if (!attr || typeof attr !== "object") return base;

  const details: string[] = [];
  const target =
    readStringProp(attr, "target") ??
    readStringProp(attr, "interactionTarget") ??
    readStringProp(attr, "largestShiftTarget");
  if (target) {
    details.push(`target=${target}`);
  }
  const url = readStringProp(attr, "url");
  if (url) {
    details.push(`url=${url}`);
  }

  return details.length > 0 ? `${base} | ${details.join(" | ")}` : base;
}

function reportMetric(metric: MetricWithAttribution): void {
  const line = formatWebVitalMetric(metric);
  if (metric.rating === "good") {
    console.info(line, metric);
  } else {
    console.warn(line, metric);
  }
}

/**
 * Lazily install Web Vitals attribution logging when enabled.
 * Returns immediately with zero network/runtime cost in production unless
 * `?debug=vitals` is present in the URL query string.
 */
export function installWebVitalsDebug(): void {
  if (typeof window === "undefined") return;
  if (
    !shouldEnableWebVitalsDebug(window.location.search, import.meta.env.DEV)
  ) {
    return;
  }

  void import("web-vitals/attribution")
    .then(({ onCLS, onFCP, onINP, onLCP, onTTFB }) => {
      try {
        onLCP(reportMetric);
        onINP(reportMetric);
        onCLS(reportMetric);
        onFCP(reportMetric);
        onTTFB(reportMetric);
      } catch {
        // Diagnostics must never interrupt app boot.
      }
    })
    .catch(() => {
      // Diagnostics must never interrupt app boot.
    });
}
