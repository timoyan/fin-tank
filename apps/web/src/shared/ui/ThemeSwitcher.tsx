import { AlertCircle, Check } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { updateThemePreference } from "@/shared/auth/authApi";
import {
  applyTheme,
  getActiveTheme,
  subscribeTheme,
  THEME_PRESETS,
  type ThemePreset,
} from "@/shared/theme";

export interface ThemeSwitcherProps {
  /** Optional accessible label override for the theme preset group. */
  ariaLabel?: string;
}

/**
 * Three-preset theme selector (`water-drop`, `deep-reservoir`, `warm-paper`).
 * Uses token-driven miniature swatches scoped by `data-theme={preset}` so zero
 * hardcoded colors appear in feature/UI source files.
 */
export function ThemeSwitcher({ ariaLabel }: ThemeSwitcherProps) {
  const { t } = useTranslation("shell");
  const [activeTheme, setActiveTheme] = useState<ThemePreset>(() =>
    getActiveTheme(),
  );
  const [syncError, setSyncError] = useState(false);
  const requestSeqRef = useRef(0);

  useEffect(() => {
    setActiveTheme(getActiveTheme());
    return subscribeTheme((next) => {
      setActiveTheme(next);
    });
  }, []);

  const handleSelect = async (preset: ThemePreset) => {
    setSyncError(false);
    applyTheme(preset, { userInitiated: true });
    setActiveTheme(preset);

    const seq = requestSeqRef.current + 1;
    requestSeqRef.current = seq;

    try {
      await updateThemePreference(preset);
    } catch {
      // Ignore stale failures when the user has already clicked a newer preset.
      if (requestSeqRef.current === seq) {
        setSyncError(true);
      }
    }
  };

  return (
    <div
      style={{ display: "flex", flexDirection: "column", gap: "10px" }}
      data-testid="theme-switcher"
    >
      <fieldset
        aria-label={ariaLabel ?? t("settings.appearance.heading")}
        style={{
          border: "none",
          margin: 0,
          padding: 0,
          minWidth: 0,
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
          gap: "10px",
        }}
      >
        {THEME_PRESETS.map((preset) => {
          const isActive = activeTheme === preset;
          const label = t(`settings.appearance.presets.${preset}.label`);
          const description = t(
            `settings.appearance.presets.${preset}.description`,
          );

          return (
            <button
              key={preset}
              type="button"
              aria-pressed={isActive}
              data-testid={`theme-option-${preset}`}
              onClick={() => {
                void handleSelect(preset);
              }}
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "stretch",
                gap: "8px",
                padding: "10px",
                borderRadius: "var(--ft-radius-md)",
                border: isActive
                  ? "2px solid var(--ft-accent)"
                  : "1px solid var(--ft-border)",
                background: isActive
                  ? "var(--ft-accent-soft)"
                  : "var(--ft-surface)",
                color: "var(--ft-text)",
                textAlign: "left",
                cursor: "pointer",
                transition: "border-color 120ms ease, background 120ms ease",
                minHeight: "var(--ft-touch-min)",
              }}
            >
              {/* Token-driven miniature swatch preview scoped to the preset */}
              <div
                data-theme={preset}
                aria-hidden="true"
                style={{
                  display: "grid",
                  gridTemplateColumns: "20% 1fr",
                  height: "46px",
                  borderRadius: "var(--ft-radius-sm)",
                  overflow: "hidden",
                  border: "1px solid var(--ft-border)",
                  background: "var(--ft-page-bg)",
                }}
              >
                <div style={{ background: "var(--ft-rail)" }} />
                <div
                  style={{
                    padding: "6px",
                    display: "flex",
                    flexDirection: "column",
                    justifyContent: "space-between",
                    background: "var(--ft-page-bg)",
                  }}
                >
                  <div
                    style={{
                      height: "14px",
                      borderRadius: "3px",
                      background: "var(--ft-surface)",
                      border: "1px solid var(--ft-border-subtle)",
                    }}
                  />
                  <div style={{ display: "flex", gap: "4px" }}>
                    <span
                      style={{
                        display: "inline-block",
                        width: "18px",
                        height: "8px",
                        borderRadius: "999px",
                        background: "var(--ft-accent)",
                      }}
                    />
                    <span
                      style={{
                        display: "inline-block",
                        width: "24px",
                        height: "8px",
                        borderRadius: "999px",
                        background: "var(--ft-border)",
                      }}
                    />
                  </div>
                </div>
              </div>

              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: "6px",
                }}
              >
                <span
                  style={{
                    fontSize: "0.85rem",
                    fontWeight: 600,
                    color: "var(--ft-text)",
                  }}
                >
                  {label}
                </span>
                {isActive ? (
                  <Check
                    size={15}
                    aria-hidden="true"
                    style={{ color: "var(--ft-accent)", flexShrink: 0 }}
                  />
                ) : null}
              </div>

              <span
                style={{
                  fontSize: "0.74rem",
                  lineHeight: 1.4,
                  color: "var(--ft-text-muted)",
                }}
              >
                {description}
              </span>
            </button>
          );
        })}
      </fieldset>

      {syncError ? (
        <div
          role="status"
          data-testid="theme-sync-error"
          style={{
            display: "flex",
            alignItems: "center",
            gap: "6px",
            padding: "8px 10px",
            borderRadius: "var(--ft-radius-sm)",
            border: "1px solid var(--ft-danger-border)",
            background: "var(--ft-danger-soft)",
            color: "var(--ft-danger-text)",
            fontSize: "0.78rem",
            lineHeight: 1.4,
          }}
        >
          <AlertCircle size={14} aria-hidden="true" style={{ flexShrink: 0 }} />
          <span>{t("settings.appearance.syncError")}</span>
        </div>
      ) : null}
    </div>
  );
}

export default ThemeSwitcher;
