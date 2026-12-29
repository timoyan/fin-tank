/** D1 CRUD for OAuth AS entities */

import {
  ACCESS_TOKEN_TTL_MS,
  AUTH_CODE_TTL_MS,
  generateOpaqueToken,
  hashOpaqueToken,
  newOauthId,
  REFRESH_TOKEN_TTL_MS,
} from "#fn/oauth/tokens";

export type OAuthClientRow = {
  client_id: string;
  name: string;
  redirect_uris: string;
  is_active: number;
  created_at: number;
};

export type OAuthGrantRow = {
  id: string;
  user_id: string;
  client_id: string;
  scopes: string;
  resource_constraints: string | null;
  created_at: number;
  revoked_at: number | null;
};

export type AccessTokenRow = {
  token_hash: string;
  user_id: string;
  client_id: string;
  grant_id: string;
  scopes: string;
  resource: string | null;
  expires_at: number;
  revoked_at: number | null;
  created_at: number;
};

export function parseRedirectUris(json: string): string[] {
  try {
    const v = JSON.parse(json) as unknown;
    return Array.isArray(v) ? v.filter((u) => typeof u === "string") : [];
  } catch {
    return [];
  }
}

export async function insertClient(
  db: D1Database,
  input: {
    name: string;
    redirect_uris: string[];
  },
): Promise<OAuthClientRow> {
  const client_id = newOauthId("cli");
  const created_at = Date.now();
  const redirect_uris = JSON.stringify(input.redirect_uris);
  await db
    .prepare(
      `INSERT INTO oauth_clients (client_id, name, redirect_uris, is_active, created_at)
       VALUES (?, ?, ?, 1, ?)`,
    )
    .bind(client_id, input.name, redirect_uris, created_at)
    .run();
  return {
    client_id,
    name: input.name,
    redirect_uris,
    is_active: 1,
    created_at,
  };
}

export async function getClient(
  db: D1Database,
  clientId: string,
): Promise<OAuthClientRow | null> {
  return (
    (await db
      .prepare(
        `SELECT client_id, name, redirect_uris, is_active, created_at
         FROM oauth_clients WHERE client_id = ? LIMIT 1`,
      )
      .bind(clientId)
      .first<OAuthClientRow>()) || null
  );
}

export async function createGrant(
  db: D1Database,
  input: {
    userId: string;
    clientId: string;
    scopes: string;
    resourceConstraints?: string | null;
  },
): Promise<OAuthGrantRow> {
  const id = newOauthId("grt");
  const created_at = Date.now();
  const resource_constraints = input.resourceConstraints ?? null;
  await db
    .prepare(
      `INSERT INTO oauth_grants (id, user_id, client_id, scopes, resource_constraints, created_at, revoked_at)
       VALUES (?, ?, ?, ?, ?, ?, NULL)`,
    )
    .bind(
      id,
      input.userId,
      input.clientId,
      input.scopes,
      resource_constraints,
      created_at,
    )
    .run();
  return {
    id,
    user_id: input.userId,
    client_id: input.clientId,
    scopes: input.scopes,
    resource_constraints,
    created_at,
    revoked_at: null,
  };
}

export async function getActiveGrant(
  db: D1Database,
  userId: string,
  clientId: string,
): Promise<OAuthGrantRow | null> {
  return (
    (await db
      .prepare(
        `SELECT id, user_id, client_id, scopes, resource_constraints, created_at, revoked_at
         FROM oauth_grants
         WHERE user_id = ? AND client_id = ? AND revoked_at IS NULL
         LIMIT 1`,
      )
      .bind(userId, clientId)
      .first<OAuthGrantRow>()) || null
  );
}

export async function listActiveGrantsForUser(
  db: D1Database,
  userId: string,
): Promise<Array<OAuthGrantRow & { client_name: string }>> {
  const res = await db
    .prepare(
      `SELECT g.id, g.user_id, g.client_id, g.scopes, g.resource_constraints, g.created_at, g.revoked_at,
              c.name AS client_name
       FROM oauth_grants g
       JOIN oauth_clients c ON c.client_id = g.client_id
       WHERE g.user_id = ? AND g.revoked_at IS NULL
         AND g.client_id != 'chat-session'
       ORDER BY g.created_at DESC`,
    )
    .bind(userId)
    .all<OAuthGrantRow & { client_name: string }>();
  return res.results || [];
}

