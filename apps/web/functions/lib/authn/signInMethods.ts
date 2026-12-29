/**
 * Sign-in method counter for lockout-prevention checks (152-authn-oidc).
 * Ensures every active account keeps >= 1 active sign-in method (password, Passkey, or OIDC).
 *
 * Counts all stored `user_federated_identities` bindings regardless of whether an
 * issuer's credentials are currently configured, so temporarily unconfigured issuers
 * do not bypass lockout protection.
 */

export type UserSignInMethodsCount = {
  hasPassword: boolean;
  passkeyCount: number;
  oidcCount: number;
  total: number;
};

export async function countUserSignInMethods(
  db: D1Database,
  userId: string,
): Promise<UserSignInMethodsCount> {
  const [pwRow, pkRow, oidcRow] = await Promise.all([
    db
      .prepare(
        "SELECT 1 AS ok FROM user_password_credentials WHERE user_id = ? LIMIT 1",
      )
      .bind(userId)
      .first<{ ok: number }>(),
    db
      .prepare("SELECT COUNT(*) AS n FROM user_passkeys WHERE user_id = ?")
      .bind(userId)
      .first<{ n: number }>(),
    db
      .prepare(
        "SELECT COUNT(*) AS n FROM user_federated_identities WHERE user_id = ?",
      )
      .bind(userId)
      .first<{ n: number }>(),
  ]);

  const hasPassword = Boolean(pwRow?.ok);
  const passkeyCount = Number(pkRow?.n ?? 0);
  const oidcCount = Number(oidcRow?.n ?? 0);
  const total = (hasPassword ? 1 : 0) + passkeyCount + oidcCount;

  return { hasPassword, passkeyCount, oidcCount, total };
}
