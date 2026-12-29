/**
 * Static server-side OpenID Connect provider allowlist & env resolution (152-authn-oidc).
 * Users can NEVER supply arbitrary issuer or discovery URLs.
 */

export type OidcProviderId = "google";

export type OidcProviderDefinition = {
  id: OidcProviderId;
  label: string;
  issuer: string;
  scopes: string;
  clientIdEnvKey: keyof OidcEnv;
  clientSecretEnvKey: keyof OidcEnv;
};

export type PublicOidcProvider = {
  id: OidcProviderId;
  label: string;
};

export type ResolvedOidcProvider = OidcProviderDefinition & {
  clientId: string;
  clientSecret: string;
};

export type OidcEnv = {
  DB: D1Database;
  OIDC_GOOGLE_CLIENT_ID?: string;
  OIDC_GOOGLE_CLIENT_SECRET?: string;
  OIDC_PUBLIC_ORIGIN?: string;
  PUBLIC_APP_ORIGIN?: string;
  REGISTER_MODE?: string;
  REGISTER_BOOTSTRAP_OPEN?: string;
};

const PROVIDER_ALLOWLIST: Record<OidcProviderId, OidcProviderDefinition> = {
  google: {
    id: "google",
    label: "Google",
    issuer: "https://accounts.google.com",
    scopes: "openid email profile",
    clientIdEnvKey: "OIDC_GOOGLE_CLIENT_ID",
    clientSecretEnvKey: "OIDC_GOOGLE_CLIENT_SECRET",
  },
};

export const OIDC_PROVIDER_IDS: readonly OidcProviderId[] = ["google"];

export function isAllowlistedOidcProvider(
  provider: string,
): provider is OidcProviderId {
  return Object.hasOwn(PROVIDER_ALLOWLIST, provider);
}

export function getOidcProviderDefinition(
  provider: string,
): OidcProviderDefinition | null {
  if (!isAllowlistedOidcProvider(provider)) return null;
  return PROVIDER_ALLOWLIST[provider];
}

export function getOidcProviderLabelByIssuer(issuer: string): {
  provider: string;
  label: string;
} {
  for (const def of Object.values(PROVIDER_ALLOWLIST)) {
    if (def.issuer === issuer) {
      return { provider: def.id, label: def.label };
    }
  }
  return { provider: "unknown", label: issuer };
}

export function resolveOidcProvider(
  env: OidcEnv,
  provider: string,
):
  | { ok: true; provider: ResolvedOidcProvider }
  | { ok: false; reason: "unknown_provider" | "unconfigured" } {
  const def = getOidcProviderDefinition(provider);
  if (!def) return { ok: false, reason: "unknown_provider" };

  const clientId = String(env[def.clientIdEnvKey] || "").trim();
  const clientSecret = String(env[def.clientSecretEnvKey] || "").trim();
  if (!clientId || !clientSecret) {
    return { ok: false, reason: "unconfigured" };
  }

  return {
    ok: true,
    provider: {
      ...def,
      clientId,
      clientSecret,
    },
  };
}

export function getConfiguredOidcProviders(env: OidcEnv): PublicOidcProvider[] {
  const configured: PublicOidcProvider[] = [];
  for (const id of OIDC_PROVIDER_IDS) {
    const resolved = resolveOidcProvider(env, id);
    if (resolved.ok) {
      configured.push({
        id: resolved.provider.id,
        label: resolved.provider.label,
      });
    }
  }
  return configured;
}

export function resolveOidcCallbackUrl(
  request: Request,
  env: OidcEnv,
  providerId: OidcProviderId,
): string {
  const configuredOrigin = (
    env.OIDC_PUBLIC_ORIGIN ||
    env.PUBLIC_APP_ORIGIN ||
    ""
  )
    .trim()
    .replace(/\/+$/, "");
  const origin = configuredOrigin || new URL(request.url).origin;
  return `${origin}/api/auth/oidc/${encodeURIComponent(providerId)}/callback`;
}
