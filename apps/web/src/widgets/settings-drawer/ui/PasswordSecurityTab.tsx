import { useEffect, useState } from "react";
import { ChangePasswordForm } from "@/features/change-password";
import { OidcIdentitiesManager } from "@/features/manage-oidc";
import { PasskeyManager } from "@/features/manage-passkeys";
import {
  AddPasswordSection,
  EmailChangeSection,
  SecurityAuditLog,
  SessionsManager,
} from "@/features/manage-sessions";
import { fetchIdentities } from "@/shared/auth/oidcApi";
import { useApp } from "@/shared/model/appContext";

type ExpandedCredential = "email" | "password" | null;

export function PasswordSecurityTab() {
  const { user } = useApp();
  const [hasPassword, setHasPassword] = useState<boolean | null>(null);
  const [expandedCredential, setExpandedCredential] =
    useState<ExpandedCredential>(null);
  const [credentialNotice, setCredentialNotice] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void fetchIdentities()
      .then((res) => {
        if (active) setHasPassword(res.hasPassword);
      })
      .catch(() => {
        if (active) setHasPassword(true);
      });
    return () => {
      active = false;
    };
  }, []);

  const toggleEmail = () => {
    setCredentialNotice(null);
    setExpandedCredential((prev) => (prev === "email" ? null : "email"));
  };

  const togglePassword = () => {
    setCredentialNotice(null);
    setExpandedCredential((prev) => (prev === "password" ? null : "password"));
  };

  const passwordStatusText =
    hasPassword === null
      ? "檢查中…"
      : hasPassword
        ? "已設定密碼"
        : "尚未設定密碼";

  const passwordToggleLabel =
    expandedCredential === "password"
      ? "收合"
      : hasPassword === false
        ? "設定密碼"
        : "變更密碼";

  return (
    <div
      className="settings-security-grid"
      data-testid="password-security-grid"
    >
      <div className="settings-security-col">
        <section
          className="settings-security-card"
          data-testid="credentials-summary-card"
        >
          <h3
            style={{
              margin: "0 0 12px",
              fontSize: "0.95rem",
              fontWeight: 600,
              color: "var(--ft-text)",
            }}
          >
            帳號與憑證
          </h3>

          {user?.email ? (
            <div className="settings-credential-item">
              <div className="settings-credential-row">
                <div className="settings-credential-row__info">
                  <span className="settings-credential-row__label">
                    電子信箱
                  </span>
                  <span className="settings-credential-row__value">
                    {user.email}
                  </span>
                </div>
                <button
                  type="button"
                  className="settings-toolbar-btn"
                  data-testid="toggle-email-change-btn"
                  aria-expanded={expandedCredential === "email"}
                  onClick={toggleEmail}
                >
                  {expandedCredential === "email" ? "收合" : "變更信箱"}
                </button>
              </div>
              {expandedCredential === "email" ? (
                <div className="settings-credential-form-wrap">
                  <EmailChangeSection
                    currentEmail={user.email}
                    embedded
                    onCancel={() => setExpandedCredential(null)}
                  />
                </div>
              ) : null}
            </div>
          ) : null}

          <div className="settings-credential-item">
            <div className="settings-credential-row">
              <div className="settings-credential-row__info">
                <span className="settings-credential-row__label">登入密碼</span>
                <span className="settings-credential-row__value">
                  {passwordStatusText}
                </span>
              </div>
              <button
                type="button"
                className="settings-toolbar-btn"
                data-testid="toggle-password-form-btn"
                aria-expanded={expandedCredential === "password"}
                disabled={hasPassword === null}
                onClick={togglePassword}
              >
                {passwordToggleLabel}
              </button>
            </div>

            {credentialNotice ? (
              <p
                role="status"
                style={{
                  margin: "10px 0 0",
                  fontSize: "0.8rem",
                  color: "var(--ft-success)",
                }}
              >
                {credentialNotice}
              </p>
            ) : null}

            {expandedCredential === "password" ? (
              <div className="settings-credential-form-wrap">
                {hasPassword === false ? (
                  <AddPasswordSection
                    embedded
                    onCancel={() => setExpandedCredential(null)}
                    onSuccess={() => {
                      setHasPassword(true);
                      setExpandedCredential(null);
                      setCredentialNotice("已成功新增密碼，並已登出其他裝置。");
                    }}
                  />
                ) : (
                  <ChangePasswordForm
                    embedded
                    onCancel={() => setExpandedCredential(null)}
                    onSuccess={() => {
                      setExpandedCredential(null);
                      setCredentialNotice("密碼已更新。");
                    }}
                  />
                )}
              </div>
            ) : null}
          </div>
        </section>

        <div className="settings-security-card">
          <OidcIdentitiesManager embedded />
        </div>

        <div className="settings-security-card">
          <PasskeyManager embedded />
        </div>
      </div>

      <div className="settings-security-col">
        <div className="settings-security-card">
          <SessionsManager embedded />
        </div>

        <div className="settings-security-card">
          <SecurityAuditLog embedded />
        </div>
      </div>
    </div>
  );
}
