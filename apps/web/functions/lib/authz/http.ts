/** HTTP session authorization guards for Pages Functions (`#fn/authz`). */

import { type AuthEnv, authenticate } from "#fn/authn";
import { type AuthzAuditResourceType, recordAuthzAuditEvent } from "./audit";
import { authorize } from "./authorize";
import type { Capability } from "./capabilities";
import type {
  AuthzDenyReason,
  AuthzResource,
  UserSessionPrincipal,
} from "./types";

function jsonError(message: string, status: number, code?: string): Response {
  return new Response(
    JSON.stringify(code ? { error: message, code } : { error: message }),
    {
      status,
      headers: { "Content-Type": "application/json" },
    },
  );
}

function defaultResourceForCapability(
  principal: UserSessionPrincipal,
  capability: Capability,
): AuthzResource {
  switch (capability) {
    case "personal.read":
    case "personal.tx.write":
    case "personal.tx.update":
    case "personal.categories.write":
    case "portfolio.read":
      return { kind: "personal", ownerUserId: principal.userId };
    case "account.session":
    case "account.export":
    case "agent.grant.manage":
      return { kind: "account", ownerUserId: principal.userId };
    case "ledger.read":
    case "ledger.expense.write":
    case "shared.write":
    case "shared.invite.manage":
      return { kind: "capability_only" };
  }
}

function auditMetaForResource(resource: AuthzResource): {
  resourceType: AuthzAuditResourceType;
  resourceId: string | null;
} {
  switch (resource.kind) {
    case "personal":
      return {
        resourceType: "personal",
        resourceId: resource.fundingId ?? null,
      };
    case "shared_container":
      return {
        resourceType: resource.containerKind,
        resourceId: resource.containerId,
      };
    case "account":
      return { resourceType: "account", resourceId: null };
    case "capability_only":
      return { resourceType: "capability_only", resourceId: null };
  }
}

function deniedResponse(reason: AuthzDenyReason): Response {
  if (reason === "not_member") {
    return jsonError("Not found", 404, "not_found");
  }
  return jsonError("Forbidden", 403, "forbidden");
}

/**
 * Evaluate a capability against the policy kernel for an already-authenticated
 * user session principal. Returns `null` when allowed, or a JSON error `Response`
 * (`404` for `not_member`, `403` for all other denials).
 */
export function authorizeSession(
  principal: UserSessionPrincipal,
  capability: Capability,
  resource?: AuthzResource,
): Response | null {
  const resolved =
    resource ?? defaultResourceForCapability(principal, capability);
  const decision = authorize(principal, capability, resolved);
  if (decision.allow) return null;
  return deniedResponse(decision.reason);
}

/**
 * Async variant of `authorizeSession` that awaits `recordAuthzAuditEvent` on
 * denial so Workers never drop unawaited audit writes.
 */
export async function authorizeSessionAudited(
  db: D1Database,
  principal: UserSessionPrincipal,
  capability: Capability,
  resource?: AuthzResource,
): Promise<Response | null> {
  const resolved =
    resource ?? defaultResourceForCapability(principal, capability);
  const decision = authorize(principal, capability, resolved);
  if (decision.allow) return null;
  const meta = auditMetaForResource(resolved);
  await recordAuthzAuditEvent(db, {
    userId: principal.userId,
    principalKind: principal.kind,
    grantId: null,
    capability,
    resourceType: meta.resourceType,
    resourceId: meta.resourceId,
    decision: "deny",
    reason: decision.reason,
  });
  return deniedResponse(decision.reason);
}

/**
 * Authenticate the request cookie session via `#fn/authn` and authorize the
 * requested capability via `#fn/authz`. Returns the `UserSessionPrincipal` on
 * success, or a `401` / `403` / `404` JSON `Response` on failure.
 */
export async function requireSessionCapability(
  request: Request,
  env: AuthEnv,
  capability: Capability,
  resource?: AuthzResource,
): Promise<UserSessionPrincipal | Response> {
  const principal = await authenticate(request, env);
  if (principal instanceof Response) return principal;
  const denied = await authorizeSessionAudited(
    env.DB,
    principal,
    capability,
    resource,
  );
  if (denied) return denied;
  return principal;
}
