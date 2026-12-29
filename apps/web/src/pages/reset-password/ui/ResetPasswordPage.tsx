import type React from "react";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useSearchParams } from "react-router-dom";
import { authErrorMessage, resetPasswordRequest } from "@/shared/auth/authApi";
import { authFieldStyle } from "@/shared/ui/panelControlStyles";

type ResetError =
  | {
      kind: "i18n";
      key:
        | "resetPassword.invalidLink"
        | "resetPassword.mismatch"
        | "resetPassword.tooShort";
    }
  | { kind: "raw"; text: string };

export default function ResetPasswordPage() {
  const { t } = useTranslation("auth");
  const [params] = useSearchParams();
  const token = useMemo(() => (params.get("token") || "").trim(), [params]);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<ResetError | null>(
    token ? null : { kind: "i18n", key: "resetPassword.invalidLink" },
  );
  const [done, setDone] = useState(false);
  const [pending, setPending] = useState(false);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pending) return;
    setError(null);
    if (!token) {
      setError({ kind: "i18n", key: "resetPassword.invalidLink" });
      return;
    }
    if (password !== confirm) {
      setError({ kind: "i18n", key: "resetPassword.mismatch" });
      return;
    }
    if (password.length < 8) {
      setError({ kind: "i18n", key: "resetPassword.tooShort" });
      return;
    }
    setPending(true);
    try {
      await resetPasswordRequest(token, password);
      setDone(true);
    } catch (err) {
      setError({ kind: "raw", text: await authErrorMessage(err, "reset") });
    } finally {
      setPending(false);
    }
  };

  return (
    <main
      style={{
        minHeight: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "24px",
        background: "var(--ft-surface)",
        color: "var(--ft-text-secondary)",
        boxSizing: "border-box",
      }}
    >
      <title>{t("resetPassword.pageTitle")}</title>
      <form
        data-testid="reset-password-form"
        onSubmit={(e) => void onSubmit(e)}
        style={{
          width: "100%",
          maxWidth: 380,
          display: "flex",
          flexDirection: "column",
          gap: 14,
          padding: "28px 24px",
          borderRadius: 16,
          border: "1px solid var(--ft-border-subtle)",
          background: "var(--ft-glass-bg)",
        }}
      >
        <h1
          style={{
            margin: 0,
            fontSize: "1.4rem",
            fontWeight: 700,
            color: "var(--ft-text)",
          }}
        >
          {t("resetPassword.heading")}
        </h1>
        {done ? (
          <>
            <p role="status" style={{ margin: 0, fontSize: "0.85rem" }}>
              {t("resetPassword.doneMessage")}
            </p>
            <Link
              to="/"
              style={{ color: "var(--ft-accent-text)", fontSize: "0.85rem" }}
            >
              {t("resetPassword.backToLogin")}
            </Link>
          </>
        ) : (
          <>
            <label
              style={{ fontSize: "0.75rem", color: "var(--ft-text-muted)" }}
            >
              {t("resetPassword.newPasswordLabel")}
              <input
                type="password"
                autoComplete="new-password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                style={{ ...authFieldStyle, marginTop: 6 }}
              />
            </label>
            <label
              style={{ fontSize: "0.75rem", color: "var(--ft-text-muted)" }}
            >
              {t("resetPassword.confirmPasswordLabel")}
              <input
                type="password"
                autoComplete="new-password"
                required
                minLength={8}
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                style={{ ...authFieldStyle, marginTop: 6 }}
              />
            </label>
            {error ? (
              <div
                role="alert"
                style={{ fontSize: "0.8rem", color: "var(--ft-danger-pale)" }}
              >
                {error.kind === "i18n" ? t(error.key) : error.text}
              </div>
            ) : null}
            <button
              type="submit"
              className="ft-btn"
              disabled={pending || !token}
              style={{ minHeight: 44 }}
            >
              {pending
                ? t("resetPassword.submitPending")
                : t("resetPassword.submit")}
            </button>
            <Link
              to="/"
              style={{ color: "var(--ft-accent-text)", fontSize: "0.8rem" }}
            >
              {t("resetPassword.backToLogin")}
            </Link>
          </>
        )}
      </form>
    </main>
  );
}
