import type React from "react";
import {
  startTransition,
  useActionState,
  useCallback,
  useEffect,
  useState,
} from "react";
import {
  fetchIdentities,
  type IdentitiesResponse,
} from "@/shared/auth/oidcApi";
import { StepUpModal } from "@/shared/auth/StepUpModal";
import {
  isStepUpRequiredError,
  revokeAllOAuthGrants,
} from "@/shared/auth/sessionOpsApi";
import { errorMessage } from "@/shared/lib/errorMessage";
import {
  listOAuthGrants,
  type OAuthGrantListItem,
  revokeOAuthGrant,
} from "@/shared/oauth/oauthApi";
import { AgentAuditLog } from "./AgentAuditLog";

function formatTime(ms: number): string {
  try {
    return new Date(ms).toLocaleString("zh-TW", { hour12: false });
  } catch {
    return String(ms);
  }
}

type Feedback = { kind: "error" | "success"; text: string };

export default function OAuthGrantsPanel() {
  const [grants, setGrants] = useState<OAuthGrantListItem[]>([]);
  const [listError, setListError] = useState<string | null>(null);
  const [revokingAll, setRevokingAll] = useState(false);
  const [revokeAllFeedback, setRevokeAllFeedback] = useState<Feedback | null>(
    null,
  );
  const [stepUpState, setStepUpState] = useState<{
    open: boolean;
    data: IdentitiesResponse | null;
  }>({ open: false, data: null });

  const refresh = useCallback(async () => {
    try {
      setGrants(await listOAuthGrants());
      setListError(null);
      return null;
    } catch (err) {
      const message = errorMessage(err, "無法載入授權列表");
      setListError(message);
      return message;
    }
  }, []);

  const [feedback, submitRevoke, isRevoking] = useActionState(
    async (
      _prev: Feedback | null,
      grant: OAuthGrantListItem,
    ): Promise<Feedback> => {
      try {
        await revokeOAuthGrant(grant.id);
        const refreshErr = await refresh();
        if (refreshErr) return { kind: "error", text: refreshErr };
        return { kind: "success", text: "已撤銷" };
      } catch (err) {
        return { kind: "error", text: errorMessage(err, "撤銷失敗") };
      }
    },
    null,
  );

  const banner: Feedback | null = listError
    ? { kind: "error", text: listError }
    : (revokeAllFeedback ?? feedback);

  useEffect(() => {
    void (async () => {
      await refresh();
    })();
  }, [refresh]);

  const handleRevoke = (grant: OAuthGrantListItem) => {
    if (
      !window.confirm(
        `撤銷「${grant.client_name}」的授權？該代理將立刻無法存取。`,
      )
    ) {
      return;
    }
    startTransition(() => {
      submitRevoke(grant);
    });
  };

  const runRevokeAll = async () => {
    setRevokingAll(true);
    setRevokeAllFeedback(null);
    try {
      const res = await revokeAllOAuthGrants();
      const refreshErr = await refresh();
      if (refreshErr) {
        setRevokeAllFeedback({ kind: "error", text: refreshErr });
      } else {
        setRevokeAllFeedback({
          kind: "success",
          text: `已撤銷全部 ${res.revoked_count} 個代理授權。`,
        });
      }
    } catch (err) {
      if (await isStepUpRequiredError(err)) {
        try {
          const identities = await fetchIdentities();
          setStepUpState({ open: true, data: identities });
        } catch {
          setRevokeAllFeedback({
            kind: "error",
            text: "請先重新驗證身份後再撤銷全部代理。",
          });
        }
        return;
      }
      setRevokeAllFeedback({
        kind: "error",
        text: errorMessage(err, "撤銷全部失敗"),
      });
    } finally {
      setRevokingAll(false);
    }
  };

  const handleRevokeAll = () => {
    if (revokingAll || isRevoking || grants.length === 0) return;
    if (
      !window.confirm(
        "撤銷全部 AI 代理／MCP 授權？所有外部代理將立刻無法存取。",
      )
    ) {
      return;
    }
    void runRevokeAll();
  };

  return (
    <div className="settings-section">
      <div
        style={{
          display: "flex",
          alignItems: "flex-start",
          justifyContent: "space-between",
          gap: 12,
          flexWrap: "wrap",
          marginBottom: 12,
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
          已授權的 AI 代理／MCP 客戶端。撤銷後其 access／refresh token
          立刻失效。
        </p>
        {grants.length > 0 ? (
          <button
            type="button"
            data-testid="revoke-all-oauth-grants-btn"
            disabled={revokingAll || isRevoking}
            onClick={handleRevokeAll}
            style={revokeBtn}
          >
            {revokingAll ? "撤銷中…" : "撤銷全部 Agent"}
          </button>
        ) : null}
      </div>

      {banner ? (
        <p
          role={banner.kind === "error" ? "alert" : undefined}
          style={{
            margin: "0 0 12px",
            fontSize: "0.75rem",
            color:
              banner.kind === "error"
                ? "var(--ft-danger-text)"
                : "var(--ft-success)",
          }}
        >
          {banner.text}
        </p>
      ) : null}

      {grants.length === 0 ? (
        listError ? null : (
          <p
            style={{
              margin: 0,
              fontSize: "0.85rem",
              color: "var(--ft-text-faint)",
            }}
          >
            目前沒有有效的代理授權。
          </p>
        )
      ) : (
        <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
          {grants.map((g) => (
            <li key={g.id} style={row}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontWeight: 600, fontSize: "0.9rem" }}>
                  {g.client_name}
                </div>
                <div
                  style={{ fontSize: "0.75rem", color: "var(--ft-text-muted)" }}
                >
                  {g.scopes.join(" · ") || "（無 scope）"}
                </div>
                {g.resource_constraints ? (
                  <div
                    data-testid={`grant-constraints-${g.id}`}
                    style={{
                      fontSize: "0.72rem",
                      color: "var(--ft-text-secondary)",
                      marginTop: 2,
                    }}
                  >
                    {g.resource_constraints.fundingIds !== undefined ? (
                      <span style={{ marginRight: 8 }}>
                        水箱：
                        {g.resource_constraints.fundingIds.length === 0
                          ? "無（禁止全部）"
                          : (g.constraint_labels?.fundings
                              .map((f) => f.name)
                              .join("、") ??
                            g.resource_constraints.fundingIds.join("、"))}
                      </span>
                    ) : null}
                    {g.resource_constraints.ledgerIds !== undefined ? (
                      <span>
                        共享帳本：
                        {g.resource_constraints.ledgerIds.length === 0
                          ? "無（禁止全部）"
                          : (g.constraint_labels?.ledgers
                              .map((l) => l.name)
                              .join("、") ??
                            g.resource_constraints.ledgerIds.join("、"))}
                      </span>
                    ) : null}
                  </div>
                ) : (
                  <div
                    style={{
                      fontSize: "0.72rem",
                      color: "var(--ft-text-faint)",
                      marginTop: 2,
                    }}
                  >
                    資源範圍：全部可用資源（不限縮）
                  </div>
                )}
                <div
                  style={{ fontSize: "0.7rem", color: "var(--ft-text-faint)" }}
                >
                  {formatTime(g.created_at)}
                </div>
              </div>
              <button
                type="button"
                disabled={isRevoking}
                onClick={() => handleRevoke(g)}
                style={revokeBtn}
              >
                {isRevoking ? "處理中…" : "撤銷"}
              </button>
            </li>
          ))}
        </ul>
      )}

      <AgentAuditLog grants={grants} />

      {stepUpState.data ? (
        <StepUpModal
          isOpen={stepUpState.open}
          onClose={() => setStepUpState((prev) => ({ ...prev, open: false }))}
          onVerified={() => {
            setStepUpState((prev) => ({ ...prev, open: false }));
            void runRevokeAll();
          }}
          hasPassword={stepUpState.data.hasPassword}
          passkeyCount={stepUpState.data.passkeyCount}
          linkedIdentities={stepUpState.data.identities}
          description="撤銷全部 AI/MCP Agent 授權屬於高風險操作，請先重新驗證身份（驗證後 10 分鐘內有效）。"
          oidcRedirect="/settings?settingsTab=agents"
        />
      ) : null}
    </div>
  );
}

const row: React.CSSProperties = {
  display: "flex",
  alignItems: "center",
  gap: 12,
  padding: "12px 0",
  borderBottom: "1px solid var(--ft-text-faint)",
  minHeight: 44,
};
const revokeBtn: React.CSSProperties = {
  minHeight: 44,
  minWidth: 72,
  padding: "0 14px",
  borderRadius: 8,
  border: "1px solid var(--ft-danger-text)",
  background: "transparent",
  color: "var(--ft-danger-pale)",
  cursor: "pointer",
  flexShrink: 0,
};
