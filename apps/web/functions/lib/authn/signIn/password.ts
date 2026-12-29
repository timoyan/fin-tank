/**
 * Password sign-in flow (151-authn-identity):
 * - Looks up `users` LEFT JOIN `user_password_credentials`
 * - Always runs constant-time password verification against DUMMY_PASSWORD_HASH when absent
 * - Transparently re-hashes legacy PBKDF2 / weaker scrypt hashes to current scrypt format
 * - Issues session via unified `issueSession()`
 */

import {
  DUMMY_PASSWORD_HASH,
  hashPassword,
  needsPasswordRehash,
  verifyPassword,
} from "../password";
import { issueSession } from "../session";
import type { IssuedSession } from "../types";

export type SignInWithPasswordResult =
  | IssuedSession
  | { ok: false; reason: "invalid_credentials" }
  | { ok: false; reason: "email_not_verified" }
  | { ok: false; reason: "account_disabled" };

export async function signInWithPassword(
  db: D1Database,
  email: string,
  password: string,
  request: Request,
): Promise<SignInWithPasswordResult> {
  const row = await db
    .prepare(
      `SELECT
         u.id AS id,
         u.email AS email,
         u.nickname AS nickname,
         u.email_verified AS email_verified,
         u.status AS status,
         c.password_hash AS password_hash
       FROM users u
       LEFT JOIN user_password_credentials c ON c.user_id = u.id
       WHERE u.email = ?
       LIMIT 1`,
    )
    .bind(email)
    .first<{
      id: string;
      email: string;
      nickname: string | null;
      email_verified: number;
      status: string;
      password_hash: string | null;
    }>();

  const storedHash = row?.password_hash ?? DUMMY_PASSWORD_HASH;
  const passwordValid = await verifyPassword(password, storedHash);
  if (!row?.password_hash || !passwordValid) {
    return { ok: false, reason: "invalid_credentials" };
  }

  if (row.status !== "active") {
    return { ok: false, reason: "account_disabled" };
  }
  if (row.email_verified !== 1) {
    return { ok: false, reason: "email_not_verified" };
  }

  if (needsPasswordRehash(row.password_hash)) {
    const upgraded = await hashPassword(password);
    await db
      .prepare(
        `UPDATE user_password_credentials
         SET password_hash = ?, updated_at = ?
         WHERE user_id = ?`,
      )
      .bind(upgraded, Date.now(), row.id)
      .run();
  }

  const issued = await issueSession(db, row.id, request);
  if (!issued.ok) {
    return { ok: false, reason: "account_disabled" };
  }
  return issued;
}
