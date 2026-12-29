import { browserSupportsWebAuthn } from "@simplewebauthn/browser";
import type React from "react";
import { useState } from "react";
import {
  type FederatedIdentityItem,
  oidcApiErrorMessage,
  oidcStartUrl,
  stepUpWithPasskey,
  stepUpWithPassword,
} from "@/shared/auth/oidcApi";
import { isPasskeyCancellationError } from "@/shared/auth/passkeyApi";
import { OverlayDialogSurface } from "@/shared/ui/OverlayDialogSurface";
import { authFieldStyle, panelBtnCancel } from "@/shared/ui/panelControlStyles";

export type StepUpModalProps = {
  isOpen: boolean;
  onClose: () => void;
  onVerified: (stepUpExpiresAt: number) => void;
  hasPassword: boolean;
  passkeyCount: number;
  linkedIdentities: FederatedIdentityItem[];
  description?: string;
  oidcRedirect?: string;
};

const DEFAULT_DESCRIPTION =
  "此操作屬於高風險敏感操作。請先確認身份（驗證後 10 分鐘內有效）。";

export function StepUpModal({
  isOpen,
  onClose,
  onVerified,
  hasPassword,
  passkeyCount,
  linkedIdentities,
  description = DEFAULT_DESCRIPTION,
  oidcRedirect = "/settings?settingsTab=password",
}: StepUpModalProps) {
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const canPasskey = passkeyCount > 0 && browserSupportsWebAuthn();

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password || busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await stepUpWithPassword(password);
      setPassword("");
      onVerified(res.stepUpExpiresAt);
    } catch (err) {
      setError(await oidcApiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handlePasskey = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await stepUpWithPasskey();
      onVerified(res.stepUpExpiresAt);
    } catch (err) {
      if (!isPasskeyCancellationError(err)) {
        setError(await oidcApiErrorMessage(err));
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <OverlayDialogSurface onClose={onClose} label="重新驗證身份">
      <div
        data-testid="step-up-modal"
        style={{
          display: "flex",
          flexDirection: "column",
          gap: "14px",
          padding: "20px",
          maxWidth: 400,
          width: "100%",
          boxSizing: "border-box",
        }}
      >
        <div>
          <h3
            style={{
              margin: 0,
              fontSize: "1rem",
              fontWeight: 600,
              color: "var(--ft-text)",
            }}
          >
            請重新驗證身份
          </h3>
          <p
            style={{
              margin: "6px 0 0",
              fontSize: "0.8rem",
              color: "var(--ft-text-muted)",
              lineHeight: 1.45,
            }}
          >
            {description}
          </p>
        </div>

        {hasPassword ? (
          <form
            onSubmit={(e) => void handlePasswordSubmit(e)}
            style={{ display: "flex", flexDirection: "column", gap: "8px" }}
          >
            <label
              style={{ fontSize: "0.75rem", color: "var(--ft-text-muted)" }}
            >
              輸入目前密碼
              <input
                type="password"
                autoComplete="current-password"
                className="ark-input"
                value={password}
                disabled={busy}
                onChange={(e) => setPassword(e.target.value)}
                style={{ ...authFieldStyle, marginTop: 6 }}
              />
            </label>
            <button
              type="submit"
              className="ft-btn"
              disabled={busy || !password}
              style={{ minHeight: 44 }}
            >
              {busy ? "驗證中…" : "使用密碼驗證"}
            </button>
          </form>
        ) : null}

        {canPasskey ? (
          <button
            type="button"
            className="ft-btn"
            disabled={busy}
            onClick={() => void handlePasskey()}
            style={{ minHeight: 44 }}
          >
            使用 Passkey 驗證
          </button>
        ) : null}

        {linkedIdentities.map((identity) => (
          <button
            key={identity.id}
            type="button"
            className="ft-btn"
            disabled={busy}
            onClick={() => {
              window.location.assign(
                oidcStartUrl(identity.provider, {
                  intent: "step_up",
                  redirect: oidcRedirect,
                }),
              );
            }}
            style={{ minHeight: 44 }}
          >
            使用已連結的 {identity.providerLabel} 重新驗證
          </button>
        ))}

        {error ? (
          <p
            role="alert"
            style={{
              margin: 0,
              fontSize: "0.8rem",
              color: "var(--ft-danger-pale)",
              background: "var(--ft-danger-soft)",
              border: "1px solid var(--ft-danger-border)",
              borderRadius: "var(--ft-radius-md)",
              padding: "10px 12px",
            }}
          >
            {error}
          </p>
        ) : null}

        <div style={{ display: "flex", justifyContent: "flex-end" }}>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            style={{ ...panelBtnCancel, minHeight: 40 }}
          >
            取消
          </button>
        </div>
      </div>
    </OverlayDialogSurface>
  );
}
