import type React from "react";
import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { authErrorMessage, resetPasswordRequest } from "@/shared/auth/authApi";
import { authFieldStyle } from "@/shared/ui/panelControlStyles";

export default function ResetPasswordPage() {
  const [params] = useSearchParams();
  const token = useMemo(() => (params.get("token") || "").trim(), [params]);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(
    token ? null : "連結無效或已過期，請重新申請",
  );
  const [done, setDone] = useState(false);
  const [pending, setPending] = useState(false);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pending) return;
    setError(null);
    if (!token) {
      setError("連結無效或已過期，請重新申請");
      return;
    }
    if (password !== confirm) {
      setError("兩次新密碼不一致");
      return;
    }
    if (password.length < 8) {
      setError("密碼至少需要 8 個字元");
      return;
    }
    setPending(true);
    try {
      await resetPasswordRequest(token, password);
      setDone(true);
    } catch (err) {
      setError(await authErrorMessage(err, "reset"));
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
      <title>重設密碼 - Fin Tank</title>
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
          重設密碼
        </h1>
        {done ? (
          <>
            <p role="status" style={{ margin: 0, fontSize: "0.85rem" }}>
              密碼已更新，請用新密碼登入。
            </p>
            <Link
              to="/"
              style={{ color: "var(--ft-accent-text)", fontSize: "0.85rem" }}
            >
              回到登入
            </Link>
          </>
        ) : (
          <>
            <label
              style={{ fontSize: "0.75rem", color: "var(--ft-text-muted)" }}
            >
              新密碼（至少 8 碼）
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
            <button
              type="submit"
              className="ft-btn"
              disabled={pending || !token}
              style={{ minHeight: 44 }}
            >
              {pending ? "處理中…" : "設定新密碼"}
            </button>
            <Link
              to="/"
              style={{ color: "var(--ft-accent-text)", fontSize: "0.8rem" }}
            >
              回到登入
            </Link>
          </>
        )}
      </form>
    </main>
  );
}
