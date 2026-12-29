import { jsonOk } from "#fn/auth";
import {
  countUserSignInMethods,
  getConfiguredOidcProviders,
  getOidcProviderLabelByIssuer,
  isStepUpFresh,
  type OidcEnv,
  stepUpExpiresAt,
} from "#fn/authn";
import { requireSessionCapability } from "#fn/authz";

export const onRequestGet: PagesFunction<OidcEnv> = async (context) => {
  const { env, request } = context;
  const principal = await requireSessionCapability(
    request,
    env,
    "account.session",
  );
  if (principal instanceof Response) return principal;

  const [methods, rows] = await Promise.all([
    countUserSignInMethods(env.DB, principal.userId),
    env.DB.prepare(
      `SELECT id, issuer, email_snapshot, created_at
       FROM user_federated_identities
       WHERE user_id = ?
       ORDER BY created_at DESC`,
    )
      .bind(principal.userId)
      .all<{
        id: string;
        issuer: string;
        email_snapshot: string | null;
        created_at: number;
      }>(),
  ]);

  const identities = (rows.results || []).map((row) => {
    const info = getOidcProviderLabelByIssuer(row.issuer);
    return {
      id: row.id,
      provider: info.provider,
      providerLabel: info.label,
      issuer: row.issuer,
      emailSnapshot: row.email_snapshot,
      createdAt: row.created_at,
    };
  });

  const now = Date.now();
  const configuredProviders = getConfiguredOidcProviders(env);

  return jsonOk({
    hasPassword: methods.hasPassword,
    passkeyCount: methods.passkeyCount,
    identities,
    configuredProviders,
    stepUpValid: isStepUpFresh(principal.authenticatedAt, now),
    stepUpExpiresAt: stepUpExpiresAt(principal.authenticatedAt),
  });
};
