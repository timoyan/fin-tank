import { normalizeEmail } from "#fn/auth";
import { requireSessionCapability } from "#fn/authz";
import {
  hashInviteToken,
  isPortfolioRole,
  jsonError,
} from "#fn/portfolioBooks";
import { notifyPortfolioBookDirty } from "#fn/portfolioNotify";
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

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const { env, request } = context;
  const principal = await requireSessionCapability(
    request,
    env,
    "account.session",
  );
  if (principal instanceof Response) return principal;
  if (!(await inviteAcceptAllowed(env.DB, principal.userId, "portfolio"))) {
    return jsonError("Too many accept attempts; try again later", 429);
  }
  let body: { token?: string };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return jsonError("Invalid JSON", 400);
  }
  const token = (body.token || "").trim();
  if (!token || token.length < 32) return jsonError("Invalid token", 400);
  const tokenHash = await hashInviteToken(token);
  const now = Date.now();
  const invite = await env.DB.prepare(
    `SELECT id, book_id, email, role, status, max_uses, use_count, expires_at
     FROM portfolio_invites WHERE token_hash = ? LIMIT 1`,
  )
    .bind(tokenHash)
    .first<{
      id: string;
      book_id: string;
      email: string | null;
      role: string;
      status: string;
      max_uses: number;
      use_count: number;
      expires_at: number;
    }>();
  if (!invite) return jsonError("Invite not found", 404);
  if (invite.status === "revoked") return jsonError("Invite revoked", 410);
  if (invite.status === "expired" || invite.expires_at < now) {
    if (invite.status === "pending") {
      await env.DB.prepare(
        `UPDATE portfolio_invites SET status = 'expired', updated_at = ? WHERE id = ?`,
      )
        .bind(now, invite.id)
        .run();
    }
    return jsonError("Invite expired", 410);
  }
  if (invite.status !== "pending")
    return jsonError("Invite no longer valid", 410);
  if (invite.use_count >= invite.max_uses) {
    await env.DB.prepare(
      `UPDATE portfolio_invites SET status = 'accepted', updated_at = ? WHERE id = ?`,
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
  const book = await env.DB.prepare(
    "SELECT id, user_id, is_deleted FROM portfolio_books WHERE id = ? LIMIT 1",
  )
    .bind(invite.book_id)
    .first<{ id: string; user_id: string; is_deleted: number }>();
  if (!book || book.is_deleted === 1)
    return jsonError("Portfolio book not found", 404);
  if (book.user_id === principal.userId) {
    return jsonError("Already the book owner", 400);
  }
  const existing = await env.DB.prepare(
    "SELECT role FROM portfolio_members WHERE book_id = ? AND user_id = ? LIMIT 1",
  )
    .bind(invite.book_id, principal.userId)
    .first<{ role: string }>();
  if (existing) {
    const newUse = invite.use_count + 1;
    const done = newUse >= invite.max_uses;
    await env.DB.prepare(
      `UPDATE portfolio_invites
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
      book_id: invite.book_id,
      role: existing.role,
      already_member: true,
    });
  }
  const role =
    isPortfolioRole(invite.role) && invite.role !== "owner"
      ? invite.role
      : "editor";
  const newUse = invite.use_count + 1;
  const done = newUse >= invite.max_uses;
  await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO portfolio_members (book_id, user_id, role, updated_at)
       VALUES (?, ?, ?, ?)`,
    ).bind(invite.book_id, principal.userId, role, now),
    env.DB.prepare(
      `UPDATE portfolio_invites
       SET use_count = ?, status = ?, accepted_by = ?, updated_at = ?
       WHERE id = ? AND status = 'pending' AND use_count < max_uses`,
    ).bind(
      newUse,
      done ? "accepted" : "pending",
      principal.userId,
      now,
      invite.id,
    ),
    env.DB.prepare(
      "UPDATE portfolio_books SET updated_at = ? WHERE id = ? AND user_id = ?",
    ).bind(now, invite.book_id, book.user_id),
  ]);
  const notifyPromise = notifyPortfolioBookDirty(env, invite.book_id, now);
  if (typeof context.waitUntil === "function") {
    context.waitUntil(notifyPromise);
  } else {
    await notifyPromise;
  }
  return json({
    success: true,
    book_id: invite.book_id,
    role,
    already_member: false,
  });
};
