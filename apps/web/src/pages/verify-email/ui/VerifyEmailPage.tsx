import type React from "react";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  authErrorMessage,
  resendVerificationRequest,
  verifyEmailRequest,
} from "@/shared/auth/authApi";
import { EmailInput } from "@/shared/ui/EmailInput";
import { authFieldStyle } from "@/shared/ui/panelControlStyles";

export default function VerifyEmailPage() {
  const emailId = useId();
  const [params] = useSearchParams();
  const token = useMemo(() => (params.get("token") || "").trim(), [params]);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [pending, setPending] = useState(false);
  const [email, setEmail] = useState("");
  const [resendDone, setResendDone] = useState(false);
  const [resendPending, setResendPending] = useState(false);
  const verifyCalled = useRef(false);

  useEffect(() => {
    let cancelled = false;
    if (!token) {
      setError("無效的驗證碼或已過期，請重新索取");
      return;
    }
    if (verifyCalled.current) return;
    verifyCalled.current = true;
    const verify = async () => {
      setPending(true);
      try {
        await verifyEmailRequest(token);
        if (!cancelled) setDone(true);
      } catch (err) {
        if (!cancelled) setError(await authErrorMessage(err, "login"));
      } finally {
        if (!cancelled) setPending(false);
      }
    };
    verify();
    return () => {
      cancelled = true;
    };
  }, [token]);

  const handleResend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || resendPending) return;
    setResendPending(true);
    try {
      await resendVerificationRequest(email);
      setResendDone(true);
      setError(null);
    } catch {
      setError("發送失敗，請稍後再試");
    } finally {
      setResendPending(false);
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
      <title>信箱驗證 - Fin Tank</title>
      <div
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
          textAlign: "center",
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
          信箱驗證
        </h1>
        {pending ? (
          <p style={{ margin: 0, fontSize: "0.85rem" }}>
            正在驗證您的信箱，請稍候...
          </p>
        ) : done ? (
          <>
            <p
              role="status"
              style={{
                margin: 0,
                fontSize: "0.85rem",
                color: "var(--ft-accent-text)",
              }}
            >
              信箱驗證成功！
            </p>
            <Link
              to="/"
              className="ft-btn"
              style={{
                minHeight: 44,
                textDecoration: "none",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                marginTop: 8,
              }}
            >
              前往控制板
            </Link>
          </>
        ) : resendDone ? (
          <>
            <p
              role="status"
              style={{
                margin: 0,
                fontSize: "0.85rem",
                color: "var(--ft-accent-text)",
              }}
            >
              驗證信已重新發送，請至信箱查收。
            </p>
            <Link
              to="/"
              className="ft-btn ft-btn-ghost"
              style={{
                minHeight: 44,
                textDecoration: "none",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                marginTop: 8,
              }}
            >
              返回首頁
            </Link>
          </>
        ) : (
          <>
            <div
              role="alert"
              style={{ fontSize: "0.85rem", color: "var(--ft-danger-pale)" }}
            >
              {error}
            </div>

            <form
              onSubmit={handleResend}
              style={{
                display: "flex",
                flexDirection: "column",
                gap: 10,
                marginTop: 12,
                textAlign: "left",
              }}
            >
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                <label
                  htmlFor={emailId}
                  style={{ fontSize: "0.75rem", color: "var(--ft-text-muted)" }}
                >
                  重發驗證信 (Email)
                </label>
                <EmailInput
                  id={emailId}
                  autoComplete="email"
                  required
                  value={email}
                  onValueChange={setEmail}
                  suggestMode="always"
                  style={authFieldStyle}
                />
              </div>
              <button
                type="submit"
                className="ft-btn"
                disabled={resendPending}
                style={{ minHeight: 44 }}
              >
                {resendPending ? "發送中..." : "重新發送"}
              </button>
            </form>

            <Link
              to="/"
              className="ft-btn ft-btn-ghost"
              style={{
                minHeight: 44,
                textDecoration: "none",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                marginTop: 8,
              }}
            >
              返回首頁
            </Link>
          </>
        )}
      </div>
    </main>
  );
}
