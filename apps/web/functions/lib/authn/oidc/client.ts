/**
 * `openid-client` v6 adapter (152-authn-oidc).
 * Enforces `enableNonRepudiationChecks()` (JWKS signature verification),
 * strict boolean `email_verified === true`, and discards access/refresh tokens.
 */

import * as client from "openid-client";
import type { ResolvedOidcProvider } from "./providers";

export type OidcVerifiedIdentity = {
  issuer: string;
  subject: string;
  email: string;
  emailVerified: true;
  name: string | null;
};

export type OidcAuthorizationRequest = {
  authorizationUrl: string;
  nonce: string;
  codeVerifier: string;
};

export type OidcClientAdapter = {
  buildAuthorizationUrl(input: {
    provider: ResolvedOidcProvider;
    redirectUri: string;
    state: string;
    nonce?: string;
    codeVerifier?: string;
    promptLogin?: boolean;
  }): Promise<OidcAuthorizationRequest>;
  exchangeCallback(input: {
    provider: ResolvedOidcProvider;
    redirectUri: string;
    callbackUrl: URL;
    expectedState: string;
    expectedNonce: string;
    codeVerifier: string;
    requireFreshAuthSinceMs?: number;
  }): Promise<OidcVerifiedIdentity>;
};

export class OidcClaimValidationError extends Error {
  readonly code: "email_unverified" | "invalid_claims";

  constructor(code: "email_unverified" | "invalid_claims", message: string) {
    super(message);
    this.code = code;
    this.name = "OidcClaimValidationError";
  }
}

/**
 * Strictly validate ID token claims.
 * `email_verified` MUST be boolean `true` (rejects missing, `false`, `"true"`, `1`, etc.).
 */
export function validateOidcIdTokenClaims(
  claims: Record<string, unknown> | undefined,
  expectedIssuer: string,
  options?: { requireFreshAuthSinceMs?: number },
): OidcVerifiedIdentity {
  if (!claims) {
    throw new OidcClaimValidationError(
      "invalid_claims",
      "Missing ID token claims",
    );
  }

  const issuer = typeof claims.iss === "string" ? claims.iss.trim() : "";
  const subject = typeof claims.sub === "string" ? claims.sub.trim() : "";
  const rawEmail = typeof claims.email === "string" ? claims.email.trim() : "";
  const email = rawEmail.toLowerCase();
  const rawName = typeof claims.name === "string" ? claims.name.trim() : "";

  if (!issuer || issuer !== expectedIssuer) {
    throw new OidcClaimValidationError(
      "invalid_claims",
      "ID token issuer mismatch",
    );
  }
  if (!subject) {
    throw new OidcClaimValidationError(
      "invalid_claims",
      "Missing ID token sub",
    );
  }
  if (claims.email_verified !== true) {
    throw new OidcClaimValidationError(
      "email_unverified",
      "Provider email_verified claim must be boolean true",
    );
  }
  if (!email?.includes("@")) {
    throw new OidcClaimValidationError(
      "invalid_claims",
      "Missing or invalid email claim",
    );
  }

  if (options?.requireFreshAuthSinceMs !== undefined) {
    const authTime = claims.auth_time;
    const minAuthTimeSec = Math.floor(options.requireFreshAuthSinceMs / 1000);
    if (
      typeof authTime !== "number" ||
      !Number.isFinite(authTime) ||
      authTime < minAuthTimeSec
    ) {
      throw new OidcClaimValidationError(
        "invalid_claims",
        "Fresh authentication (auth_time) is required for step-up",
      );
    }
  }

  return {
    issuer,
    subject,
    email,
    emailVerified: true,
    name: rawName || null,
  };
}

// Module-scope OIDC discovery Configuration cache (keyed by issuer + clientId).
const discoveryConfigCache = new Map<string, Promise<client.Configuration>>();

export function resetOidcDiscoveryCacheForTesting(): void {
  discoveryConfigCache.clear();
}

async function discoverProviderConfig(
  provider: ResolvedOidcProvider,
): Promise<client.Configuration> {
  const cacheKey = `${provider.issuer}::${provider.clientId}`;
  const existing = discoveryConfigCache.get(cacheKey);
  if (existing) {
    return existing;
  }

  const pending = (async () => {
    const config = await client.discovery(
      new URL(provider.issuer),
      provider.clientId,
      provider.clientSecret,
    );
    // CRITICAL: Require JWKS signature verification on every ID token.
    client.enableNonRepudiationChecks(config);
    return config;
  })();

  discoveryConfigCache.set(cacheKey, pending);
  try {
    return await pending;
  } catch (err) {
    discoveryConfigCache.delete(cacheKey);
    throw err;
  }
}

const defaultAdapter: OidcClientAdapter = {
  async buildAuthorizationUrl({
    provider,
    redirectUri,
    state,
    nonce: providedNonce,
    codeVerifier: providedVerifier,
    promptLogin,
  }) {
    const config = await discoverProviderConfig(provider);
    const codeVerifier = providedVerifier ?? client.randomPKCECodeVerifier();
    const codeChallenge = await client.calculatePKCECodeChallenge(codeVerifier);
    const nonce = providedNonce ?? client.randomNonce();

    const params: Record<string, string> = {
      redirect_uri: redirectUri,
      scope: provider.scopes,
      response_type: "code",
      code_challenge: codeChallenge,
      code_challenge_method: "S256",
      state,
      nonce,
    };
    if (promptLogin) {
      params.prompt = "login";
      params.max_age = "0";
    }

    const url = client.buildAuthorizationUrl(config, params);

    return {
      authorizationUrl: url.href,
      nonce,
      codeVerifier,
    };
  },

  async exchangeCallback({
    provider,
    redirectUri,
    callbackUrl,
    expectedState,
    expectedNonce,
    codeVerifier,
    requireFreshAuthSinceMs,
  }) {
    const config = await discoverProviderConfig(provider);
    const tokens = await client.authorizationCodeGrant(
      config,
      callbackUrl,
      {
        pkceCodeVerifier: codeVerifier,
        expectedNonce,
        expectedState,
        idTokenExpected: true,
        ...(requireFreshAuthSinceMs !== undefined ? { maxAge: 0 } : {}),
      },
      {
        redirect_uri: redirectUri,
      },
    );

    // Extract ID token claims and discard access/refresh tokens immediately.
    const claims = tokens.claims();
    return validateOidcIdTokenClaims(
      claims as Record<string, unknown> | undefined,
      provider.issuer,
      { requireFreshAuthSinceMs },
    );
  },
};

let testAdapterOverride: OidcClientAdapter | null = null;

/** Test-only hook for deterministic Vitest API tests without live IdP calls. */
export function setOidcClientAdapterForTesting(
  adapter: OidcClientAdapter | null,
): void {
  testAdapterOverride = adapter;
}

function getActiveAdapter(): OidcClientAdapter {
  return testAdapterOverride ?? defaultAdapter;
}

export function buildOidcAuthorizationUrl(
  input: Parameters<OidcClientAdapter["buildAuthorizationUrl"]>[0],
): Promise<OidcAuthorizationRequest> {
  return getActiveAdapter().buildAuthorizationUrl(input);
}

export function exchangeOidcCallback(
  input: Parameters<OidcClientAdapter["exchangeCallback"]>[0],
): Promise<OidcVerifiedIdentity> {
  return getActiveAdapter().exchangeCallback(input);
}

export function generateOidcOpaqueToken(): string {
  return client.randomState();
}
