import { useTranslation } from "react-i18next";
import { LanguageSwitcher } from "@/shared/ui/LanguageSwitcher";
import { ThemeSwitcher } from "@/shared/ui/ThemeSwitcher";

/** General settings tab containing preferences such as display language and theme preset. */
export function GeneralSettingsTab() {
  const { t } = useTranslation("shell");

  return (
    <div
      className="settings-section"
      data-testid="general-settings-tab"
      style={{ display: "flex", flexDirection: "column", gap: "16px" }}
    >
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: "10px",
          padding: "16px",
          borderRadius: "var(--ft-radius-md)",
          border: "1px solid var(--ft-border-subtle)",
          background: "var(--ft-glass-bg)",
          maxWidth: 460,
        }}
      >
        <h3
          style={{
            margin: 0,
            fontSize: "0.95rem",
            fontWeight: 600,
            color: "var(--ft-text)",
          }}
        >
          {t("settings.general.heading")}
        </h3>
        <p
          style={{
            margin: 0,
            fontSize: "0.82rem",
            lineHeight: 1.45,
            color: "var(--ft-text-muted)",
          }}
        >
          {t("settings.general.description")}
        </p>
        <LanguageSwitcher ariaLabel={t("settings.general.heading")} />
      </div>

      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: "10px",
          padding: "16px",
          borderRadius: "var(--ft-radius-md)",
          border: "1px solid var(--ft-border-subtle)",
          background: "var(--ft-glass-bg)",
          maxWidth: 640,
        }}
      >
        <h3
          style={{
            margin: 0,
            fontSize: "0.95rem",
            fontWeight: 600,
            color: "var(--ft-text)",
          }}
        >
          {t("settings.appearance.heading")}
        </h3>
        <p
          style={{
            margin: 0,
            fontSize: "0.82rem",
            lineHeight: 1.45,
            color: "var(--ft-text-muted)",
          }}
        >
          {t("settings.appearance.description")}
        </p>
        <ThemeSwitcher ariaLabel={t("settings.appearance.heading")} />
      </div>
    </div>
  );
}

export default GeneralSettingsTab;
