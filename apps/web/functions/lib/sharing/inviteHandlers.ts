import { type AuthUser, newId } from "#fn/auth";
import {
  authorizeSession,
  requireSessionCapability,
  type UserSessionPrincipal,
} from "#fn/authz";
import { generateInviteToken, hashInviteToken } from "#fn/inviteTokens";
import { inviteCreateAllowed } from "./rateLimit";
import type { InviteTableName, SharedContainerKind, SharedRole } from "./types";

interface Env {
  DB: D1Database;
}

type MemberLike = { role: string };

export type InviteHandlersConfig = {
  kind: SharedContainerKind;
  paramKey: string;
  idRequiredMessage: string;
  table: InviteTableName;
  idColumn: "ledger_id" | "book_id";
  inviteIdPrefix: string;
  /** When true, invalid non-empty email → 400 (ledger). Portfolio stores null. */
  rejectInvalidEmail: boolean;
  requireMembership: (
    db: D1Database,
    containerId: string,
    user: AuthUser | UserSessionPrincipal,
    minRole: "owner",
  ) => Promise<MemberLike | Response>;
  isMemberRow: (value: MemberLike | Response) => boolean;
  resolveRole: (bodyRole: string | undefined) => string;
  normalizeEmail: (email: string | null | undefined) => string | null;
  resolveMaxUses: (body: { max_uses?: number }) => number;
  resolveExpiresAt: (now: number, body: { expires_in_ms?: number }) => number;
  jsonError: (message: string, status?: number) => Response;
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

export function createInviteHandlers(config: InviteHandlersConfig) {
  const onRequestGet: PagesFunction<Env> = async (context) => {
    const { env, request, params } = context;
    const principal = await requireSessionCapability(
      request,
      env,
      "shared.invite.manage",
    );
    if (principal instanceof Response) return principal;

    const containerId = String(params[config.paramKey] || "");
    if (!containerId) return config.jsonError(config.idRequiredMessage, 400);

    const memberOrRes = await config.requireMembership(
      env.DB,
      containerId,
      principal,
      "owner",
    );
    if (!config.isMemberRow(memberOrRes)) return memberOrRes as Response;
    const member = memberOrRes as MemberLike;
    if (
      authorizeSession(principal, "shared.invite.manage", {
        kind: "shared_container",
        containerKind:
          config.kind === "portfolio" ? "portfolio_book" : "ledger",
        containerId,
        role: member.role as SharedRole,
      })
    ) {
      return config.jsonError("Insufficient role", 403);
    }

    const now = Date.now();
    await env.DB.prepare(
      `UPDATE ${config.table} SET status = 'expired', updated_at = ?
       WHERE ${config.idColumn} = ? AND status = 'pending' AND expires_at < ?`,
    )
      .bind(now, containerId, now)
      .run();

    const rows = await env.DB.prepare(
      `SELECT id, ${config.idColumn}, email, role, status, max_uses, use_count,
              expires_at, created_by, accepted_by, revoked_by, created_at, updated_at
       FROM ${config.table} WHERE ${config.idColumn} = ? ORDER BY created_at DESC`,
    )
      .bind(containerId)
      .all();

    return json({ invites: rows.results || [] });
  };

  const onRequestPost: PagesFunction<Env> = async (context) => {
    const { env, request, params } = context;
    const principal = await requireSessionCapability(
      request,
      env,
      "shared.invite.manage",
    );
    if (principal instanceof Response) return principal;

    const containerId = String(params[config.paramKey] || "");
    if (!containerId) return config.jsonError(config.idRequiredMessage, 400);

    const memberOrRes = await config.requireMembership(
      env.DB,
      containerId,
      principal,
      "owner",
    );
    if (!config.isMemberRow(memberOrRes)) return memberOrRes as Response;
    const member = memberOrRes as MemberLike;
    if (
      authorizeSession(principal, "shared.invite.manage", {
        kind: "shared_container",
        containerKind:
          config.kind === "portfolio" ? "portfolio_book" : "ledger",
        containerId,
        role: member.role as SharedRole,
      })
    ) {
      return config.jsonError("Insufficient role", 403);
    }

    if (!(await inviteCreateAllowed(env.DB, principal.userId, config.kind))) {
      return config.jsonError("Too many invites; try again later", 429);
    }

    let body: {
      email?: string;
      role?: string;
      expires_in_ms?: number;
      max_uses?: number;
    };
    try {
      body = (await request.json()) as typeof body;
    } catch {
      body = {};
    }

    const role = config.resolveRole(body.role);
    const email = config.normalizeEmail(body.email);
    if (config.rejectInvalidEmail && body.email && !email) {
      return config.jsonError("Invalid email", 400);
    }

    const maxUses = config.resolveMaxUses(body);
    const now = Date.now();
    const expiresAt = config.resolveExpiresAt(now, body);
    const token = generateInviteToken();
    const tokenHash = await hashInviteToken(token);
    const inviteId = newId(config.inviteIdPrefix);

    if (config.idColumn === "ledger_id") {
      await env.DB.prepare(
        `INSERT INTO ledger_invites (
          id, ledger_id, token_hash, email, role, status, max_uses, use_count,
          expires_at, created_by, accepted_by, revoked_by, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, 'pending', ?, 0, ?, ?, NULL, NULL, ?, ?)`,
      )
        .bind(
          inviteId,
          containerId,
          tokenHash,
          email,
          role,
          maxUses,
          expiresAt,
          principal.userId,
          now,
          now,
        )
        .run();
    } else {
      await env.DB.prepare(
        `INSERT INTO portfolio_invites
         (id, book_id, token_hash, email, role, status, max_uses, use_count,
          expires_at, created_by, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 'pending', ?, 0, ?, ?, ?, ?)`,
      )
        .bind(
          inviteId,
          containerId,
          tokenHash,
          email,
          role,
          maxUses,
          expiresAt,
          principal.userId,
          now,
          now,
        )
        .run();
    }

    return json({
      invite: {
        id: inviteId,
        [config.idColumn]: containerId,
        email,
        role,
        status: "pending",
        max_uses: maxUses,
        use_count: 0,
        expires_at: expiresAt,
        created_by: principal.userId,
        created_at: now,
        updated_at: now,
      },
      /** 完整 token 僅此一次回傳；之後列表 API 不包含 */
      token,
    });
  };

  return { onRequestGet, onRequestPost };
}

export type InviteRevokeHandlerConfig<TMember extends MemberLike = MemberLike> =
  {
    paramKey: string;
    idsRequiredMessage: string;
    table: InviteTableName;
    idColumn: "ledger_id" | "book_id";
    requireMembership: (
      db: D1Database,
      containerId: string,
      user: AuthUser | UserSessionPrincipal,
      minRole: "owner",
    ) => Promise<TMember | Response>;
    isMemberRow: (value: TMember | Response) => value is TMember;
    jsonError: (message: string, status?: number) => Response;
  };

/** Shared `POST .../invites/:inviteId/revoke` handler (owner only). */
export function createInviteRevokeHandler<
  TMember extends MemberLike = MemberLike,
>(config: InviteRevokeHandlerConfig<TMember>): PagesFunction<Env> {
  return async (context) => {
    const { env, request, params } = context;
    const principal = await requireSessionCapability(
      request,
      env,
      "shared.invite.manage",
    );
    if (principal instanceof Response) return principal;

    const containerId = String(params[config.paramKey] || "");
    const inviteId = String(params.inviteId || "");
    if (!containerId || !inviteId) {
      return config.jsonError(config.idsRequiredMessage, 400);
    }

    const memberOrRes = await config.requireMembership(
      env.DB,
      containerId,
      principal,
      "owner",
    );
    if (!config.isMemberRow(memberOrRes)) return memberOrRes;
    if (
      authorizeSession(principal, "shared.invite.manage", {
        kind: "shared_container",
        containerKind:
          config.idColumn === "book_id" ? "portfolio_book" : "ledger",
        containerId,
        role: memberOrRes.role as SharedRole,
      })
    ) {
      return config.jsonError("Insufficient role", 403);
    }

    const now = Date.now();
    const existing = await env.DB.prepare(
      `SELECT id, status FROM ${config.table}
       WHERE id = ? AND ${config.idColumn} = ? LIMIT 1`,
    )
      .bind(inviteId, containerId)
      .first<{ id: string; status: string }>();

    if (!existing) return config.jsonError("Invite not found", 404);
    if (existing.status !== "pending") {
      return config.jsonError("Invite is not pending", 400);
    }

    await env.DB.prepare(
      `UPDATE ${config.table}
       SET status = 'revoked', revoked_by = ?, updated_at = ?
       WHERE id = ? AND ${config.idColumn} = ? AND status = 'pending'`,
    )
      .bind(principal.userId, now, inviteId, containerId)
      .run();

    return json({ success: true, id: inviteId, status: "revoked" });
  };
}