export async function revokeGrantAndTokens(
  db: D1Database,
  grantId: string,
  userId: string,
): Promise<boolean> {
  const now = Date.now();
  const grant = await db
    .prepare(
      "SELECT id FROM oauth_grants WHERE id = ? AND user_id = ? AND revoked_at IS NULL LIMIT 1",
    )
    .bind(grantId, userId)
    .first<{ id: string }>();
  if (!grant) return false;
  await db.batch([
    db
      .prepare("UPDATE oauth_grants SET revoked_at = ? WHERE id = ?")
      .bind(now, grantId),
    db
      .prepare(
        "UPDATE oauth_access_tokens SET revoked_at = ? WHERE grant_id = ? AND revoked_at IS NULL",
      )
      .bind(now, grantId),
    db
      .prepare(
        "UPDATE oauth_refresh_tokens SET revoked_at = ? WHERE grant_id = ? AND revoked_at IS NULL",
      )
      .bind(now, grantId),
  ]);
  return true;
}

/**
 * Atomically revokes all active external (non-`chat-session`) OAuth grants
 * and their associated access/refresh tokens for a user.
 */
export async function revokeAllGrantsForUser(
  db: D1Database,
  userId: string,
): Promise<number> {
  const now = Date.now();
  const results = await db.batch([
    db
      .prepare(
        `UPDATE oauth_access_tokens
         SET revoked_at = ?
         WHERE user_id = ? AND client_id != 'chat-session' AND revoked_at IS NULL`,
      )
      .bind(now, userId),
    db
      .prepare(
        `UPDATE oauth_refresh_tokens
         SET revoked_at = ?
         WHERE user_id = ? AND client_id != 'chat-session' AND revoked_at IS NULL`,
      )
      .bind(now, userId),
    db
      .prepare(
        `UPDATE oauth_grants
         SET revoked_at = ?
         WHERE user_id = ? AND client_id != 'chat-session' AND revoked_at IS NULL`,
      )
      .bind(now, userId),
  ]);
  return results[2]?.meta?.changes ?? 0;
}

/** FR-003a: revoke existing active grant for user+client, then caller inserts new. */
export async function revokeActiveGrantForClient(
  db: D1Database,
  userId: string,
  clientId: string,
): Promise<void> {
  const existing = await getActiveGrant(db, userId, clientId);
  if (existing) {
    await revokeGrantAndTokens(db, existing.id, userId);
  }
}

export async function insertAuthorizationCode(
  db: D1Database,
  input: {
    code: string;
    clientId: string;
    userId: string;
    grantId: string;
    redirectUri: string;
    scopes: string;
    codeChallenge: string;
    resource: string | null;
  },
): Promise<void> {
  const code_hash = await hashOpaqueToken(input.code);
  const now = Date.now();
  await db
    .prepare(
      `INSERT INTO oauth_authorization_codes
       (code_hash, client_id, user_id, grant_id, redirect_uri, scopes, code_challenge, resource, expires_at, used_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?)`,
    )
    .bind(
      code_hash,
      input.clientId,
      input.userId,
      input.grantId,
      input.redirectUri,
      input.scopes,
      input.codeChallenge,
      input.resource,
      now + AUTH_CODE_TTL_MS,
      now,
    )
    .run();
}

export type AuthorizationCodeRecord = {
  client_id: string;
  user_id: string;
  grant_id: string;
  redirect_uri: string;
  scopes: string;
  code_challenge: string;
  resource: string | null;
};

/** Read a still-valid code. Does not mark it used. */
export async function lookupAuthorizationCode(
  db: D1Database,
  code: string,
): Promise<AuthorizationCodeRecord | null> {
  const code_hash = await hashOpaqueToken(code);
  const now = Date.now();
  const row = await db
    .prepare(
      `SELECT client_id, user_id, grant_id, redirect_uri, scopes, code_challenge, resource
       FROM oauth_authorization_codes
       WHERE code_hash = ? AND used_at IS NULL AND expires_at > ?
       LIMIT 1`,
    )
    .bind(code_hash, now)
    .first<AuthorizationCodeRecord>();
  return row ?? null;
}

/** Mark a code used only after the caller has checked client, redirect, and PKCE. */
export async function markAuthorizationCodeUsed(
  db: D1Database,
  code: string,
): Promise<boolean> {
  const code_hash = await hashOpaqueToken(code);
  const now = Date.now();
  const marked = await db
    .prepare(
      `UPDATE oauth_authorization_codes SET used_at = ?
       WHERE code_hash = ? AND used_at IS NULL AND expires_at > ?`,
    )
    .bind(now, code_hash, now)
    .run();
  return Boolean(marked.meta.changes);
}

