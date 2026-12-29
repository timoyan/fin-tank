/**
 * Unverified registration expiration (1 hour) & D1-safe child-row purge (152-authn-oidc).
 * Preserves `registration_invites` consumption state (no FK constraint).
 */

export const UNVERIFIED_REGISTRATION_TTL_MS = 60 * 60 * 1000;

export function isUnverifiedAccountExpired(
  user: { email_verified: number; created_at: number },
  now = Date.now(),
): boolean {
  if (user.email_verified !== 0) return false;
  return user.created_at <= now - UNVERIFIED_REGISTRATION_TTL_MS;
}

/**
 * Atomically purge an expired unverified user and its child rows.
 * All child deletes are guarded by `EXISTS` on the unverified expired user row
 * so a concurrently verified account is NEVER purged.
 */
export async function purgeExpiredUnverifiedUserById(
  db: D1Database,
  userId: string,
  now = Date.now(),
): Promise<boolean> {
  const cutoff = now - UNVERIFIED_REGISTRATION_TTL_MS;
  const guard =
    "EXISTS (SELECT 1 FROM users WHERE id = ? AND email_verified = 0 AND created_at <= ?)";

  const results = await db.batch([
    db
      .prepare(
        `DELETE FROM email_verification_tokens WHERE user_id = ? AND ${guard}`,
      )
      .bind(userId, userId, cutoff),
    db
      .prepare(
        `DELETE FROM password_reset_tokens WHERE user_id = ? AND ${guard}`,
      )
      .bind(userId, userId, cutoff),
    db
      .prepare(`DELETE FROM tank_types WHERE user_id = ? AND ${guard}`)
      .bind(userId, userId, cutoff),
    db
      .prepare(
        `DELETE FROM user_password_credentials WHERE user_id = ? AND ${guard}`,
      )
      .bind(userId, userId, cutoff),
    db
      .prepare(`DELETE FROM user_passkeys WHERE user_id = ? AND ${guard}`)
      .bind(userId, userId, cutoff),
    db
      .prepare(`DELETE FROM sessions WHERE user_id = ? AND ${guard}`)
      .bind(userId, userId, cutoff),
    db
      .prepare(
        `DELETE FROM user_federated_identities WHERE user_id = ? AND ${guard}`,
      )
      .bind(userId, userId, cutoff),
    db
      .prepare(
        `DELETE FROM oidc_pending_links WHERE target_user_id = ? AND ${guard}`,
      )
      .bind(userId, userId, cutoff),
    db
      .prepare(`DELETE FROM oidc_login_states WHERE user_id = ? AND ${guard}`)
      .bind(userId, userId, cutoff),
    db
      .prepare(
        "DELETE FROM users WHERE id = ? AND email_verified = 0 AND created_at <= ?",
      )
      .bind(userId, cutoff),
  ]);

  const deleteUserResult = results[results.length - 1];
  return (deleteUserResult?.meta?.changes ?? 0) > 0;
}

export async function purgeExpiredUnverifiedUserByEmail(
  db: D1Database,
  email: string,
  now = Date.now(),
): Promise<boolean> {
  const row = await db
    .prepare(
      "SELECT id, email_verified, created_at FROM users WHERE email = ? LIMIT 1",
    )
    .bind(email)
    .first<{ id: string; email_verified: number; created_at: number }>();

  if (!row || !isUnverifiedAccountExpired(row, now)) {
    return false;
  }

  return purgeExpiredUnverifiedUserById(db, row.id, now);
}
