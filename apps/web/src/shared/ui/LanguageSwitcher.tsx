import { Portal } from "@ark-ui/react/portal";
import { createListCollection, Select } from "@ark-ui/react/select";
import { Check, ChevronDown, Languages } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  detectBrowserLocale,
  getLocalePreference,
  LOCALE_LABELS,
  type LocalePreference,
  SUPPORTED_LOCALES,
  setLocale,
} from "@/shared/i18n";
import AppSelect from "@/shared/ui/AppSelect";
import { appSelect } from "@/shared/ui/panda";

export interface LanguageSwitcherProps {
  /** Compact variant for Login header; default variant for Settings / Account rows; rail for desktop sidebar. */
  variant?: "compact" | "default" | "rail";
  /** Whether the desktop sidebar rail is collapsed (only used when `variant === "rail"`). */
  collapsed?: boolean;
  /** Optional accessible label override. */
  ariaLabel?: string;
}

const selectParts = appSelect();

type LanguageOption = {
  value: LocalePreference;
  label: string;
};

/**
 * Reusable language switcher displaying browser system default plus native language labels
 * (`English`, `繁體中文`, `日本語`, `한국어`) so users can recognize their language in any locale.
 */
export function LanguageSwitcher({
  variant = "default",
  collapsed = false,
  ariaLabel,
}: LanguageSwitcherProps) {
  const { t, i18n } = useTranslation("common");
  // Increment on languageChanged so toggling between "system" and the same explicit
  // locale re-renders immediately even when i18n.language does not change.
  const [, setRevision] = useState(0);

  useEffect(() => {
    const handleLanguageChanged = () => {
      setRevision((prev) => prev + 1);
    };
    i18n.on("languageChanged", handleLanguageChanged);
    const hasWindowListener =
      typeof window !== "undefined" &&
      typeof window.addEventListener === "function";
    if (hasWindowListener) {
      window.addEventListener("languagechange", handleLanguageChanged);
    }
    return () => {
      i18n.off("languageChanged", handleLanguageChanged);
      if (hasWindowListener) {
        window.removeEventListener("languagechange", handleLanguageChanged);
      }
    };
  }, [i18n]);

  const preference = getLocalePreference();
  const browserLocale = detectBrowserLocale();
  const systemLabel = t("languageSystem", {
    locale: LOCALE_LABELS[browserLocale],
  });

  const options = useMemo<LanguageOption[]>(
    () => [
      { value: "system", label: systemLabel },
      ...SUPPORTED_LOCALES.map((locale) => ({
        value: locale,
        label: LOCALE_LABELS[locale],
      })),
    ],
    [systemLabel],
  );

  const railCollection = useMemo(
    () =>
      createListCollection({
        items: options,
        itemToString: (item) => item.label,
        itemToValue: (item) => item.value,
      }),
    [options],
  );

  const label = ariaLabel ?? t("language");
  const activeOptionLabel =
    preference === "system" ? systemLabel : LOCALE_LABELS[preference];

  if (variant === "rail") {
    return (
      <Select.Root
        collection={railCollection}
        value={[preference]}
        onValueChange={(details) => {
          const next = details.value[0] as LocalePreference | undefined;
          if (next) void setLocale(next);
        }}
        deselectable={false}
        positioning={{
          strategy: "fixed",
          fitViewport: true,
          gutter: 6,
          overflowPadding: 8,
          sameWidth: !collapsed,
          placement: collapsed ? "right-end" : "top-start",
        }}
        className={selectParts.root}
        style={{ width: "100%" }}
      >
        <Select.Control className={selectParts.control}>
          <Select.Trigger
            type="button"
            data-testid="rail-language-switcher"
            data-variant="rail"
            aria-label={label}
            title={collapsed ? label : activeOptionLabel}
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: collapsed ? "center" : "space-between",
              gap: collapsed ? 0 : 8,
              width: "100%",
              minHeight: 44,
              padding: collapsed ? "8px 0" : "8px 12px",
              borderRadius: 6,
              border:
                "1px solid color-mix(in srgb, var(--ft-on-rail) 28%, transparent)",
              background: "transparent",
              color: "var(--ft-on-rail)",
              fontSize: 14,
              fontWeight: 600,
              cursor: "pointer",
              boxSizing: "border-box",
            }}
          >
            <span
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: collapsed ? 0 : 8,
                minWidth: 0,
              }}
            >
              <Languages
                size={18}
                aria-hidden={true}
                style={{ flexShrink: 0 }}
              />
              {collapsed ? null : (
                <span
                  style={{
                    minWidth: 0,
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                  }}
                >
                  {activeOptionLabel}
                </span>
              )}
            </span>
            {collapsed ? null : (
              <ChevronDown
                size={14}
                aria-hidden={true}
                style={{ flexShrink: 0, opacity: 0.85 }}
              />
            )}
          </Select.Trigger>
        </Select.Control>
        <Portal>
          <Select.Positioner className={selectParts.positioner}>
            <Select.Content
              className={selectParts.content}
              style={{ minWidth: 188 }}
            >
              <Select.List className={selectParts.list}>
                {options.map((item) => (
                  <Select.Item
                    key={item.value}
                    item={item}
                    className={selectParts.item}
                  >
                    <Select.ItemText>{item.label}</Select.ItemText>
                    <Select.ItemIndicator className={selectParts.itemCheck}>
                      <Check size={14} aria-hidden={true} />
                    </Select.ItemIndicator>
                  </Select.Item>
                ))}
              </Select.List>
            </Select.Content>
          </Select.Positioner>
        </Portal>
      </Select.Root>
    );
  }

  return (
    <div
      data-testid="language-switcher"
      data-variant={variant}
      style={
        variant === "compact"
          ? { width: 192, minWidth: 188, flexShrink: 0 }
          : { width: "100%", maxWidth: 220 }
      }
    >
      <AppSelect
        value={preference}
        onChange={(next) => {
          void setLocale(next as LocalePreference);
        }}
        options={options}
        aria-label={label}
        placeholder={activeOptionLabel}
      />
    </div>
  );
}

export default LanguageSwitcher;
