import type React from "react";
import {
  startTransition,
  useActionState,
  useCallback,
  useEffect,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import {
  fetchIdentities,
  type IdentitiesResponse,
} from "@/shared/auth/oidcApi";
import { StepUpModal } from "@/shared/auth/StepUpModal";
import {
  isStepUpRequiredError,
  revokeAllOAuthGrants,
} from "@/shared/auth/sessionOpsApi";
import { getActiveLocale, i18n } from "@/shared/i18n";
import { errorMessage } from "@/shared/lib/errorMessage";
import {
  listOAuthGrants,
  type OAuthGrantListItem,
  revokeOAuthGrant,
} from "@/shared/oauth/oauthApi";
import { AgentAuditLog } from "./AgentAuditLog";

function formatTime(ms: number): string {
  try {
    return new Date(ms).toLocaleString(getActiveLocale(), { hour12: false });
  } catch {
    return String(ms);
  }
}

type Feedback = { kind: "error" | "success"; text: string };

export default function OAuthGrantsPanel() {
  const { t } = useTranslation("oauth");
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
      const message = errorMessage(
        err,
        i18n.t("oauth:grants.errors.loadFailed"),
      );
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
        return { kind: "success", text: t("grants.revoked") };
      } catch (err) {
        return {
          kind: "error",
          text: errorMessage(err, t("grants.errors.revokeFailed")),
        };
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
      !window.confirm(t("grants.confirmRevoke", { name: grant.client_name }))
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
          text: t("grants.revokedAllCount", { count: res.revoked_count }),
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
            text: t("grants.stepUpRequired"),
          });
        }
        return;
      }
      setRevokeAllFeedback({
        kind: "error",
        text: errorMessage(err, t("grants.errors.revokeAllFailed")),
      });
    } finally {
      setRevokingAll(false);
    }
  };

  const handleRevokeAll = () => {
    if (revokingAll || isRevoking || grants.length === 0) return;
    if (!window.confirm(t("grants.confirmRevokeAll"))) {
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
          {t("grants.intro")}
        </p>
        {grants.length > 0 ? (
          <button
            type="button"
            data-testid="revoke-all-oauth-grants-btn"
            disabled={revokingAll || isRevoking}
            onClick={handleRevokeAll}
            style={revokeBtn}
          >
            {revokingAll ? t("grants.revoking") : t("grants.revokeAll")}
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
            {t("grants.empty")}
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
                  {g.scopes.join(" · ") || t("grants.noScope")}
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
                        {t("grants.tanksLabel")}
                        {g.resource_constraints.fundingIds.length === 0
                          ? t("grants.noneBlockedAll")
                          : (g.constraint_labels?.fundings
                              .map((f) => f.name)
                              .join(t("grants.listSeparator")) ??
                            g.resource_constraints.fundingIds.join(
                              t("grants.listSeparator"),
                            ))}
                      </span>
                    ) : null}
                    {g.resource_constraints.ledgerIds !== undefined ? (
                      <span style={{ marginRight: 8 }}>
                        {t("grants.ledgersLabel")}
                        {g.resource_constraints.ledgerIds.length === 0
                          ? t("grants.noneBlockedAll")
                          : (g.constraint_labels?.ledgers
                              .map((l) => l.name)
                              .join(t("grants.listSeparator")) ??
                            g.resource_constraints.ledgerIds.join(
                              t("grants.listSeparator"),
                            ))}
                      </span>
                    ) : null}
                    {g.resource_constraints.portfolioBookIds !== undefined ? (
                      <span>
                        {t("grants.portfolioBooksLabel")}
                        {g.resource_constraints.portfolioBookIds.length === 0
                          ? t("grants.noneBlockedAll")
                          : (g.constraint_labels?.portfolio_books
                              ?.map((b) => b.name)
                              .join(t("grants.listSeparator")) ??
                            g.resource_constraints.portfolioBookIds.join(
                              t("grants.listSeparator"),
                            ))}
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
                    {t("grants.unrestricted")}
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
                {isRevoking ? t("grants.processing") : t("grants.revoke")}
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
          description={t("grants.stepUpDescription")}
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
