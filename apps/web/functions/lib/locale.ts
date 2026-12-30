/**
 * Backend Accept-Language resolver for Cloudflare Pages Functions.
 * Mirrors frontend `normalizeLocale()` rules without importing SPA modules.
 */

export type SupportedLocale = "en" | "zh-TW" | "ja" | "ko";

export const DEFAULT_LOCALE: SupportedLocale = "en";

function normalizeLocaleTag(raw: string): SupportedLocale | null {
  const tag = raw.trim().toLowerCase().replace(/_/g, "-");
  if (!tag) return null;

  if (tag === "en" || tag.startsWith("en-")) {
    return "en";
  }

  if (
    tag === "zh-tw" ||
    tag === "zh-hant" ||
    tag.startsWith("zh-hant-") ||
    tag === "zh-hk" ||
    tag === "zh-mo"
  ) {
    return "zh-TW";
  }

  if (tag === "ja" || tag.startsWith("ja-")) {
    return "ja";
  }

  if (tag === "ko" || tag.startsWith("ko-")) {
    return "ko";
  }

  return null;
}

/**
 * Parse a quality-weighted `Accept-Language` header into a supported locale.
 * Entries with `q <= 0` or invalid `q` are ignored. Ties preserve header order.
 * Returns `DEFAULT_LOCALE` (`"en"`) when missing or unsupported.
 */
export function parseAcceptLanguage(
  header: string | null | undefined,
): SupportedLocale {
  if (!header || typeof header !== "string") return DEFAULT_LOCALE;

  const candidates: Array<{ tag: string; q: number; index: number }> = [];
  const parts = header.split(",");
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i].trim();
    if (!part) continue;

    const segments = part.split(";");
    const tag = segments[0]?.trim() ?? "";
    if (!tag) continue;

    let q = 1;
    let invalidQ = false;
    for (let j = 1; j < segments.length; j++) {
      const param = segments[j].trim();
      const match = /^q\s*=\s*(.*)$/i.exec(param);
      if (!match) continue;
      const rawQ = match[1].trim();
      if (!rawQ) {
        invalidQ = true;
        continue;
      }
      const parsed = Number(rawQ);
      if (!Number.isFinite(parsed) || parsed < 0 || parsed > 1) {
        invalidQ = true;
      } else {
        q = parsed;
      }
    }

    if (invalidQ || q <= 0) continue;
    candidates.push({ tag, q, index: i });
  }

  candidates.sort((a, b) => b.q - a.q || a.index - b.index);

  for (const candidate of candidates) {
    const normalized = normalizeLocaleTag(candidate.tag);
    if (normalized) return normalized;
  }

  return DEFAULT_LOCALE;
}

/** Resolve the preferred supported locale from an HTTP `Request`. */
export function resolveRequestLocale(request: Request): SupportedLocale {
  return parseAcceptLanguage(request.headers.get("Accept-Language"));
}
