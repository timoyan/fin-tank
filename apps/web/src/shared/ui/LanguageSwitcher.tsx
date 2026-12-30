import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import {
  getActiveLocale,
  LOCALE_LABELS,
  SUPPORTED_LOCALES,
  type SupportedLocale,
  setLocale,
} from "@/shared/i18n";
import AppSelect from "@/shared/ui/AppSelect";

export interface LanguageSwitcherProps {
  /** Compact variant for Login header; default variant for Settings / Account rows. */
  variant?: "compact" | "default";
  /** Optional accessible label override. */
  ariaLabel?: string;
}

/**
 * Reusable language switcher primitive displaying native language labels
 * (`English`, `繁體中文`, `日本語`, `한국어`) so users can recognize their language in any locale.
 */
export function LanguageSwitcher({
  variant = "default",
  ariaLabel,
}: LanguageSwitcherProps) {
  const { t, i18n } = useTranslation("common");
  const activeLocale = getActiveLocale();
  // Subscribe to language changes so value updates reactively
  void i18n.language;

  const options = useMemo(
    () =>
      SUPPORTED_LOCALES.map((locale) => ({
        value: locale,
        label: LOCALE_LABELS[locale],
      })),
    [],
  );

  const label = ariaLabel ?? t("language");

  return (
    <div
      data-testid="language-switcher"
      data-variant={variant}
      style={
        variant === "compact"
          ? { width: 132, flexShrink: 0 }
          : { width: "100%", maxWidth: 220 }
      }
    >
      <AppSelect
        value={activeLocale}
        onChange={(next) => {
          void setLocale(next as SupportedLocale);
        }}
        options={options}
        aria-label={label}
        placeholder={LOCALE_LABELS[activeLocale]}
      />
    </div>
  );
}

export default LanguageSwitcher;
