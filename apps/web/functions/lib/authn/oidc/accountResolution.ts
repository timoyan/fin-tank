/**
 * OIDC sign-in account resolution (152-authn-oidc):
 *  1. Existing `(issuer, subject)` link -> issue session if active & verified.
 *  2. Purge expired unverified registration (1-hour TTL) before email collision check.
 *  3. Verified account email collision -> create browser-bound `collision` pending link.
 *  4. Non-expired unverified account -> atomic D1-batch takeover with EXISTS guards;
 *     concurrent verification falls back to verified-account collision flow.
 *  5. Unused email -> enforce REGISTER_MODE (`open`/`invite`/`closed` + bootstrap_open),
 *     create passwordless verified user + federated identity + default tank_types.
 */

import {
  checkRegistrationInviteHashIsValid,
  consumeRegistrationInviteByHash,
  countUsers,
  isBootstrapOpen,
  parseRegisterMode,
} from "#fn/registrationInvites";
import { normalizeNickname } from "../normalize";
import { newId } from "../session";
import { purgeExpiredUnverifiedUserByEmail } from "../unverifiedExpiry";
import type { OidcVerifiedIdentity } from "./client";
import { createOidcPendingLink } from "./pendingLink";
import type { OidcEnv, ResolvedOidcProvider } from "./providers";

export type OidcSignInResolution =
  | {
      kind: "signed_in";
      userId: string;
      takenOver: boolean;
      created: boolean;
    }
  | {
      kind: "collision_pending";
      pendingLinkId: string;
      cookieToken: string;
      expiresAt: number;
    }
  | {
      kind: "error";
      code: "sign_in_failed" | "registration_restricted" | "account_ineligible";
    };

async function bootstrapDefaultTankTypes(
  db: D1Database,
  userId: string,
  now: number,
): Promise<void> {
  await db.batch([
    db
      .prepare(
        `INSERT OR IGNORE INTO tank_types
         (user_id, id, name, classification, can_payoff, can_use_for_investment, updated_at, is_deleted)
         VALUES (?, 'cash', '現金水箱', 'asset', 0, 1, ?, 0)`,
      )
      .bind(userId, now),
    db
      .prepare(
        `INSERT OR IGNORE INTO tank_types
         (user_id, id, name, classification, can_payoff, can_use_for_investment, updated_at, is_deleted)
         VALUES (?, 'credit_card', '信用卡水箱', 'liability', 1, 0, ?, 0)`,
      )
      .bind(userId, now),
  ]);
}

async function createCollisionPendingResult(
  db: D1Database,
  input: {
    targetUserId: string;
    providerId: string;
    identity: OidcVerifiedIdentity;
    now: number;
  },
): Promise<OidcSignInResolution> {
  const pending = await createOidcPendingLink(db, {
    kind: "collision",
    targetUserId: input.targetUserId,
    provider: input.providerId,
    issuer: input.identity.issuer,
    subject: input.identity.subject,
    emailSnapshot: input.identity.email,
    now: input.now,
  });
  return {
    kind: "collision_pending",
    pendingLinkId: pending.id,
    cookieToken: pending.cookieToken,
    expiresAt: pending.expiresAt,
  };
}

/**
 * Atomic D1-batch takeover of a non-expired unverified shell.
 * Every statement is guarded by `EXISTS (SELECT 1 FROM users WHERE id = ? AND email_verified = 0 AND status = 'active')`.
 */
async function attemptAtomicUnverifiedTakeover(
  db: D1Database,
  input: {
    userId: string;
    identity: OidcVerifiedIdentity;
    now: number;
  },
): Promise<boolean> {
  const guard =
    "EXISTS (SELECT 1 FROM users WHERE id = ? AND email_verified = 0 AND status = 'active')";
  const fid = newId("fid");
  const nextNickname = normalizeNickname(
    input.identity.name || "",
    input.identity.email,
  );

  const results = await db.batch([
    db
      .prepare(
        `DELETE FROM user_password_credentials WHERE user_id = ? AND ${guard}`,
      )
      .bind(input.userId, input.userId),
    db
      .prepare(`DELETE FROM user_passkeys WHERE user_id = ? AND ${guard}`)
      .bind(input.userId, input.userId),
    db
      .prepare(
        `DELETE FROM email_verification_tokens WHERE user_id = ? AND ${guard}`,
      )
      .bind(input.userId, input.userId),
    db
      .prepare(
        `DELETE FROM password_reset_tokens WHERE user_id = ? AND ${guard}`,
      )
      .bind(input.userId, input.userId),
    db
      .prepare(`DELETE FROM sessions WHERE user_id = ? AND ${guard}`)
      .bind(input.userId, input.userId),
    db
      .prepare(
        `INSERT INTO user_federated_identities (id, user_id, issuer, subject, email_snapshot, created_at)
         SELECT ?, ?, ?, ?, ?, ?
         WHERE ${guard}
         ON CONFLICT(issuer, subject) DO NOTHING`,
      )
      .bind(
        fid,
        input.userId,
        input.identity.issuer,
        input.identity.subject,
        input.identity.email,
        input.now,
        input.userId,
      ),
    db
      .prepare(
        `UPDATE users
         SET email_verified = 1, nickname = ?
         WHERE id = ? AND email_verified = 0 AND status = 'active'
           AND EXISTS (
             SELECT 1 FROM user_federated_identities
             WHERE user_id = ? AND issuer = ? AND subject = ?
           )`,
      )
      .bind(
        nextNickname,
        input.userId,
        input.userId,
        input.identity.issuer,
        input.identity.subject,
      ),
  ]);

  const updateUserResult = results[results.length - 1];
  return (updateUserResult?.meta?.changes ?? 0) > 0;
}

