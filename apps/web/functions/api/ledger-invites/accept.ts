import { normalizeEmail } from "#fn/auth";
import { requireSessionCapability } from "#fn/authz";
import { notifyLedgerDirty } from "#fn/ledgerNotify";
import { hashInviteToken, isLedgerRole, jsonError } from "#fn/ledgers";
import { inviteAcceptAllowed } from "#fn/sharing";
import type { UserPresenceBinding } from "#fn/userPresence";

interface Env {
  DB: D1Database;
  USER_PRESENCE?: UserPresenceBinding;
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

/**
 * POST /api/ledger-invites/accept
 * Body: { token }
 * Requires login. Binds membership to session user_id.
 * After accept, authorization is membership-only (token cannot be reused as credential).
 */
export const onRequestPost: PagesFunction<Env> = async (context) => {
  const { env, request } = context;
  const principal = await requireSessionCapability(
    request,
    env,
    "account.session",
  );
  if (principal instanceof Response) return principal;

  if (!(await inviteAcceptAllowed(env.DB, principal.userId, "ledger"))) {
    return jsonError("Too many accept attempts; try again later", 429);
  }

  let body: { token?: string };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return jsonError("Invalid JSON", 400);
  }

  const token = (body.token || "").trim();
  if (!token || token.length < 32) {
    return jsonError("Invalid token", 400);
  }

  const tokenHash = await hashInviteToken(token);
  const now = Date.now();

  const invite = await env.DB.prepare(
    `SELECT id, ledger_id, email, role, status, max_uses, use_count, expires_at
     FROM ledger_invites WHERE token_hash = ? LIMIT 1`,
  )
    .bind(tokenHash)
    .first<{
      id: string;
      ledger_id: string;
      email: string | null;
      role: string;
      status: string;
      max_uses: number;
      use_count: number;
      expires_at: number;
    }>();

  if (!invite) return jsonError("Invite not found", 404);

  if (invite.status === "revoked") {
    return jsonError("Invite revoked", 410);
  }
  if (invite.status === "expired" || invite.expires_at < now) {
    if (invite.status === "pending") {
      await env.DB.prepare(
        `UPDATE ledger_invites SET status = 'expired', updated_at = ? WHERE id = ?`,
      )
        .bind(now, invite.id)
        .run();
    }
    return jsonError("Invite expired", 410);
  }
  if (invite.status !== "pending") {
    return jsonError("Invite no longer valid", 410);
  }
  if (invite.use_count >= invite.max_uses) {
    await env.DB.prepare(
      `UPDATE ledger_invites SET status = 'accepted', updated_at = ? WHERE id = ?`,
    )
      .bind(now, invite.id)
      .run();
    return jsonError("Invite already used", 410);
  }

  if (invite.email) {
    const bound = normalizeEmail(invite.email);
    if (normalizeEmail(principal.email) !== bound) {
      return jsonError("Invite is bound to a different email", 403);
    }
  }

  const ledger = await env.DB.prepare(
    "SELECT id, user_id, is_deleted FROM ledgers WHERE id = ? LIMIT 1",
  )
    .bind(invite.ledger_id)
    .first<{ id: string; user_id: string; is_deleted: number }>();

  if (!ledger || ledger.is_deleted === 1) {
    return jsonError("Ledger not found", 404);
  }

  if (ledger.user_id === principal.userId) {
    return jsonError("Already the ledger owner", 400);
  }

  const existing = await env.DB.prepare(
    "SELECT role FROM ledger_members WHERE ledger_id = ? AND user_id = ? LIMIT 1",
  )
    .bind(invite.ledger_id, principal.userId)
    .first<{ role: string }>();

  if (existing) {
    // Already a member — consume invite if still pending (idempotent)
    const newUse = invite.use_count + 1;
    const done = newUse >= invite.max_uses;
    await env.DB.prepare(
      `UPDATE ledger_invites
       SET use_count = ?, status = ?, accepted_by = ?, updated_at = ?
       WHERE id = ? AND status = 'pending'`,
    )
      .bind(
        newUse,
        done ? "accepted" : "pending",
        principal.userId,
        now,
        invite.id,
      )
      .run();
    return json({
      success: true,
      ledger_id: invite.ledger_id,
      role: existing.role,
      already_member: true,
    });
  }

  const role =
    isLedgerRole(invite.role) && invite.role !== "owner"
      ? invite.role
      : "editor";

  const newUse = invite.use_count + 1;
  const done = newUse >= invite.max_uses;

  await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO ledger_members (ledger_id, user_id, role, updated_at)
       VALUES (?, ?, ?, ?)`,
    ).bind(invite.ledger_id, principal.userId, role, now),
    env.DB.prepare(
      `UPDATE ledger_invites
       SET use_count = ?, status = ?, accepted_by = ?, updated_at = ?
       WHERE id = ? AND status = 'pending' AND use_count < max_uses`,
    ).bind(
      newUse,
      done ? "accepted" : "pending",
      principal.userId,
      now,
      invite.id,
    ),
    // 觸發 owner 與其他成員的增量 pull；受邀者則靠 membership 全量拉 ledger
    env.DB.prepare(
      "UPDATE ledgers SET updated_at = ? WHERE id = ? AND user_id = ?",
    ).bind(now, invite.ledger_id, ledger.user_id),
  ]);

  // Membership written first, then dirty fan-out (P2)
  const notifyPromise = notifyLedgerDirty(env, invite.ledger_id, now);
  if (typeof context.waitUntil === "function") {
    context.waitUntil(notifyPromise);
  } else {
    await notifyPromise;
  }

  return json({
    success: true,
    ledger_id: invite.ledger_id,
    role,
    already_member: false,
  });
};
