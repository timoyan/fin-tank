import i18next, { type BackendModule, type ReadCallback } from "i18next";
import { initReactI18next } from "react-i18next";
import {
  DEFAULT_LOCALE,
  DEFAULT_NAMESPACE,
  detectBrowserLocale,
  detectInitialLocale,
  getLocalePreference,
  I18N_NAMESPACES,
  type I18nNamespace,
  type LocalePreference,
  normalizeLocale,
  type SupportedLocale,
  safeClearStoredLocale,
  safeWriteStoredLocale,
} from "./config";

type CatalogModule = { default: Record<string, unknown> };
type CatalogLoader = () => Promise<CatalogModule>;

/**
 * Explicit Vite dynamic import map so every `(locale, namespace)` catalog is
 * emitted as its own hashed JS chunk and loaded strictly on demand.
 */
const CATALOG_LOADERS: Record<
  SupportedLocale,
  Record<I18nNamespace, CatalogLoader>
> = {
  en: {
    common: () => import("./locales/en/common.json"),
    auth: () => import("./locales/en/auth.json"),
    shell: () => import("./locales/en/shell.json"),
    dashboard: () => import("./locales/en/dashboard.json"),
    ledger: () => import("./locales/en/ledger.json"),
    tanks: () => import("./locales/en/tanks.json"),
    report: () => import("./locales/en/report.json"),
    portfolio: () => import("./locales/en/portfolio.json"),
    loans: () => import("./locales/en/loans.json"),
    schedules: () => import("./locales/en/schedules.json"),
    retirement: () => import("./locales/en/retirement.json"),
    tools: () => import("./locales/en/tools.json"),
    share: () => import("./locales/en/share.json"),
    portfolioBooks: () => import("./locales/en/portfolioBooks.json"),
    chat: () => import("./locales/en/chat.json"),
    oauth: () => import("./locales/en/oauth.json"),
  },
  "zh-TW": {
    common: () => import("./locales/zh-TW/common.json"),
    auth: () => import("./locales/zh-TW/auth.json"),
    shell: () => import("./locales/zh-TW/shell.json"),
    dashboard: () => import("./locales/zh-TW/dashboard.json"),
    ledger: () => import("./locales/zh-TW/ledger.json"),
    tanks: () => import("./locales/zh-TW/tanks.json"),
    report: () => import("./locales/zh-TW/report.json"),
    portfolio: () => import("./locales/zh-TW/portfolio.json"),
    loans: () => import("./locales/zh-TW/loans.json"),
    schedules: () => import("./locales/zh-TW/schedules.json"),
    retirement: () => import("./locales/zh-TW/retirement.json"),
    tools: () => import("./locales/zh-TW/tools.json"),
    share: () => import("./locales/zh-TW/share.json"),
    portfolioBooks: () => import("./locales/zh-TW/portfolioBooks.json"),
    chat: () => import("./locales/zh-TW/chat.json"),
    oauth: () => import("./locales/zh-TW/oauth.json"),
  },
  ja: {
    common: () => import("./locales/ja/common.json"),
    auth: () => import("./locales/ja/auth.json"),
    shell: () => import("./locales/ja/shell.json"),
    dashboard: () => import("./locales/ja/dashboard.json"),
    ledger: () => import("./locales/ja/ledger.json"),
    tanks: () => import("./locales/ja/tanks.json"),
    report: () => import("./locales/ja/report.json"),
    portfolio: () => import("./locales/ja/portfolio.json"),
    loans: () => import("./locales/ja/loans.json"),
    schedules: () => import("./locales/ja/schedules.json"),
    retirement: () => import("./locales/ja/retirement.json"),
    tools: () => import("./locales/ja/tools.json"),
    share: () => import("./locales/ja/share.json"),
    portfolioBooks: () => import("./locales/ja/portfolioBooks.json"),
    chat: () => import("./locales/ja/chat.json"),
    oauth: () => import("./locales/ja/oauth.json"),
  },
  ko: {
    common: () => import("./locales/ko/common.json"),
    auth: () => import("./locales/ko/auth.json"),
    shell: () => import("./locales/ko/shell.json"),
    dashboard: () => import("./locales/ko/dashboard.json"),
    ledger: () => import("./locales/ko/ledger.json"),
    tanks: () => import("./locales/ko/tanks.json"),
    report: () => import("./locales/ko/report.json"),
    portfolio: () => import("./locales/ko/portfolio.json"),
    loans: () => import("./locales/ko/loans.json"),
    schedules: () => import("./locales/ko/schedules.json"),
    retirement: () => import("./locales/ko/retirement.json"),
    tools: () => import("./locales/ko/tools.json"),
    share: () => import("./locales/ko/share.json"),
    portfolioBooks: () => import("./locales/ko/portfolioBooks.json"),
    chat: () => import("./locales/ko/chat.json"),
    oauth: () => import("./locales/ko/oauth.json"),
  },
};