export async function resolveOidcSignIn(
  env: OidcEnv,
  input: {
    provider: ResolvedOidcProvider;
    identity: OidcVerifiedIdentity;
    inviteToken?: string | null;
    now?: number;
  },
): Promise<OidcSignInResolution> {
  const now = input.now ?? Date.now();
  const db = env.DB;
  const { identity, provider } = input;

  // 1. Existing (issuer, subject) binding -> direct login check.
  const linked = await db
    .prepare(
      `SELECT fi.user_id, u.status, u.email_verified
       FROM user_federated_identities fi
       INNER JOIN users u ON u.id = fi.user_id
       WHERE fi.issuer = ? AND fi.subject = ?
       LIMIT 1`,
    )
    .bind(identity.issuer, identity.subject)
    .first<{ user_id: string; status: string; email_verified: number }>();

  if (linked) {
    if (linked.status !== "active" || linked.email_verified !== 1) {
      return { kind: "error", code: "account_ineligible" };
    }
    return {
      kind: "signed_in",
      userId: linked.user_id,
      takenOver: false,
      created: false,
    };
  }

  // 2. Purge any expired unverified shell before checking email collision.
  await purgeExpiredUnverifiedUserByEmail(db, identity.email, now);

  // 3. Check if an account already exists with this email.
  const existing = await db
    .prepare(
      `SELECT id, email_verified, status
       FROM users
       WHERE email = ?
       LIMIT 1`,
    )
    .bind(identity.email)
    .first<{ id: string; email_verified: number; status: string }>();

  if (existing) {
    if (existing.status !== "active") {
      return { kind: "error", code: "account_ineligible" };
    }

    if (existing.email_verified === 1) {
      return createCollisionPendingResult(db, {
        targetUserId: existing.id,
        providerId: provider.id,
        identity,
        now,
      });
    }

    // Non-expired unverified shell -> atomic takeover.
    const takenOver = await attemptAtomicUnverifiedTakeover(db, {
      userId: existing.id,
      identity,
      now,
    });
    if (takenOver) {
      return {
        kind: "signed_in",
        userId: existing.id,
        takenOver: true,
        created: false,
      };
    }

    // Concurrent verification or status change occurred -> re-check.
    const refreshed = await db
      .prepare(
        "SELECT id, email_verified, status FROM users WHERE id = ? LIMIT 1",
      )
      .bind(existing.id)
      .first<{ id: string; email_verified: number; status: string }>();

    if (refreshed?.status === "active" && refreshed.email_verified === 1) {
      return createCollisionPendingResult(db, {
        targetUserId: refreshed.id,
        providerId: provider.id,
        identity,
        now,
      });
    }
    return { kind: "error", code: "sign_in_failed" };
  }

  // 4. Unused email -> enforce REGISTER_MODE.
  const mode = parseRegisterMode(env.REGISTER_MODE);
  if (mode === "closed") {
    return { kind: "error", code: "registration_restricted" };
  }

  let needsInviteConsumption = false;
  const inviteTokenHash = (input.inviteToken || "").trim();
  if (mode === "invite") {
    const userCount = await countUsers(db);
    const bootstrap = isBootstrapOpen(
      mode,
      env.REGISTER_BOOTSTRAP_OPEN,
      userCount,
    );
    if (!bootstrap) {
      const valid = await checkRegistrationInviteHashIsValid(
        db,
        inviteTokenHash,
      );
      if (!valid) {
        return { kind: "error", code: "registration_restricted" };
      }
      needsInviteConsumption = true;
    }
  }

  const userId = newId("user");
  const nickname = normalizeNickname(identity.name || "", identity.email);
  const fid = newId("fid");

  if (needsInviteConsumption) {
    // Batch invite consumption + user + identity creation atomically so a
    // UNIQUE conflict on users.email / (issuer, subject) does NOT burn the invite.
    const consumed = await consumeRegistrationInviteByHash(
      db,
      inviteTokenHash,
      userId,
    );
    if (!consumed) {
      return { kind: "error", code: "registration_restricted" };
    }
  }

  try {
    await db.batch([
      db
        .prepare(
          `INSERT INTO users (id, email, nickname, email_verified, status, created_at)
           VALUES (?, ?, ?, 1, 'active', ?)`,
        )
        .bind(userId, identity.email, nickname, now),
      db
        .prepare(
          `INSERT INTO user_federated_identities (id, user_id, issuer, subject, email_snapshot, created_at)
           VALUES (?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          fid,
          userId,
          identity.issuer,
          identity.subject,
          identity.email,
          now,
        ),
    ]);
  } catch {
    if (needsInviteConsumption) {
      // Best-effort release of the invite if concurrent registration won the email race.
      await db
        .prepare(
          `UPDATE registration_invites
           SET status = 'pending', used_by = NULL, used_at = NULL, updated_at = ?
           WHERE used_by = ? AND status = 'used'`,
        )
        .bind(now, userId)
        .run();
    }
    return { kind: "error", code: "sign_in_failed" };
  }

  await bootstrapDefaultTankTypes(db, userId, now);

  return {
    kind: "signed_in",
    userId,
    takenOver: false,
    created: true,
  };
}
