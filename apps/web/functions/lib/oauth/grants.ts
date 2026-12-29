import type { GrantResourceConstraints } from "#fn/authz/types";
import { serializeResourceConstraints } from "#fn/oauth/constraints";
import { formatScopes, parseScopes } from "#fn/oauth/scopes";
/**
 * Replace-on-reconsent with union scope merging (156-agent-grant-hardening):
 * same user+client → existing active scopes are unioned with newly approved
 * scopes, latest resource_constraints are applied, and old tokens are revoked.
 */
import {
  createGrant,
  getActiveGrant,
  type OAuthGrantRow,
  revokeGrantAndTokens,
} from "#fn/oauth/store";

export async function replaceGrantOnReconsent(
  db: D1Database,
  input: {
    userId: string;
    clientId: string;
    scopes: readonly string[];
    resourceConstraints?: GrantResourceConstraints | null;
  },
): Promise<OAuthGrantRow> {
  const existing = await getActiveGrant(db, input.userId, input.clientId);
  const priorScopes = existing ? parseScopes(existing.scopes) : [];
  const mergedScopes = Array.from(new Set([...priorScopes, ...input.scopes]));

  if (existing) {
    await revokeGrantAndTokens(db, existing.id, input.userId);
  }

  return createGrant(db, {
    userId: input.userId,
    clientId: input.clientId,
    scopes: formatScopes(mergedScopes),
    resourceConstraints: serializeResourceConstraints(
      input.resourceConstraints ?? null,
    ),
  });
}
