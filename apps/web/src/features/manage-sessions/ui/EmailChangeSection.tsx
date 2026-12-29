import type React from "react";
import { useState } from "react";
import {
  fetchIdentities,
  type IdentitiesResponse,
  oidcApiErrorMessage,
} from "@/shared/auth/oidcApi";
import { StepUpModal } from "@/shared/auth/StepUpModal";
import {
  isStepUpRequiredError,
  requestEmailChange,
} from "@/shared/auth/sessionOpsApi";
import { authFieldStyle } from "@/shared/ui/panelControlStyles";

export type EmailChangeSectionProps = {
  currentEmail: string;
  embedded?: boolean;
  onCancel?: () => void;
};

type Feedback = {
  kind: "status" | "error";
  text: string;
  previewLink?: string;
};

export function EmailChangeSection({
  currentEmail,
  embedded = false,
  onCancel,
}: EmailChangeSectionProps) {
  const [newEmail, setNewEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [stepUpState, setStepUpState] = useState<{
    open: boolean;
    data: IdentitiesResponse | null;
  }>({ open: false, data: null });

  const submitRequest = async (emailValue: string) => {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await requestEmailChange(emailValue);
      setNewEmail("");
      setFeedback({
        kind: "status",
        text: "已寄出驗證信至新信箱，請於 1 小時內點擊確認連結以完成變更。",
        previewLink: res.preview_link,
      });
    } catch (err) {
      if (await isStepUpRequiredError(err)) {
        try {
          const identities = await fetchIdentities();
          setStepUpState({ open: true, data: identities });
        } catch {
          setFeedback({
            kind: "error",
            text: "請先重新驗證身份後再變更信箱。",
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
    const trimmed = newEmail.trim();
    if (!trimmed || busy) return;
    await submitRequest(trimmed);
  };

  return (
    <section
      data-testid="email-change-section"
      style={{
        display: "flex",
        flexDirection: "column",
        gap: "12px",
        ...(embedded
          ? null
          : {
              maxWidth: 420,
              paddingTop: "16px",
              borderTop: "1px solid var(--ft-border-subtle)",
            }),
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
          變更需先重新驗證身份，並點擊寄送至新信箱的確認連結。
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
            變更帳號信箱
          </h3>
          <p
            style={{
              margin: "6px 0 0",
              fontSize: "0.8rem",
              color: "var(--ft-text-muted)",
              lineHeight: 1.45,
            }}
          >
            目前信箱：{currentEmail}
            。變更需先重新驗證身份，並點擊寄送至新信箱的確認連結。
          </p>
        </div>
      )}

      <form
        onSubmit={(e) => void handleSubmit(e)}
        style={{ display: "flex", flexDirection: "column", gap: "10px" }}
      >
        <label style={{ fontSize: "0.75rem", color: "var(--ft-text-muted)" }}>
          新信箱地址
          <input
            type="email"
            autoComplete="email"
            className="ark-input"
            value={newEmail}
            disabled={busy}
            onChange={(e) => setNewEmail(e.target.value)}
            placeholder="new@example.com"
            style={{ ...authFieldStyle, marginTop: 6 }}
          />
        </label>
        <div className="settings-security-form-actions">
          <button
            type="submit"
            className="ft-btn"
            disabled={busy || !newEmail.trim()}
            style={{ minHeight: embedded ? undefined : 44 }}
          >
            {busy ? "寄送中…" : "寄送變更確認信"}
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
        <div
          role={feedback.kind === "error" ? "alert" : "status"}
          style={{
            fontSize: "0.8rem",
            color:
              feedback.kind === "error"
                ? "var(--ft-danger-pale)"
                : "var(--ft-success)",
            display: "flex",
            flexDirection: "column",
            gap: "6px",
          }}
        >
          <span>{feedback.text}</span>
          {feedback.previewLink ? (
            <a
              href={feedback.previewLink}
              style={{
                color: "var(--ft-accent)",
                wordBreak: "break-all",
              }}
            >
              開發預覽連結：{feedback.previewLink}
            </a>
          ) : null}
        </div>
      ) : null}

      {stepUpState.data ? (
        <StepUpModal
          isOpen={stepUpState.open}
          onClose={() => setStepUpState((prev) => ({ ...prev, open: false }))}
          onVerified={() => {
            setStepUpState((prev) => ({ ...prev, open: false }));
            const trimmed = newEmail.trim();
            if (trimmed) {
              void submitRequest(trimmed);
            }
          }}
          hasPassword={stepUpState.data.hasPassword}
          passkeyCount={stepUpState.data.passkeyCount}
          linkedIdentities={stepUpState.data.identities}
          description="變更帳號信箱屬於高風險操作，請先重新驗證身份（驗證後 10 分鐘內有效）。"
        />
      ) : null}
    </section>
  );
}
