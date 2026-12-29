import { useTranslation } from "react-i18next";
import { useApp } from "@/shared/model/appContext";
import { LanguageSwitcher } from "@/shared/ui/LanguageSwitcher";

/** 更多工作區：帳號資訊與登出面板 */
export function MoreAccountPanel() {
  const { t } = useTranslation("shell");
  const { user, logout } = useApp();

  const initial = (user.nickname || user.email || "U")
    .slice(0, 1)
    .toUpperCase();

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap: "1rem",
        padding: "0.25rem 0",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: "12px",
          padding: "16px",
          borderRadius: 8,
          background: "var(--ft-surface)",
          border: "1px solid var(--ft-border-subtle)",
        }}
      >
        <div
          aria-hidden
          style={{
            width: 44,
            height: 44,
            borderRadius: "50%",
            background: "var(--ft-accent-soft)",
            border: "1px solid var(--ft-accent-border)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: "1.15rem",
            fontWeight: 700,
            color: "var(--ft-accent-pale)",
            flexShrink: 0,
          }}
        >
          {initial}
        </div>
        <div style={{ minWidth: 0, flex: 1 }}>
          <div
            style={{
              fontWeight: 600,
              fontSize: "1rem",
              color: "var(--ft-text-primary)",
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
            }}
            title={user.nickname || user.email}
          >
            {user.nickname || user.email}
          </div>
          {user.nickname ? (
            <div
              style={{
                marginTop: 2,
                fontSize: "0.8rem",
                color: "var(--ft-text-muted)",
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }}
            >
              {user.email}
            </div>
          ) : null}
        </div>
      </div>

      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: "8px",
          padding: "14px 16px",
          borderRadius: 8,
          background: "var(--ft-surface)",
          border: "1px solid var(--ft-border-subtle)",
        }}
      >
        <div
          style={{
            fontWeight: 600,
            fontSize: "0.9rem",
            color: "var(--ft-text)",
          }}
        >
          {t("more.account.languageLabel")}
        </div>
        <p
          style={{
            margin: 0,
            fontSize: "0.8rem",
            color: "var(--ft-text-muted)",
            lineHeight: 1.4,
          }}
        >
          {t("more.account.languageHint")}
        </p>
        <LanguageSwitcher ariaLabel={t("more.account.languageLabel")} />
      </div>

      <button
        type="button"
        className="ft-btn"
        onClick={() => void logout()}
        style={{
          width: "100%",
          minHeight: 44,
          background: "var(--ft-danger-wash)",
          borderColor: "var(--ft-danger-border)",
          color: "var(--ft-danger-pale)",
          fontWeight: 600,
          fontSize: "0.9rem",
          cursor: "pointer",
          borderRadius: 8,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: 6,
        }}
      >
        {t("more.account.logout")}
      </button>
    </div>
  );
}
