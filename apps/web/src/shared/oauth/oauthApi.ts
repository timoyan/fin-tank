import { api } from "@/shared/api/apiClient";

export type GrantResourceConstraints = {
  ledgerIds?: string[];
  fundingIds?: string[];
  portfolioBookIds?: string[];
};

export type OAuthConstraintLabels = {
  ledgers: Array<{ id: string; name: string }>;
  fundings: Array<{ id: string; name: string }>;
  portfolio_books?: Array<{ id: string; name: string }>;
};

export type OAuthGrantListItem = {
  id: string;
  client_id: string;
  client_name: string;
  scopes: string[];
  resource_constraints?: GrantResourceConstraints | null;
  constraint_labels?: OAuthConstraintLabels | null;
  created_at: number;
};

export type OAuthAvailableResources = {
  funding_locations: Array<{
    id: string;
    name: string;
    kind: string;
    currency?: string | null;
    bank_name?: string | null;
  }>;
  shared_ledgers: Array<{ id: string; name: string; role: string }>;
  shared_portfolio_books?: Array<{
    id: string;
    name: string;
    role: string;
    allow_mcp_access: number;
  }>;
};

export type OAuthClientInfo = {
  client_id: string;
  name: string;
  existing_grant?: {
    id: string;
    scopes: string[];
    resource_constraints: GrantResourceConstraints | null;
  } | null;
  available_resources?: OAuthAvailableResources;
};

export async function listOAuthGrants(): Promise<OAuthGrantListItem[]> {
  const res = await api
    .get("oauth/grants")
    .json<{ grants: OAuthGrantListItem[] }>();
  return res.grants || [];
}

export async function revokeOAuthGrant(grantId: string): Promise<void> {
  await api.post(`oauth/grants/${encodeURIComponent(grantId)}/revoke`);
}

export async function fetchOAuthClientPublic(
  clientId: string,
): Promise<OAuthClientInfo | null> {
  try {
    return await api
      .get("oauth/client", { searchParams: { client_id: clientId } })
      .json<OAuthClientInfo>();
  } catch {
    return null;
  }
}

export type AuthzAuditDecisionFilter = "all" | "allow" | "deny";

export type AuthzAuditEventItem = {
  id: string;
  principal_kind: string;
  grant_id: string | null;
  client_name: string | null;
  grant_revoked: boolean | null;
  capability: string;
  resource_type: string;
  resource_id: string | null;
  resource_label: string | null;
  decision: "allow" | "deny";
  reason: string | null;
  created_at: number;
};

export type AuthzAuditFilter = {
  decision?: AuthzAuditDecisionFilter;
  grantId?: string;
  limit?: number;
};

export async function fetchAuthzAuditEvents(
  filter?: AuthzAuditFilter,
): Promise<AuthzAuditEventItem[]> {
  const searchParams: Record<string, string> = {};
  if (filter?.decision === "allow" || filter?.decision === "deny") {
    searchParams.decision = filter.decision;
  }
  const grantId = filter?.grantId?.trim();
  if (grantId) {
    searchParams.grant_id = grantId;
  }
  if (typeof filter?.limit === "number" && Number.isFinite(filter.limit)) {
    searchParams.limit = String(Math.trunc(filter.limit));
  }
  const res = await api
    .get("oauth/audit-events", { searchParams })
    .json<{ events: AuthzAuditEventItem[] }>();
  return res.events || [];
}

export async function submitOAuthConsent(body: {
  client_id: string;
  redirect_uri: string;
  scope: string;
  state: string;
  code_challenge: string;
  code_challenge_method: string;
  resource?: string;
  approve: boolean;
  resource_constraints?: GrantResourceConstraints | null;
}): Promise<{
  redirect_to: string;
  grant_id?: string;
  scopes?: string[];
  resource_constraints?: GrantResourceConstraints | null;
}> {
  return api.post("oauth/consent", { json: body }).json();
}
