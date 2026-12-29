/**
 * Browser-bound single-use `oidc_login_states` management (152-authn-oidc).
 */

import { hashToken, parseCookies } from "../session";

export const OIDC_STATE_COOKIE = "fin_tank_oidc_state";
export const OIDC_STATE_TTL_MS = 10 * 60 * 1000;

export type OidcFlowIntent = "sign_in" | "link" | "step_up";

export type OidcLoginStateRow = {
  state_hash: string;
  browser_token_hash: string;
  provider: string;
  intent: OidcFlowIntent;
  user_id: string | null;
  nonce: string;
  code_verifier: string;
  invite_token: string | null;
  redirect_to: string;
  expires_at: number;
  consumed_at: number | null;
  created_at: number;
};

const PLACEHOLDER_ORIGIN = "https://placeholder.local";

function hasUnsafeRedirectChars(value: string): boolean {
  if (value.includes("\\")) return true;
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f) return true;
  }
  return false;
}

/** Allow only safe same-origin relative paths starting with a single `/`. */
export function sanitizeOidcRedirect(
  raw: string | null | undefined,
  fallback: string,
): string {
  const value = (raw || "").trim();
  if (!value.startsWith("/") || value.startsWith("//")) {
    return fallback;
  }
  if (hasUnsafeRedirectChars(value)) {
    return fallback;
  }
  try {
    const decoded = decodeURIComponent(value);
    if (hasUnsafeRedirectChars(decoded)) {
      return fallback;
    }
  } catch {
    return fallback;
  }
  try {
    const parsed = new URL(value, PLACEHOLDER_ORIGIN);
    if (parsed.origin !== PLACEHOLDER_ORIGIN) {
      return fallback;
    }
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return fallback;
  }
}

export function oidcStateCookieHeader(
  browserToken: string,
  secure: boolean,
): string {
  const maxAgeSec = Math.floor(OIDC_STATE_TTL_MS / 1000);
  const parts = [
    `${OIDC_STATE_COOKIE}=${encodeURIComponent(browserToken)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${maxAgeSec}`,
  ];
  if (secure) parts.push("Secure");
  return parts.join("; ");
}

export function clearOidcStateCookieHeader(secure: boolean): string {
  const parts = [
    `${OIDC_STATE_COOKIE}=`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    "Max-Age=0",
  ];
  if (secure) parts.push("Secure");
  return parts.join("; ");
}

export function oidcStateTokenFromCookie(request: Request): string | null {
  const cookies = parseCookies(request);
  const token = cookies[OIDC_STATE_COOKIE];
  return token ? token : null;
}

export async function createOidcLoginState(
  db: D1Database,
  input: {
    state: string;
    browserToken: string;
    provider: string;
    intent: OidcFlowIntent;
    userId?: string | null;
    nonce: string;
    codeVerifier: string;
    inviteToken?: string | null;
    redirectTo: string;
    now?: number;
  },
): Promise<{ expiresAt: number }> {
  const now = input.now ?? Date.now();
  const expiresAt = now + OIDC_STATE_TTL_MS;
  const stateHash = await hashToken(input.state);
  const browserTokenHash = await hashToken(input.browserToken);

  await db
    .prepare("DELETE FROM oidc_login_states WHERE expires_at <= ?")
    .bind(now)
    .run();

  // Store SHA-256 hash of invite token (never plaintext) in `invite_token`.
  const trimmedInvite = input.inviteToken?.trim() || "";
  const storedInviteHash =
    trimmedInvite.length >= 32 ? await hashToken(trimmedInvite) : null;

  await db
    .prepare(
      `INSERT INTO oidc_login_states (
        state_hash, browser_token_hash, provider, intent, user_id,
        nonce, code_verifier, invite_token, redirect_to,
        expires_at, consumed_at, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?)`,
    )
    .bind(
      stateHash,
      browserTokenHash,
      input.provider,
      input.intent,
      input.userId ?? null,
      input.nonce,
      input.codeVerifier,
      storedInviteHash,
      input.redirectTo,
      expiresAt,
      now,
    )
    .run();

  return { expiresAt };
}

/**
 * Atomically consume a login state bound to state query param, browser cookie,
 * and provider id. Returns null on missing, expired, replayed, or mismatched state.
 */
export async function consumeOidcLoginState(
  db: D1Database,
  input: {
    state: string;
    browserToken: string;
    provider: string;
    now?: number;
  },
): Promise<OidcLoginStateRow | null> {
  if (!input.state || !input.browserToken || !input.provider) {
    return null;
  }
  const now = input.now ?? Date.now();
  const stateHash = await hashToken(input.state);
  const browserTokenHash = await hashToken(input.browserToken);

  const row = await db
    .prepare(
      `UPDATE oidc_login_states
       SET consumed_at = ?
       WHERE state_hash = ?
         AND browser_token_hash = ?
         AND provider = ?
         AND consumed_at IS NULL
         AND expires_at > ?
       RETURNING *`,
    )
    .bind(now, stateHash, browserTokenHash, input.provider, now)
    .first<OidcLoginStateRow>();

  return row ?? null;
}
