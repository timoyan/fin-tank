export type SupportedLocale = "en" | "zh-TW" | "ja" | "ko";
export type LocalePreference = "system" | SupportedLocale;
export type I18nNamespace =
  | "common"
  | "auth"
  | "shell"
  | "dashboard"
  | "ledger"
  | "tanks"
  | "report"
  | "portfolio"
  | "loans"
  | "schedules"
  | "retirement"
  | "tools"
  | "share"
  | "portfolioBooks"
  | "chat"
  | "oauth";

export const SUPPORTED_LOCALES: readonly SupportedLocale[] = [
  "en",
  "zh-TW",
  "ja",
  "ko",
] as const;

export const I18N_NAMESPACES: readonly I18nNamespace[] = [
  "common",
  "auth",
  "shell",
  "dashboard",
  "ledger",
  "tanks",
  "report",
  "portfolio",
  "loans",
  "schedules",
  "retirement",
  "tools",
  "share",
  "portfolioBooks",
  "chat",
  "oauth",
] as const;

export const DEFAULT_LOCALE: SupportedLocale = "en";
export const DEFAULT_NAMESPACE: I18nNamespace = "common";
export const LOCALE_STORAGE_KEY = "ft-locale" as const;

export const LOCALE_LABELS: Record<SupportedLocale, string> = {
  en: "English",
  "zh-TW": "繁體中文",
  ja: "日本語",
  ko: "한국어",
};

/**
 * Normalize a BCP-47 language tag to a supported locale, or `null` if unsupported.
 * - `zh-TW`, `zh-Hant`, `zh-Hant-*`, `zh-HK`, `zh-MO` → `"zh-TW"`
 * - `en`, `en-*` → `"en"`
 * - `ja`, `ja-*` → `"ja"`
 * - `ko`, `ko-*` → `"ko"`
 */
export function normalizeLocale(
  raw: string | null | undefined,
): SupportedLocale | null {
  if (!raw || typeof raw !== "string") return null;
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

export function safeReadStoredLocale(): string | null {
  try {
    if (typeof window === "undefined" || !window.localStorage) return null;
    return window.localStorage.getItem(LOCALE_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function safeWriteStoredLocale(locale: SupportedLocale): void {
  try {
    if (typeof window === "undefined" || !window.localStorage) return;
    window.localStorage.setItem(LOCALE_STORAGE_KEY, locale);
  } catch {
    // Ignore storage quota / privacy-mode errors
  }
}

export function safeClearStoredLocale(): void {
  try {
    if (typeof window === "undefined" || !window.localStorage) return;
    window.localStorage.removeItem(LOCALE_STORAGE_KEY);
  } catch {
    // Ignore storage quota / privacy-mode errors
  }
}

export function getLocalePreference(): LocalePreference {
  const stored = normalizeLocale(safeReadStoredLocale());
  return stored ?? "system";
}

function readNavigatorLanguages(): readonly string[] {
  if (typeof navigator === "undefined") return [];
  if (Array.isArray(navigator.languages) && navigator.languages.length > 0) {
    return navigator.languages;
  }
  return navigator.language ? [navigator.language] : [];
}

/**
 * Detect the browser's preferred supported locale from `navigator.languages` /
 * `navigator.language`, falling back to `DEFAULT_LOCALE`.
 */
export function detectBrowserLocale(
  navigatorLanguages?: readonly string[],
): SupportedLocale {
  const navTags = navigatorLanguages ?? readNavigatorLanguages();
  for (const tag of navTags) {
    const normalized = normalizeLocale(tag);
    if (normalized) return normalized;
  }
  return DEFAULT_LOCALE;
}

/**
 * Detect initial locale using priority order:
 * 1. Stored preference (`localStorage["ft-locale"]`)
 * 2. Browser languages (`navigator.languages` / `navigator.language`)
 * 3. `DEFAULT_LOCALE` (`"en"`)
 */
export function detectInitialLocale(opts?: {
  stored?: string | null;
  navigatorLanguages?: readonly string[];
}): SupportedLocale {
  const storedRaw =
    opts?.stored !== undefined ? opts.stored : safeReadStoredLocale();
  const fromStorage = normalizeLocale(storedRaw);
  if (fromStorage) return fromStorage;

  return detectBrowserLocale(opts?.navigatorLanguages);
}
