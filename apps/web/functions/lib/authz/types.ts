/** Unified authorization principal, resource, and decision types (154-authz-policy-kernel). */

import type { UserSessionPrincipal } from "#fn/authn/types";
import type { SharedRole } from "#fn/sharing/types";

export type { UserSessionPrincipal };

export type GrantResourceConstraints = {
  ledgerIds?: readonly string[];
  fundingIds?: readonly string[];
  portfolioBookIds?: readonly string[];
};

export type OAuthGrantPrincipal = {
  kind: "oauth_grant";
  userId: string;
  clientId: string;
  grantId: string;
  scopes: string[];
  resource: string | null;
  resourceConstraints?: GrantResourceConstraints | null;
};

export type InviteTokenPrincipal = {
  kind: "invite_token";
  tokenHash: string;
  containerKind: "ledger" | "portfolio_book";
  containerId: string;
};

export type InternalPrincipal = {
  kind: "internal";
  source: "cron";
};

export type Principal =
  | UserSessionPrincipal
  | OAuthGrantPrincipal
  | InviteTokenPrincipal
  | InternalPrincipal;

export type PersonalResource = {
  kind: "personal";
  ownerUserId: string;
  fundingId?: string;
};

export type SharedContainerResource = {
  kind: "shared_container";
  containerKind: "ledger" | "portfolio_book";
  containerId: string;
  role: SharedRole | null;
  status?: string | null;
  sharingPaused?: boolean | number | null;
  /** Reserved for Slice 3 Owner switch; defaults to true when omitted. */
  allowExternalAgent?: boolean;
};

export type AccountResource = {
  kind: "account";
  ownerUserId?: string;
};

export type CapabilityOnlyResource = {
  kind: "capability_only";
};

export type AuthzResource =
  | PersonalResource
  | SharedContainerResource
  | AccountResource
  | CapabilityOnlyResource;

export type AuthzDenyReason =
  | "principal_not_allowed"
  | "missing_capability"
  | "not_owner"
  | "not_member"
  | "container_closed"
  | "sharing_paused"
  | "forbidden_role"
  | "external_agent_disabled"
  | "resource_constrained";

export type AuthorizationDecision =
  | { allow: true }
  | { allow: false; reason: AuthzDenyReason; requiredScope?: string };
