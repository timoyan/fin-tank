/** Pure deterministic authorization policy decision point (154-authz-policy-kernel). */

import type { AuthUser } from "#fn/authn/types";
import { hasScope } from "#fn/oauth/scopes";
import {
  canManageInvites,
  canWriteSharedContainer,
  isSharedContainerClosed,
  isSharingPaused,
} from "#fn/sharing/writeAccess";
import {
  type Capability,
  oauthScopeForCapability,
  requiredCapabilityForMcpTool,
} from "./capabilities";
import type {
  AuthorizationDecision,
  AuthzResource,
  Principal,
  SharedContainerResource,
  UserSessionPrincipal,
} from "./types";

function normalizePausedFlag(
  paused: boolean | number | null | undefined,
): number | null {
  if (paused === true || paused === 1) return 1;
  if (paused === false || paused === 0) return 0;
  return null;
}

function authorizeSharedContainer(
  principal: Principal,
  capability: Capability,
  resource: SharedContainerResource,
): AuthorizationDecision {
  if (resource.role === null) {
    return { allow: false, reason: "not_member" };
  }

  if (principal.kind === "oauth_grant") {
    if (
      resource.containerKind === "ledger" &&
      principal.resourceConstraints?.ledgerIds !== undefined &&
      !principal.resourceConstraints.ledgerIds.includes(resource.containerId)
    ) {
      return { allow: false, reason: "resource_constrained" };
    }
    if (
      resource.containerKind === "portfolio_book" &&
      principal.resourceConstraints?.portfolioBookIds !== undefined &&
      !principal.resourceConstraints.portfolioBookIds.includes(
        resource.containerId,
      )
    ) {
      return { allow: false, reason: "resource_constrained" };
    }
    if (resource.allowExternalAgent === false) {
      return { allow: false, reason: "external_agent_disabled" };
    }
  }

  if (capability === "shared.invite.manage") {
    return canManageInvites(resource.role)
      ? { allow: true }
      : { allow: false, reason: "forbidden_role" };
  }

  if (capability === "ledger.expense.write" || capability === "shared.write") {
    const flags = {
      status: resource.status ?? null,
      sharing_paused: normalizePausedFlag(resource.sharingPaused),
    };
    if (isSharedContainerClosed(flags)) {
      return { allow: false, reason: "container_closed" };
    }
    if (isSharingPaused(flags) && resource.role !== "owner") {
      return { allow: false, reason: "sharing_paused" };
    }
    return canWriteSharedContainer(resource.role, flags)
      ? { allow: true }
      : { allow: false, reason: "forbidden_role" };
  }

  return { allow: true };
}

/**
 * Single deterministic authorization decision function.
 *
 * Evaluation order:
 * 1. Principal kind eligibility (only user_session and oauth_grant may hold user capabilities;
 *    never-delegable capabilities are denied for oauth_grant).
 * 2. Capability / OAuth scope grant check.
 * 3. Resource ownership / membership boundary (+ allowExternalAgent & resourceConstraints).
 * 4. Shared container role & lifecycle matrix (closed / paused / viewer / owner-only invites).
 */
export function authorize(
  principal: Principal,
  capability: Capability,
  resource: AuthzResource,
): AuthorizationDecision {
  // 1. Principal kind check
  if (principal.kind === "internal" || principal.kind === "invite_token") {
    return { allow: false, reason: "principal_not_allowed" };
  }

  // 2. Capability / scope grant
  if (principal.kind === "oauth_grant") {
    const requiredScope = oauthScopeForCapability(capability);
    if (!requiredScope) {
      return { allow: false, reason: "principal_not_allowed" };
    }
    if (!hasScope(principal.scopes, requiredScope)) {
      return {
        allow: false,
        reason: "missing_capability",
        requiredScope,
      };
    }
  }

  // 3. Resource boundary & 4. Shared container matrix
  switch (resource.kind) {
    case "capability_only":
      return { allow: true };

    case "account":
      if (
        resource.ownerUserId !== undefined &&
        resource.ownerUserId !== principal.userId
      ) {
        return { allow: false, reason: "not_owner" };
      }
      return { allow: true };

    case "personal":
      if (resource.ownerUserId !== principal.userId) {
        return { allow: false, reason: "not_owner" };
      }
      if (
        principal.kind === "oauth_grant" &&
        resource.fundingId !== undefined &&
        principal.resourceConstraints?.fundingIds !== undefined &&
        !principal.resourceConstraints.fundingIds.includes(resource.fundingId)
      ) {
        return { allow: false, reason: "resource_constrained" };
      }
      return { allow: true };

    case "shared_container":
      return authorizeSharedContainer(principal, capability, resource);
  }
}

/** Check whether a principal is authorized to see / invoke a named MCP tool. */
export function canCallMcpTool(
  principal: Principal,
  toolName: string,
): boolean {
  const capability = requiredCapabilityForMcpTool(toolName);
  if (!capability) return false;
  return authorize(principal, capability, { kind: "capability_only" }).allow;
}

/** Build a UserSessionPrincipal from an AuthUser (for legacy callers / tests). */
export function userSessionFromAuthUser(
  user: AuthUser,
  sessionId = "session",
  authenticatedAt = Date.now(),
): UserSessionPrincipal {
  return {
    kind: "user_session",
    userId: user.id,
    email: user.email,
    nickname: user.nickname,
    sessionId,
    authenticatedAt,
  };
}
