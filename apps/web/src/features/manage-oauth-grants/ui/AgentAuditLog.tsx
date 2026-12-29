import type React from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  type AuthzAuditDecisionFilter,
  type AuthzAuditEventItem,
  fetchAuthzAuditEvents,
  type OAuthGrantListItem,
} from "@/shared/oauth/oauthApi";
import AppSelect, { type AppSelectOption } from "@/shared/ui/AppSelect";
import {
  capabilityLabel,
  denyReasonLabel,
  formatAuditTime,
  principalKindLabel,
  resourceTypeLabel,
} from "../lib/auditLabels";

export type AgentAuditLogProps = {
  grants: OAuthGrantListItem[];
};

const DECISION_VALUES: readonly AuthzAuditDecisionFilter[] = [
  "all",
  "deny",
  "allow",
];

export function AgentAuditLog({ grants }: AgentAuditLogProps) {
  const { t } = useTranslation("oauth");
  const mountedRef = useRef(true);
  const requestIdRef = useRef(0);

  const [events, setEvents] = useState<AuthzAuditEventItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [hasError, setHasError] = useState(false);
  const [decisionFilter, setDecisionFilter] =
    useState<AuthzAuditDecisionFilter>("all");
  const [grantFilter, setGrantFilter] = useState<string>("");

  const loadEvents = useCallback(
    async (decision: AuthzAuditDecisionFilter, grantId: string) => {
      const reqId = requestIdRef.current + 1;
      requestIdRef.current = reqId;
      setLoading(true);
      try {
        const list = await fetchAuthzAuditEvents({
          decision,
          grantId: grantId || undefined,
          limit: 50,
        });
        if (!mountedRef.current || reqId !== requestIdRef.current) return;
        setEvents(list);
        setHasError(false);
      } catch {
        if (!mountedRef.current || reqId !== requestIdRef.current) return;
        setHasError(true);
      } finally {
        if (mountedRef.current && reqId === requestIdRef.current) {
          setLoading(false);
        }
      }
    },
    [],
  );

  useEffect(() => {
    mountedRef.current = true;
    void loadEvents(decisionFilter, grantFilter);
    return () => {
      mountedRef.current = false;
    };
  }, [decisionFilter, grantFilter, loadEvents]);

  const grantOptions = useMemo<AppSelectOption[]>(() => {
    const map = new Map<string, string>();
    for (const grant of grants) {
      map.set(grant.id, grant.client_name);
    }
    for (const event of events) {
      if (!event.grant_id || map.has(event.grant_id)) continue;
      const base = event.client_name || event.grant_id;
      map.set(
        event.grant_id,
        event.grant_revoked ? `${base}${t("audit.revokedSuffix")}` : base,
      );
    }
    if (grantFilter && !map.has(grantFilter)) {
      map.set(grantFilter, grantFilter);
    }
    return [
      { value: "", label: t("audit.allAgents") },
      ...[...map.entries()].map(([value, label]) => ({ value, label })),
    ];
  }, [events, grantFilter, grants, t]);

  const isFiltered = decisionFilter !== "all" || grantFilter !== "";

  return (
    <section
      data-testid="agent-audit-log"
      style={{
        display: "flex",
        flexDirection: "column",
        gap: "12px",
        maxWidth: 640,
        marginTop: "20px",
        paddingTop: "16px",
        borderTop: "1px solid var(--ft-border-subtle)",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "flex-start",
          justifyContent: "space-between",
          gap: "12px",
          flexWrap: "wrap",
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
            {t("audit.title")}
          </h3>
          <p
            style={{
              margin: "6px 0 0",
              fontSize: "0.8rem",
              color: "var(--ft-text-muted)",
              lineHeight: 1.45,
            }}
          >
            {t("audit.intro")}
          </p>
        </div>
        <button
          type="button"
          data-testid="agent-audit-refresh-btn"
          className="ft-btn"
          disabled={loading}
          onClick={() => void loadEvents(decisionFilter, grantFilter)}
          style={refreshBtnStyle}
        >
          {loading ? t("audit.loading") : t("audit.refresh")}
        </button>
      </div>

      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: "8px",
          flexWrap: "wrap",
        }}
      >
        <fieldset
          aria-label={t("audit.decisionFilterAria")}
          style={{
            display: "inline-flex",
            gap: "6px",
            flexWrap: "wrap",
            margin: 0,
            padding: 0,
            border: "none",
          }}
        >
          {DECISION_VALUES.map((value) => {
            const active = decisionFilter === value;
            return (
              <button
                key={value}
                type="button"
                data-testid={`agent-audit-filter-${value}`}
                aria-pressed={active}
                onClick={() => setDecisionFilter(value)}
                style={{
                  ...filterBtnStyle,
                  background: active
                    ? "var(--ft-accent-soft)"
                    : "var(--ft-glass-bg)",
                  borderColor: active
                    ? "var(--ft-accent)"
                    : "var(--ft-border-subtle)",
                  color: active ? "var(--ft-accent)" : "var(--ft-text-muted)",
                }}
              >
                {t(`audit.decisions.${value}`)}
              </button>
            );
          })}
        </fieldset>

        <div style={{ minWidth: 180, flex: "1 1 180px", maxWidth: 260 }}>
          <AppSelect
            aria-label={t("audit.grantFilterAria")}
            value={grantFilter}
            onChange={setGrantFilter}
            options={grantOptions}
            placeholder={t("audit.allAgents")}
            style={{ minHeight: "var(--ft-touch-min, 44px)" }}
          />
        </div>
      </div>

      {hasError ? (
        <p
          role="alert"
          data-testid="agent-audit-error"
          style={{
            margin: 0,
            fontSize: "0.8rem",
            color: "var(--ft-danger-pale)",
          }}
        >
          {t("audit.error")}
        </p>
      ) : null}

      {loading && events.length === 0 ? (
        <p
          data-testid="agent-audit-loading"
          style={{
            margin: 0,
            fontSize: "0.8rem",
            color: "var(--ft-text-faint)",
          }}
        >
          {t("audit.loading")}
        </p>
      ) : events.length === 0 && !hasError ? (
        <p
          data-testid="agent-audit-empty"
          style={{
            margin: 0,
            fontSize: "0.8rem",
            color: "var(--ft-text-faint)",
          }}
        >
          {isFiltered ? t("audit.emptyFiltered") : t("audit.empty")}
        </p>
      ) : events.length > 0 ? (
        <ul
          style={{
            listStyle: "none",
            margin: 0,
            padding: 0,
            display: "flex",
            flexDirection: "column",
            gap: "6px",
          }}
        >
          {events.map((event) => {
            const isAllow = event.decision === "allow";
            const actorLabel = event.grant_id
              ? event.client_name || event.grant_id
              : principalKindLabel(event.principal_kind);
            const resourceBase = resourceTypeLabel(event.resource_type);
            const resourceText = event.resource_label
              ? t("audit.resourceWithLabel", {
                  type: resourceBase,
                  label: event.resource_label,
                })
              : resourceBase;
            return (
              <li
                key={event.id}
                data-testid={`agent-audit-event-${event.id}`}
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: "4px",
                  padding: "10px 12px",
                  borderRadius: "var(--ft-radius-md)",
                  border: "1px solid var(--ft-border-subtle)",
                  background: "var(--ft-glass-bg)",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: "8px",
                    flexWrap: "wrap",
                  }}
                >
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
                        fontSize: "0.85rem",
                        color: "var(--ft-text)",
                      }}
                    >
                      {capabilityLabel(event.capability)}
                    </span>
                    <span
                      style={{
                        fontSize: "0.7rem",
                        padding: "1px 6px",
                        borderRadius: "var(--ft-radius-sm)",
                        background: isAllow
                          ? "var(--ft-success-soft, var(--ft-accent-soft))"
                          : "var(--ft-danger-soft)",
                        color: isAllow
                          ? "var(--ft-success)"
                          : "var(--ft-danger-pale)",
                        fontWeight: 600,
                      }}
                    >
                      {isAllow
                        ? t("audit.decisions.allowBadge")
                        : t("audit.decisions.denyBadge")}
                    </span>
                  </div>
                  <span
                    style={{
                      fontSize: "0.72rem",
                      color: "var(--ft-text-faint)",
                    }}
                  >
                    {formatAuditTime(event.created_at)}
                  </span>
                </div>

                <div
                  style={{
                    fontSize: "0.75rem",
                    color: "var(--ft-text-muted)",
                    wordBreak: "break-word",
                  }}
                >
                  <span>{actorLabel}</span>
                  {event.grant_revoked ? (
                    <span
                      style={{
                        marginLeft: 6,
                        color: "var(--ft-text-faint)",
                      }}
                    >
                      {t("audit.revokedSuffix")}
                    </span>
                  ) : null}
                  <span> · {resourceText}</span>
                </div>

                {event.decision === "deny" && event.reason ? (
                  <div
                    style={{
                      fontSize: "0.74rem",
                      color: "var(--ft-danger-pale)",
                      wordBreak: "break-word",
                    }}
                  >
                    {t("audit.denyReasonPrefix")}
                    {denyReasonLabel(event.reason)}
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : null}
    </section>
  );
}

const filterBtnStyle: React.CSSProperties = {
  minHeight: "var(--ft-touch-min, 44px)",
  padding: "0 12px",
  borderRadius: "var(--ft-radius-md)",
  border: "1px solid var(--ft-border-subtle)",
  fontSize: "0.8rem",
  fontWeight: 600,
  cursor: "pointer",
  whiteSpace: "nowrap",
};

const refreshBtnStyle: React.CSSProperties = {
  minHeight: "var(--ft-touch-min, 44px)",
  padding: "0 14px",
  fontSize: "0.8rem",
  flexShrink: 0,
};
