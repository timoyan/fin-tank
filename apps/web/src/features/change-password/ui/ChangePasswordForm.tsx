import type React from "react";
import { useState } from "react";
import { authErrorMessage, changePasswordRequest } from "@/shared/auth/authApi";
import { authFieldStyle } from "@/shared/ui/panelControlStyles";

export type ChangePasswordFormProps = {
  embedded?: boolean;
  onCancel?: () => void;
  onSuccess?: () => void;
};

export function ChangePasswordForm({
  embedded = false,
  onCancel,
  onSuccess,
}: ChangePasswordFormProps = {}) {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [pending, setPending] = useState(false);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pending) return;
    setError(null);
    setSuccess(false);
    if (newPassword !== confirm) {
      setError("兩次新密碼不一致");
      return;
    }
    if (newPassword.length < 8) {
      setError("密碼至少需要 8 個字元");
      return;
    }
    setPending(true);
    try {
      await changePasswordRequest(currentPassword, newPassword);
      setSuccess(true);
      setCurrentPassword("");
      setNewPassword("");
      setConfirm("");
      onSuccess?.();
    } catch (err) {
      setError(await authErrorMessage(err, "change"));
    } finally {
      setPending(false);
    }
  };

  return (
    <form
      data-testid="change-password-form"
      onSubmit={(e) => void onSubmit(e)}
      style={{
        display: "flex",
        flexDirection: "column",
        gap: "12px",
        ...(embedded ? null : { maxWidth: 420 }),
      }}
    >
      <p
        style={{
          margin: 0,
          fontSize: "0.8rem",
          color: "var(--ft-text-muted)",
          lineHeight: 1.45,
        }}
      >
        變更後這台裝置維持登入；其他已登入的瀏覽器需要用新密碼重新登入。
      </p>
      <label style={{ fontSize: "0.75rem", color: "var(--ft-text-muted)" }}>
        目前密碼
        <input
          type="password"
          autoComplete="current-password"
          required
          value={currentPassword}
          onChange={(e) => setCurrentPassword(e.target.value)}
          style={{ ...authFieldStyle, marginTop: 6 }}
        />
      </label>
      <label style={{ fontSize: "0.75rem", color: "var(--ft-text-muted)" }}>
        新密碼（至少 8 碼）
        <input
          type="password"
          autoComplete="new-password"
          required
          minLength={8}
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
          style={{ ...authFieldStyle, marginTop: 6 }}
        />
      </label>
      <label style={{ fontSize: "0.75rem", color: "var(--ft-text-muted)" }}>
        確認新密碼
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
          {error}
        </div>
      ) : null}
      {success ? (
        <p
          role="status"
          style={{ margin: 0, fontSize: "0.8rem", color: "var(--ft-success)" }}
        >
          密碼已更新。
        </p>
      ) : null}
      <div className="settings-security-form-actions">
        <button
          type="submit"
          className="ft-btn"
          disabled={pending}
          style={{ minHeight: embedded ? undefined : 44 }}
        >
          {pending ? "處理中…" : "更新密碼"}
        </button>
        {onCancel ? (
          <button
            type="button"
            className="settings-toolbar-btn cancel"
            onClick={onCancel}
            disabled={pending}
          >
            取消
          </button>
        ) : null}
      </div>
    </form>
  );
}
