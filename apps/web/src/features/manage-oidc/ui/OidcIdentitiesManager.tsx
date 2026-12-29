import { useCallback, useEffect, useRef, useState } from "react";
import {
  cancelPendingOidcLink,
  confirmPendingOidcLink,
  fetchIdentities,
  fetchPendingOidcLink,
  type IdentitiesResponse,
  oidcApiErrorMessage,
  oidcCallbackErrorMessage,
  oidcStartUrl,
  type PendingOidcLinkInfo,
  unlinkIdentity,
} from "@/shared/auth/oidcApi";
import { StepUpModal } from "@/shared/auth/StepUpModal";
import { isStepUpRequiredError } from "@/shared/auth/sessionOpsApi";
import { panelBtnCancel } from "@/shared/ui/panelControlStyles";

type Feedback = {
  kind: "status" | "error";
  text: string;
};

function readOidcSettingsQueryFeedback(): Feedback | null {
  try {
    const params = new URLSearchParams(window.location.search);
    const err = params.get("oidc_error");
    const status = params.get("oidc_status");
    const stepUp = params.get("oidc_step_up");
    const pending = params.get("oidc_pending");
    if (err || status || stepUp || pending) {
      params.delete("oidc_error");
      params.delete("oidc_status");
      params.delete("oidc_step_up");
      params.delete("oidc_pending");
      const nextSearch = params.toString();
      const nextUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ""}${window.location.hash}`;
      window.history.replaceState({}, "", nextUrl);
    }
    if (err) return { kind: "error", text: oidcCallbackErrorMessage(err) };
    if (status === "linked") {
      return { kind: "status", text: "已成功連結第三方帳號，並登出其他裝置。" };
    }
    if (status === "already_linked") {
      return { kind: "status", text: "此第三方帳號已經連結至目前帳號。" };
    }
    if (stepUp === "ok") {
      return {
        kind: "status",
        text: "身份驗證成功（10 分鐘內可直接連結第三方帳號）。",
      };
    }
  } catch {
    // ignore URL errors
  }
  return null;
}

export type OidcIdentitiesManagerProps = {
  embedded?: boolean;
};

export function OidcIdentitiesManager({
  embedded = false,
}: OidcIdentitiesManagerProps = {}) {
  const mountedRef = useRef(true);
  const [data, setData] = useState<IdentitiesResponse | null>(null);
  const [pendingLink, setPendingLink] = useState<PendingOidcLinkInfo | null>(
    null,
  );
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [stepUpOpen, setStepUpOpen] = useState(false);
  const [feedback, setFeedback] = useState<Feedback | null>(
    readOidcSettingsQueryFeedback,
  );

  const refresh = useCallback(async () => {
    try {
      const [identitiesData, pendingData] = await Promise.all([
        fetchIdentities(),
        fetchPendingOidcLink(),
      ]);
      if (!mountedRef.current) return;
      setData(identitiesData);
      setPendingLink(pendingData);
    } catch (err) {
      if (!mountedRef.current) return;
      setFeedback({
        kind: "error",
        text: await oidcApiErrorMessage(err),
      });
    } finally {
      if (mountedRef.current) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    void refresh();
    return () => {
      mountedRef.current = false;
    };
  }, [refresh]);

  const totalMethods = data
    ? (data.hasPassword ? 1 : 0) + data.passkeyCount + data.identities.length
    : 0;
  const canUnlink = totalMethods > 1;

  const handleStartLink = (providerId: string) => {
    if (!data) return;
    if (!data.stepUpValid || data.stepUpExpiresAt <= Date.now()) {
      setStepUpOpen(true);
      return;
    }
    window.location.assign(
      oidcStartUrl(providerId, {
        intent: "link",
        redirect: "/settings?settingsTab=password",
      }),
    );
  };

  const handleUnlink = async (id: string, label: string) => {
    if (busyId || !canUnlink) return;
    if (data && (!data.stepUpValid || data.stepUpExpiresAt <= Date.now())) {
      setStepUpOpen(true);
      return;
    }
    if (
      !window.confirm(
        `解除連結 ${label}？解除後將登出其他裝置，且無法再以此帳號登入。`,
      )
    ) {
      return;
    }
    setBusyId(id);
    setFeedback(null);
    try {
      await unlinkIdentity(id);
      if (!mountedRef.current) return;
      await refresh();
      setFeedback({ kind: "status", text: `已解除連結 ${label}。` });
    } catch (err) {
      if (!mountedRef.current) return;
      if (await isStepUpRequiredError(err)) {
        setStepUpOpen(true);
        return;
      }
      setFeedback({
        kind: "error",
        text: await oidcApiErrorMessage(err),
      });
    } finally {
      if (mountedRef.current) setBusyId(null);
    }
  };

  const handleConfirmPending = async () => {
    if (busyId) return;
    setBusyId("pending-confirm");
    setFeedback(null);
    try {
      await confirmPendingOidcLink();
      if (!mountedRef.current) return;
      setPendingLink(null);
      await refresh();
      setFeedback({
        kind: "status",
        text: "已確認並連結第三方帳號，並登出其他裝置。",
      });
    } catch (err) {
      if (!mountedRef.current) return;
      setFeedback({
        kind: "error",
        text: await oidcApiErrorMessage(err),
      });
    } finally {
      if (mountedRef.current) setBusyId(null);
    }
  };

  const handleCancelPending = async () => {
    if (busyId) return;
    setBusyId("pending-cancel");
    setFeedback(null);
    try {
      await cancelPendingOidcLink();
      if (!mountedRef.current) return;
      setPendingLink(null);
      setFeedback({ kind: "status", text: "已取消此次第三方帳號連結。" });
    } catch (err) {
      if (!mountedRef.current) return;
      setFeedback({
        kind: "error",
        text: await oidcApiErrorMessage(err),
      });
    } finally {
      if (mountedRef.current) setBusyId(null);
    }
  };

  return (
    <section
      data-testid="oidc-identities-manager"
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
      <div>
        <h3
          style={{
            margin: 0,
            fontSize: "0.95rem",
            fontWeight: 600,
            color: "var(--ft-text)",
          }}
        >
          第三方登入（OpenID Connect）
        </h3>
        <p
          style={{
            margin: "6px 0 0",
            fontSize: "0.8rem",
            color: "var(--ft-text-muted)",
            lineHeight: 1.45,
          }}
        >
          可連結 Google 等第三方帳號快速登入，並保留至少一種登入方式以防鎖帳。
        </p>
      </div>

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

      {pendingLink ? (
        <div
          data-testid="oidc-email-mismatch-panel"
          style={{
            padding: "12px",
            borderRadius: "var(--ft-radius-md)",
            border: "1px solid var(--ft-accent-soft)",
            background: "var(--ft-glass-bg)",
            display: "flex",
            flexDirection: "column",
            gap: "8px",
          }}
        >
          <p
            style={{
              margin: 0,
              fontSize: "0.85rem",
              fontWeight: 600,
              color: "var(--ft-text)",
            }}
          >
            確認連結不同 Email 的 {pendingLink.providerLabel} 帳號
          </p>
          <p
            style={{
              margin: 0,
              fontSize: "0.8rem",
              color: "var(--ft-text-secondary)",
              lineHeight: 1.45,
            }}
          >
            目前 Fin Tank 帳號：{pendingLink.accountEmail}
            <br />
            {pendingLink.providerLabel} 帳號：{pendingLink.idpEmail}
            <br />
            確認後不會變更你的 Fin Tank 主信箱。
          </p>
          <div style={{ display: "flex", gap: "8px" }}>
            <button
              type="button"
              className="ft-btn"
              disabled={busyId !== null}
              onClick={() => void handleConfirmPending()}
              style={{ minHeight: 40 }}
            >
              確認連結
            </button>
            <button
              type="button"
              disabled={busyId !== null}
              onClick={() => void handleCancelPending()}
              style={{ ...panelBtnCancel, minHeight: 40 }}
            >
              取消
            </button>
          </div>
        </div>
      ) : null}

      {loading ? (
        <p
          style={{
            margin: 0,
            fontSize: "0.8rem",
            color: "var(--ft-text-faint)",
          }}
        >
          載入中…
        </p>
      ) : !data ? null : (
        <>
          {data.identities.length === 0 ? (
            <p
              style={{
                margin: 0,
                fontSize: "0.8rem",
                color: "var(--ft-text-faint)",
              }}
            >
              尚未連結任何第三方登入帳號。
            </p>
          ) : (
            <ul
              style={{
                listStyle: "none",
                margin: 0,
                padding: 0,
                display: "flex",
                flexDirection: "column",
                gap: "8px",
              }}
            >
              {data.identities.map((item) => (
                <li
                  key={item.id}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "12px",
                    padding: "10px 12px",
                    borderRadius: "var(--ft-radius-md)",
                    border: "1px solid var(--ft-border-subtle)",
                    background: "var(--ft-glass-bg)",
                  }}
                >
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div
                      style={{
                        fontWeight: 600,
                        fontSize: "0.9rem",
                        color: "var(--ft-text)",
                      }}
                    >
                      {item.providerLabel}
                    </div>
                    {item.emailSnapshot ? (
                      <div
                        style={{
                          fontSize: "0.75rem",
                          color: "var(--ft-text-muted)",
                        }}
                      >
                        {item.emailSnapshot}
                      </div>
                    ) : null}
                  </div>
                  <button
                    type="button"
                    disabled={!canUnlink || busyId !== null}
                    title={
                      canUnlink
                        ? undefined
                        : "必須保留至少一種登入方式，無法解除最後一個連結"
                    }
                    onClick={() =>
                      void handleUnlink(item.id, item.providerLabel)
                    }
                    style={{ ...panelBtnCancel, minHeight: 40 }}
                  >
                    {busyId === item.id ? "解除中…" : "解除連結"}
                  </button>
                </li>
              ))}
            </ul>
          )}

          {!canUnlink && data.identities.length > 0 ? (
            <p
              style={{
                margin: 0,
                fontSize: "0.75rem",
                color: "var(--ft-warning)",
              }}
            >
              目前僅剩此登入方式，請先設定密碼或 Passkey 後再解除連結。
            </p>
          ) : null}

          {data.configuredProviders.length > 0 ? (
            <div
              style={{ display: "flex", flexDirection: "column", gap: "8px" }}
            >
              {data.configuredProviders.map((provider) => (
                <button
                  key={provider.id}
                  type="button"
                  className="ft-btn"
                  data-testid={`oidc-link-${provider.id}`}
                  disabled={busyId !== null}
                  onClick={() => handleStartLink(provider.id)}
                  style={{ minHeight: 44 }}
                >
                  連結 {provider.label} 帳號
                </button>
              ))}
            </div>
          ) : (
            <p
              style={{
                margin: 0,
                fontSize: "0.75rem",
                color: "var(--ft-text-faint)",
              }}
            >
              此環境尚未設定可用的第三方登入供應商。
            </p>
          )}
        </>
      )}

      {data ? (
        <StepUpModal
          isOpen={stepUpOpen}
          onClose={() => setStepUpOpen(false)}
          onVerified={(expiresAt) => {
            setData((prev) =>
              prev
                ? { ...prev, stepUpValid: true, stepUpExpiresAt: expiresAt }
                : prev,
            );
            setStepUpOpen(false);
            setFeedback({
              kind: "status",
              text: "身份驗證成功（10 分鐘內可直接連結第三方帳號）。",
            });
          }}
          hasPassword={data.hasPassword}
          passkeyCount={data.passkeyCount}
          linkedIdentities={data.identities}
        />
      ) : null}
    </section>
  );
}