function isNamespace(ns: string): ns is I18nNamespace {
  return (I18N_NAMESPACES as readonly string[]).includes(ns);
}

function loadCatalog(
  locale: SupportedLocale,
  namespace: I18nNamespace,
): Promise<Record<string, unknown>> {
  const loader = CATALOG_LOADERS[locale]?.[namespace];
  if (!loader) {
    return Promise.reject(
      new Error(`Missing i18n catalog loader for ${locale}/${namespace}`),
    );
  }
  return loader().then(
    (mod) => mod.default ?? (mod as Record<string, unknown>),
  );
}

const dynamicImportBackend: BackendModule = {
  type: "backend",
  init() {},
  read(language: string, namespace: string, callback: ReadCallback) {
    const locale = normalizeLocale(language);
    if (!locale || !isNamespace(namespace)) {
      callback(
        new Error(`Unsupported i18n resource: ${language}/${namespace}`),
        false,
      );
      return;
    }
    loadCatalog(locale, namespace)
      .then((data) => callback(null, data))
      .catch((err) =>
        callback(err instanceof Error ? err : new Error(String(err)), false),
      );
  },
};

export const i18n = i18next.createInstance();

function syncDocumentLang(locale: SupportedLocale): void {
  if (typeof document !== "undefined" && document.documentElement) {
    document.documentElement.lang = locale;
  }
}

export function getActiveLocale(): SupportedLocale {
  return (
    normalizeLocale(i18n.resolvedLanguage ?? i18n.language) ?? DEFAULT_LOCALE
  );
}

let initPromise: Promise<SupportedLocale> | null = null;
let browserLanguageListenerAttached = false;

function attachBrowserLanguageListener(): void {
  if (
    browserLanguageListenerAttached ||
    typeof window === "undefined" ||
    typeof window.addEventListener !== "function"
  ) {
    return;
  }
  browserLanguageListenerAttached = true;
  window.addEventListener("languagechange", () => {
    if (getLocalePreference() === "system") {
      void setLocale("system");
    }
  });
}

/**
 * Initialize the i18next instance once, detect the initial locale, load the
 * `common` namespace for the active locale, and sync `document.documentElement.lang`.
 */
export function initI18n(): Promise<SupportedLocale> {
  attachBrowserLanguageListener();

  if (i18n.isInitialized) {
    const active = getActiveLocale();
    syncDocumentLang(active);
    return Promise.resolve(active);
  }
  if (initPromise) return initPromise;

  const initialLocale = detectInitialLocale();
  syncDocumentLang(initialLocale);

  initPromise = i18n
    .use(dynamicImportBackend)
    .use(initReactI18next)
    .init({
      lng: initialLocale,
      fallbackLng: DEFAULT_LOCALE,
      defaultNS: DEFAULT_NAMESPACE,
      ns: [DEFAULT_NAMESPACE],
      partialBundledLanguages: true,
      interpolation: {
        escapeValue: false,
      },
      react: {
        useSuspense: false,
      },
      load: "currentOnly",
    })
    .then(() => {
      const resolved = getActiveLocale();
      syncDocumentLang(resolved);
      return resolved;
    })
    .catch((err) => {
      initPromise = null;
      throw err;
    });

  return initPromise;
}

/**
 * Switch the active UI locale or revert to following the browser system locale (`"system"`).
 * Preloads all currently loaded namespaces for the target locale before changing language.
 * If any chunk load fails, the current language is preserved and `false` is returned.
 */
export async function setLocale(next: LocalePreference): Promise<boolean> {
  if (!i18n.isInitialized) {
    await initI18n();
  }

  const isSystem = next === "system";
  const target = isSystem ? detectBrowserLocale() : normalizeLocale(next);
  if (!target) return false;

  const loadedNamespaces = new Set<I18nNamespace>([DEFAULT_NAMESPACE]);
  const optionsNs = i18n.options.ns;
  if (Array.isArray(optionsNs)) {
    for (const ns of optionsNs) {
      if (isNamespace(ns)) loadedNamespaces.add(ns);
    }
  }
  const currentLang = getActiveLocale();
  const storeData = i18n.services.resourceStore?.data?.[currentLang];
  if (storeData && typeof storeData === "object") {
    for (const ns of Object.keys(storeData)) {
      if (isNamespace(ns)) loadedNamespaces.add(ns);
    }
  }

  try {
    const missingNamespaces = Array.from(loadedNamespaces).filter(
      (ns) => !i18n.hasResourceBundle(target, ns),
    );
    await Promise.all(
      missingNamespaces.map(async (ns) => {
        const bundle = await loadCatalog(target, ns);
        i18n.addResourceBundle(target, ns, bundle, true, true);
      }),
    );

    if (isSystem) {
      safeClearStoredLocale();
    } else {
      safeWriteStoredLocale(target);
    }
    await i18n.changeLanguage(target);
    syncDocumentLang(target);
    return true;
  } catch {
    return false;
  }
}

export { CATALOG_LOADERS };
