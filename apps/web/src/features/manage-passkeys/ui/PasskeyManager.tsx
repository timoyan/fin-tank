import {
  browserSupportsWebAuthn,
  startRegistration,
} from "@simplewebauthn/browser";
import type React from "react";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  fetchIdentities,
  type IdentitiesResponse,
} from "@/shared/auth/oidcApi";
import {
  deletePasskey,
  isPasskeyCancellationError,
  listPasskeys,
  type PasskeyListItem,
  passkeyErrorMessage,
  requestPasskeyRegisterOptions,
  verifyPasskeyRegister,
} from "@/shared/auth/passkeyApi";
import { StepUpModal } from "@/shared/auth/StepUpModal";
import { isStepUpRequiredError } from "@/shared/auth/sessionOpsApi";
import { getActiveLocale } from "@/shared/i18n";
import { authFieldStyle, panelBtnCancel } from "@/shared/ui/panelControlStyles";

type Feedback = {
  kind: "status" | "error";
  text: string;
};

function formatTime(ms: number): string {
  try {
    return new Date(ms).toLocaleString(getActiveLocale(), { hour12: false });
  } catch {
    return String(ms);
  }
}

export type PasskeyManagerProps = {
  embedded?: boolean;
};

export function PasskeyManager({ embedded = false }: PasskeyManagerProps = {}) {
  const supported = browserSupportsWebAuthn();
  const mountedRef = useRef(true);
  const [passkeys, setPasskeys] = useState<PasskeyListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [deviceName, setDeviceName] = useState("");
  const [registering, setRegistering] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [stepUpState, setStepUpState] = useState<{
    open: boolean;
    data: IdentitiesResponse | null;
    retryAction: null | "register" | { kind: "delete"; pk: PasskeyListItem };
  }>({ open: false, data: null, retryAction: null });

  const openStepUp = async (
    retryAction: "register" | { kind: "delete"; pk: PasskeyListItem },
  ) => {
    try {
      const identities = await fetchIdentities();
      setStepUpState({ open: true, data: identities, retryAction });
      setFeedback(null);
    } catch {
      setFeedback({
        kind: "error",
        text: "請先重新驗證身份後再管理 Passkey。",
      });
    }
  };

  const refresh = useCallback(async (): Promise<boolean> => {
    try {
      const items = await listPasskeys();
      if (!mountedRef.current) return false;
      setPasskeys(items);
      return true;
    } catch (err) {
      if (!mountedRef.current) return false;
      setFeedback({
        kind: "error",
        text: await passkeyErrorMessage(err, "list"),
      });
      return false;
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

  const runRegister = async () => {
    if (!supported || registering) return;
    setRegistering(true);
    setFeedback(null);
    try {
      const { challengeId, options } = await requestPasskeyRegisterOptions();
      const attResp = await startRegistration({ optionsJSON: options });
      const created = await verifyPasskeyRegister(
        challengeId,
        attResp,
        deviceName.trim() || undefined,
      );
      if (!mountedRef.current) return;
      setDeviceName("");
      const refreshed = await refresh();
      if (!mountedRef.current) return;
      if (!refreshed) {
        setPasskeys((prev) => [
          created,
          ...prev.filter((item) => item.id !== created.id),
        ]);
      }
      setFeedback({
        kind: "status",
        text: `已新增 Passkey「${created.name}」。`,
      });
    } catch (err) {
      if (!mountedRef.current) return;
      if (isPasskeyCancellationError(err)) {
        setFeedback({ kind: "status", text: "已取消新增 Passkey" });
      } else if (await isStepUpRequiredError(err)) {
        await openStepUp("register");
      } else {
        setFeedback({
          kind: "error",
          text: await passkeyErrorMessage(err, "register"),
        });
      }
    } finally {
      if (mountedRef.current) {
        setRegistering(false);
      }
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    await runRegister();
  };

  const runDelete = async (pk: PasskeyListItem) => {
    setDeletingId(pk.id);
    setFeedback(null);
    try {
      await deletePasskey(pk.id);
      if (!mountedRef.current) return;
      const refreshed = await refresh();
      if (!mountedRef.current) return;
      if (!refreshed) {
        setPasskeys((prev) => prev.filter((item) => item.id !== pk.id));
      }
      setFeedback({ kind: "status", text: `已刪除「${pk.name}」。` });
    } catch (err) {
      if (!mountedRef.current) return;
      if (await isStepUpRequiredError(err)) {
        await openStepUp({ kind: "delete", pk });
      } else {
        setFeedback({
          kind: "error",
          text: await passkeyErrorMessage(err, "delete"),
        });
      }
    } finally {
      if (mountedRef.current) {
        setDeletingId(null);
      }
    }
  };

  const handleDelete = async (pk: PasskeyListItem) => {
    if (deletingId || registering) return;
    if (
      !window.confirm(
        `刪除 Passkey「${pk.name}」？刪除後無法再用它免密碼登入。`,
      )
    ) {
      return;
    }
    await runDelete(pk);
  };

  return (
    <section
      data-testid="passkey-manager"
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
          Passkey（生物辨識免密碼登入）
        </h3>
        <p
          style={{
            margin: "6px 0 0",
            fontSize: "0.8rem",
            color: "var(--ft-text-muted)",
            lineHeight: 1.45,
          }}
        >
          綁定後可用 Face ID、Touch ID 或 Windows Hello 一鍵登入，仍保留 Email
          與密碼作為備援。
        </p>
      </div>

      {!supported ? (
        <p
          style={{
            margin: 0,
            fontSize: "0.8rem",
            color: "var(--ft-text-muted)",
          }}
        >
          此瀏覽器或環境不支援 Passkey。
        </p>
      ) : (
        <form
          onSubmit={(e) => void handleRegister(e)}
          style={{ display: "flex", flexDirection: "column", gap: "10px" }}
        >
          <label style={{ fontSize: "0.75rem", color: "var(--ft-text-muted)" }}>
            裝置名稱（選填）
            <input
              type="text"
              maxLength={64}
              value={deviceName}
              onChange={(e) => setDeviceName(e.target.value)}
              placeholder="例如：MacBook Touch ID（選填）"
              disabled={registering}
              style={{ ...authFieldStyle, marginTop: 6 }}
            />
          </label>
          <button
            type="submit"
            className="ft-btn"
            disabled={registering}
            style={{ minHeight: 44 }}
          >
            {registering ? "請在裝置上完成驗證…" : "新增 Passkey"}
          </button>
        </form>
      )}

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
      ) : passkeys.length === 0 ? (
        <p
          style={{
            margin: 0,
            fontSize: "0.8rem",
            color: "var(--ft-text-faint)",
          }}
        >
          尚未註冊任何 Passkey。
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
          {passkeys.map((pk) => (
            <li
              key={pk.id}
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
                    display: "flex",
                    alignItems: "center",
                    gap: "8px",
                    flexWrap: "wrap",
                  }}
                >
                  <span
                    style={{
                      fontWeight: 600,
                      fontSize: "0.9rem",
                      color: "var(--ft-text)",
                    }}
                  >
                    {pk.name}
                  </span>
                  {pk.backed_up ? (
                    <span
                      style={{
                        fontSize: "0.7rem",
                        padding: "2px 6px",
                        borderRadius: "var(--ft-radius-sm)",
                        background: "var(--ft-accent-soft)",
                        color: "var(--ft-accent-text)",
                      }}
                    >
                      已同步
                    </span>
                  ) : null}
                </div>
                <div
                  style={{
                    fontSize: "0.75rem",
                    color: "var(--ft-text-muted)",
                    marginTop: "2px",
                  }}
                >
                  建立於 {formatTime(pk.created_at)}
                </div>
                <div
                  style={{
                    fontSize: "0.75rem",
                    color: "var(--ft-text-faint)",
                  }}
                >
                  {pk.last_used_at
                    ? `最後使用 ${formatTime(pk.last_used_at)}`
                    : "尚未使用"}
                </div>
              </div>
              <button
                type="button"
                disabled={deletingId !== null || registering}
                onClick={() => void handleDelete(pk)}
                style={{ ...panelBtnCancel, minHeight: 44 }}
              >
                {deletingId === pk.id ? "刪除中…" : "刪除"}
              </button>
            </li>
          ))}
        </ul>
      )}

      {stepUpState.data ? (
        <StepUpModal
          isOpen={stepUpState.open}
          onClose={() =>
            setStepUpState((prev) => ({
              ...prev,
              open: false,
              retryAction: null,
            }))
          }
          onVerified={() => {
            const action = stepUpState.retryAction;
            setStepUpState((prev) => ({
              ...prev,
              open: false,
              retryAction: null,
            }));
            if (action === "register") {
              void runRegister();
            } else if (action?.kind === "delete") {
              void runDelete(action.pk);
            }
          }}
          hasPassword={stepUpState.data.hasPassword}
          passkeyCount={stepUpState.data.passkeyCount}
          linkedIdentities={stepUpState.data.identities}
          description="新增或刪除 Passkey 屬於高風險操作，請先重新驗證身份（驗證後 10 分鐘內有效）。"
        />
      ) : null}
    </section>
  );
}
