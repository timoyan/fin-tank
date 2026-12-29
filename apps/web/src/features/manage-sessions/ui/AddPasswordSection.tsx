import type React from "react";
import { useState } from "react";
import {
  fetchIdentities,
  type IdentitiesResponse,
  oidcApiErrorMessage,
} from "@/shared/auth/oidcApi";
import { StepUpModal } from "@/shared/auth/StepUpModal";
import {
  addPassword,
  isStepUpRequiredError,
} from "@/shared/auth/sessionOpsApi";
import { authFieldStyle } from "@/shared/ui/panelControlStyles";

export type AddPasswordSectionProps = {
  onSuccess?: () => void;
  embedded?: boolean;
  onCancel?: () => void;
};

type Feedback = {
  kind: "status" | "error";
  text: string;
};

/**
 * Shown only for verified passwordless accounts (e.g., registered via OIDC).
 * Requires step-up verification before saving a new password credential.
 */
export function AddPasswordSection({
  onSuccess,
  embedded = false,
  onCancel,
}: AddPasswordSectionProps) {
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [stepUpState, setStepUpState] = useState<{
    open: boolean;
    data: IdentitiesResponse | null;
  }>({ open: false, data: null });

  const submitAddPassword = async (passwordValue: string) => {
    setBusy(true);
    setFeedback(null);
    try {
      await addPassword(passwordValue);
      setNewPassword("");
      setConfirmPassword("");
      setFeedback({
        kind: "status",
        text: "已成功新增密碼，並已登出其他裝置。",
      });
      onSuccess?.();
    } catch (err) {
      if (await isStepUpRequiredError(err)) {
        try {
          const identities = await fetchIdentities();
          setStepUpState({ open: true, data: identities });
        } catch {
          setFeedback({
            kind: "error",
            text: "請先重新驗證身份後再新增密碼。",
          });
        }
        return;
      }
      setFeedback({
        kind: "error",
        text: await oidcApiErrorMessage(err),
      });
    } finally {
      setBusy(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (newPassword.length < 8) {
      setFeedback({ kind: "error", text: "密碼長度至少需 8 個字元。" });
      return;
    }
    if (newPassword !== confirmPassword) {
      setFeedback({ kind: "error", text: "兩次輸入的密碼不一致。" });
      return;
    }
    await submitAddPassword(newPassword);
  };

  return (
    <section
      data-testid="add-password-section"
      style={{
        display: "flex",
        flexDirection: "column",
        gap: "12px",
        ...(embedded ? null : { maxWidth: 420 }),
      }}
    >
      {embedded ? (
        <p
          style={{
            margin: 0,
            fontSize: "0.8rem",
            color: "var(--ft-text-muted)",
            lineHeight: 1.45,
          }}
        >
          新增密碼需先重新驗證身份，完成後將登出其他裝置。
        </p>
      ) : (
        <div>
          <h3
            style={{
              margin: 0,
              fontSize: "0.95rem",
              fontWeight: 600,
              color: "var(--ft-text)",
            }}
          >
            新增登入密碼
          </h3>
          <p
            style={{
              margin: "6px 0 0",
              fontSize: "0.8rem",
              color: "var(--ft-text-muted)",
              lineHeight: 1.45,
            }}
          >
            你的帳號目前尚未設定密碼。新增密碼需先重新驗證身份，完成後將登出其他裝置。
          </p>
        </div>
      )}

      <form
        onSubmit={(e) => void handleSubmit(e)}
        style={{ display: "flex", flexDirection: "column", gap: "10px" }}
      >
        <label style={{ fontSize: "0.75rem", color: "var(--ft-text-muted)" }}>
          新密碼（至少 8 字元）
          <input
            type="password"
            autoComplete="new-password"
            className="ark-input"
            value={newPassword}
            disabled={busy}
            onChange={(e) => setNewPassword(e.target.value)}
            style={{ ...authFieldStyle, marginTop: 6 }}
          />
        </label>
        <label style={{ fontSize: "0.75rem", color: "var(--ft-text-muted)" }}>
          確認新密碼
          <input
            type="password"
            autoComplete="new-password"
            className="ark-input"
            value={confirmPassword}
            disabled={busy}
            onChange={(e) => setConfirmPassword(e.target.value)}
            style={{ ...authFieldStyle, marginTop: 6 }}
          />
        </label>
        <div className="settings-security-form-actions">
          <button
            type="submit"
            className="ft-btn ft-btn--panel-primary"
            disabled={busy || !newPassword || !confirmPassword}
            style={{ minHeight: embedded ? undefined : 44 }}
          >
            {busy ? "設定中…" : "新增密碼"}
          </button>
          {onCancel ? (
            <button
              type="button"
              className="settings-toolbar-btn cancel"
              onClick={onCancel}
              disabled={busy}
            >
              取消
            </button>
          ) : null}
        </div>
      </form>

      {feedback ? (
        <p
          role={feedback.kind === "error" ? "alert" : "status"}
          style={{
            margin: 0,
            fontSize: "0.8rem",
            color:
              feedback.kind === "error"
                ? "var(--ft-danger-pale)"
                : "var(--ft-success)",
          }}
        >
          {feedback.text}
        </p>
      ) : null}

      {stepUpState.data ? (
        <StepUpModal
          isOpen={stepUpState.open}
          onClose={() => setStepUpState((prev) => ({ ...prev, open: false }))}
          onVerified={() => {
            setStepUpState((prev) => ({ ...prev, open: false }));
            if (newPassword.length >= 8 && newPassword === confirmPassword) {
              void submitAddPassword(newPassword);
            }
          }}
          hasPassword={stepUpState.data.hasPassword}
          passkeyCount={stepUpState.data.passkeyCount}
          linkedIdentities={stepUpState.data.identities}
          description="新增帳號密碼屬於高風險操作，請先重新驗證身份（驗證後 10 分鐘內有效）。"
        />
      ) : null}
    </section>
  );
}
