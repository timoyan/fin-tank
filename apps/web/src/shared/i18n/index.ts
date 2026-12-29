export {
  DEFAULT_LOCALE,
  DEFAULT_NAMESPACE,
  detectInitialLocale,
  I18N_NAMESPACES,
  type I18nNamespace,
  LOCALE_LABELS,
  LOCALE_STORAGE_KEY,
  normalizeLocale,
  SUPPORTED_LOCALES,
  type SupportedLocale,
} from "./config";
export {
  formatCurrency,
  formatDate,
  formatDateTime,
  formatMonth,
  formatNumber,
} from "./format";
export { getActiveLocale, i18n, initI18n, setLocale } from "./i18n";