export async function issueTokenPair(
  db: D1Database,
  input: {
    userId: string;
    clientId: string;
    grantId: string;
    scopes: string;
    resource: string | null;
  },
): Promise<{
  access_token: string;
  refresh_token: string;
  expires_in: number;
  scope: string;
}> {
  const access_token = generateOpaqueToken();
  const refresh_token = generateOpaqueToken();
  const access_hash = await hashOpaqueToken(access_token);
  const refresh_hash = await hashOpaqueToken(refresh_token);
  const now = Date.now();
  await db.batch([
    db
      .prepare(
        `INSERT INTO oauth_access_tokens
         (token_hash, user_id, client_id, grant_id, scopes, resource, expires_at, revoked_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?)`,
      )
      .bind(
        access_hash,
        input.userId,
        input.clientId,
        input.grantId,
        input.scopes,
        input.resource,
        now + ACCESS_TOKEN_TTL_MS,
        now,
      ),
    db
      .prepare(
        `INSERT INTO oauth_refresh_tokens
         (token_hash, access_token_hash, grant_id, user_id, client_id, scopes, resource, expires_at, revoked_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, ?)`,
      )
      .bind(
        refresh_hash,
        access_hash,
        input.grantId,
        input.userId,
        input.clientId,
        input.scopes,
        input.resource,
        now + REFRESH_TOKEN_TTL_MS,
        now,
      ),
  ]);
  return {
    access_token,
    refresh_token,
    expires_in: Math.floor(ACCESS_TOKEN_TTL_MS / 1000),
    scope: input.scopes,
  };
}

export async function findValidAccessToken(
  db: D1Database,
  token: string,
): Promise<(AccessTokenRow & { resource_constraints: string | null }) | null> {
  const token_hash = await hashOpaqueToken(token);
  const now = Date.now();
  const row = await db
    .prepare(
      `SELECT token_hash, user_id, client_id, grant_id, scopes, resource, expires_at, revoked_at, created_at
       FROM oauth_access_tokens WHERE token_hash = ? LIMIT 1`,
    )
    .bind(token_hash)
    .first<AccessTokenRow>();
  if (!row || row.revoked_at != null || row.expires_at < now) return null;
  const grant = await db
    .prepare(
      "SELECT id, resource_constraints FROM oauth_grants WHERE id = ? AND revoked_at IS NULL LIMIT 1",
    )
    .bind(row.grant_id)
    .first<{ id: string; resource_constraints: string | null }>();
  if (!grant) return null;
  return {
    ...row,
    resource_constraints: grant.resource_constraints ?? null,
  };
}

export async function rotateRefreshToken(
  db: D1Database,
  refreshToken: string,
  clientId: string,
  resource: string | null,
): Promise<{
  access_token: string;
  refresh_token: string;
  expires_in: number;
  scope: string;
} | null> {
  const token_hash = await hashOpaqueToken(refreshToken);
  const now = Date.now();
  const row = await db
    .prepare(
      `SELECT token_hash, grant_id, user_id, client_id, scopes, resource, expires_at, revoked_at
       FROM oauth_refresh_tokens WHERE token_hash = ? LIMIT 1`,
    )
    .bind(token_hash)
    .first<{
      token_hash: string;
      grant_id: string;
      user_id: string;
      client_id: string;
      scopes: string;
      resource: string | null;
      expires_at: number;
      revoked_at: number | null;
    }>();
  if (
    !row ||
    row.revoked_at != null ||
    row.expires_at < now ||
    row.client_id !== clientId
  ) {
    return null;
  }
  const grant = await db
    .prepare(
      "SELECT id FROM oauth_grants WHERE id = ? AND revoked_at IS NULL LIMIT 1",
    )
    .bind(row.grant_id)
    .first<{ id: string }>();
  if (!grant) return null;

  const effectiveResource = resource ?? row.resource;
  if (row.resource && effectiveResource && row.resource !== effectiveResource) {
    return null;
  }

  await db
    .prepare(
      "UPDATE oauth_refresh_tokens SET revoked_at = ? WHERE token_hash = ?",
    )
    .bind(now, token_hash)
    .run();

  return issueTokenPair(db, {
    userId: row.user_id,
    clientId: row.client_id,
    grantId: row.grant_id,
    scopes: row.scopes,
    resource: effectiveResource,
  });
}

export async function revokeToken(
  db: D1Database,
  token: string,
  clientId: string,
): Promise<void> {
  const token_hash = await hashOpaqueToken(token);
  const now = Date.now();
  await db.batch([
    db
      .prepare(
        "UPDATE oauth_access_tokens SET revoked_at = ? WHERE token_hash = ? AND client_id = ? AND revoked_at IS NULL",
      )
      .bind(now, token_hash, clientId),
    db
      .prepare(
        "UPDATE oauth_refresh_tokens SET revoked_at = ? WHERE token_hash = ? AND client_id = ? AND revoked_at IS NULL",
      )
      .bind(now, token_hash, clientId),
  ]);
}
