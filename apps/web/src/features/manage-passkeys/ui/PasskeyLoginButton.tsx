import {
  browserSupportsWebAuthn,
  startAuthentication,
} from "@simplewebauthn/browser";
import { KeyRound } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { AuthUser } from "@/shared/auth/authApi";
import {
  isPasskeyCancellationError,
  passkeyErrorMessage,
  requestPasskeyLoginOptions,
  verifyPasskeyLogin,
} from "@/shared/auth/passkeyApi";

export type PasskeyLoginButtonProps = {
  onAuthenticated: (user: AuthUser) => void;
  disabled?: boolean;
};

export function PasskeyLoginButton({
  onAuthenticated,
  disabled = false,
}: PasskeyLoginButtonProps) {
  const { t } = useTranslation("auth");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!browserSupportsWebAuthn()) {
    return null;
  }

  const handleClick = async () => {
    if (pending || disabled) return;
    setPending(true);
    setError(null);
    try {
      const { challengeId, options } = await requestPasskeyLoginOptions();
      const assertion = await startAuthentication({ optionsJSON: options });
      const user = await verifyPasskeyLogin(challengeId, assertion);
      onAuthenticated(user);
    } catch (err) {
      if (!isPasskeyCancellationError(err)) {
        setError(await passkeyErrorMessage(err, "login"));
      }
    } finally {
      setPending(false);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: "10px",
          fontSize: "0.75rem",
          color: "var(--ft-text-faint)",
        }}
      >
        <span
          style={{
            flex: 1,
            height: 1,
            background: "var(--ft-border-subtle)",
          }}
        />
        <span>{t("login.orDivider")}</span>
        <span
          style={{
            flex: 1,
            height: 1,
            background: "var(--ft-border-subtle)",
          }}
        />
      </div>

      <button
        type="button"
        data-testid="passkey-login-button"
        disabled={pending || disabled}
        onClick={() => void handleClick()}
        style={{
          width: "100%",
          minHeight: 44,
          padding: "10px 14px",
          borderRadius: "var(--ft-radius-md)",
          border: "1px solid var(--ft-border-muted)",
          background: "var(--ft-glass-bg)",
          color: "var(--ft-text)",
          fontWeight: 600,
          cursor: pending ? "wait" : "pointer",
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          gap: "8px",
          boxSizing: "border-box",
        }}
      >
        <KeyRound size={16} aria-hidden />
        <span>
          {pending ? t("login.passkeyPending") : t("login.passkeySignIn")}
        </span>
      </button>

      {error ? (
        <div
          role="alert"
          style={{
            fontSize: "0.8rem",
            color: "var(--ft-danger-pale)",
            background: "var(--ft-danger-soft)",
            border: "1px solid var(--ft-danger-border)",
            borderRadius: "var(--ft-radius-md)",
            padding: "10px 12px",
            lineHeight: 1.45,
          }}
        >
          {error}
        </div>
      ) : null}
    </div>
  );
}
