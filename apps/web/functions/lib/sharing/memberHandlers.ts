import type { AuthUser } from "#fn/auth";
import {
  authorizeSession,
  requireSessionCapability,
  type UserSessionPrincipal,
} from "#fn/authz";
import type { UserPresenceBinding } from "#fn/userPresence";
import type { ContainerTableName, MemberTableName, SharedRole } from "./types";

export interface MemberHandlerEnv {
  DB: D1Database;
  USER_PRESENCE?: UserPresenceBinding;
}

type MemberLike = { role: string };

export type MemberHandlersConfig<TMember extends MemberLike = MemberLike> = {
  paramKey: string;
  idRequiredMessage: string;
  membersTable: MemberTableName;
  containerTable: ContainerTableName;
  idColumn: "ledger_id" | "book_id";
  requireMembership: (
    db: D1Database,
    containerId: string,
    user: AuthUser | UserSessionPrincipal,
    minRole: "viewer" | "owner",
  ) => Promise<TMember | Response>;
  isMemberRow: (value: TMember | Response) => value is TMember;
  isValidRole: (role: string) => boolean;
  notifyDirty: (
    env: MemberHandlerEnv,
    containerId: string,
    now: number,
  ) => Promise<void>;
  jsonError: (message: string, status?: number) => Response;
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

async function resolveOwnerMember<TMember extends MemberLike>(
  env: MemberHandlerEnv,
  request: Request,
  params: Record<string, string | string[]>,
  config: MemberHandlersConfig<TMember>,
): Promise<
  { principal: UserSessionPrincipal; containerId: string } | Response
> {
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
  return { principal, containerId };
}

function dispatchNotify(
  context: Parameters<PagesFunction<MemberHandlerEnv>>[0],
  notifyPromise: Promise<void>,
): Promise<void> | undefined {
  if (typeof context.waitUntil === "function") {
    context.waitUntil(notifyPromise);
    return undefined;
  }
  return notifyPromise;
}

/** Shared Pages Function handlers for `GET`/`PATCH`/`DELETE .../members`. */
export function createMemberHandlers<TMember extends MemberLike = MemberLike>(
  config: MemberHandlersConfig<TMember>,
) {
  const onRequestGet: PagesFunction<MemberHandlerEnv> = async (context) => {
    const { env, request, params } = context;
    const readCap =
      config.idColumn === "book_id" ? "portfolio.read" : "ledger.read";
    const principal = await requireSessionCapability(request, env, readCap);
    if (principal instanceof Response) return principal;

    const containerId = String(params[config.paramKey] || "");
    if (!containerId) return config.jsonError(config.idRequiredMessage, 400);

    const memberOrRes = await config.requireMembership(
      env.DB,
      containerId,
      principal,
      "viewer",
    );
    if (!config.isMemberRow(memberOrRes)) return memberOrRes;
    const denied = authorizeSession(principal, readCap, {
      kind: "shared_container",
      containerKind:
        config.idColumn === "book_id" ? "portfolio_book" : "ledger",
      containerId,
      role: memberOrRes.role as SharedRole,
    });
    if (denied) return denied;

    const rows = await env.DB.prepare(
      `SELECT m.${config.idColumn} AS ${config.idColumn}, m.user_id AS user_id,
              m.role AS role, m.updated_at AS updated_at,
              u.nickname AS nickname, u.email AS email
       FROM ${config.membersTable} m
       JOIN users u ON u.id = m.user_id
       WHERE m.${config.idColumn} = ?
       ORDER BY CASE m.role WHEN 'owner' THEN 0 WHEN 'editor' THEN 1 ELSE 2 END,
                u.nickname COLLATE NOCASE`,
    )
      .bind(containerId)
      .all();

    return json({ members: rows.results || [] });
  };

  const onRequestPatch: PagesFunction<MemberHandlerEnv> = async (context) => {
    const { env, request, params } = context;
    const auth = await resolveOwnerMember(env, request, params, config);
    if (auth instanceof Response) return auth;
    const { containerId } = auth;

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      return config.jsonError("Invalid JSON", 400);
    }
    if (!rawBody || typeof rawBody !== "object" || Array.isArray(rawBody)) {
      return config.jsonError("Invalid role or user_id", 400);
    }
    const body = rawBody as Record<string, unknown>;
    if (typeof body.user_id !== "string" || typeof body.role !== "string") {
      return config.jsonError("Invalid role or user_id", 400);
    }

    const targetUserId = body.user_id.trim();
    const role = body.role;
    if (!targetUserId) return config.jsonError("user_id required", 400);
    if (!config.isValidRole(role) || role === "owner") {
      return config.jsonError("role must be editor or viewer", 400);
    }

    const target = await env.DB.prepare(
      `SELECT role FROM ${config.membersTable} WHERE ${config.idColumn} = ? AND user_id = ? LIMIT 1`,
    )
      .bind(containerId, targetUserId)
      .first<{ role: string }>();

    if (!target) return config.jsonError("Member not found", 404);
    if (target.role === "owner") {
      return config.jsonError("Cannot change owner role", 400);
    }

    const now = Date.now();
    await env.DB.prepare(
      `UPDATE ${config.membersTable} SET role = ?, updated_at = ?
       WHERE ${config.idColumn} = ? AND user_id = ?`,
    )
      .bind(role, now, containerId, targetUserId)
      .run();

    await dispatchNotify(context, config.notifyDirty(env, containerId, now));

    return json({
      success: true,
      member: {
        [config.idColumn]: containerId,
        user_id: targetUserId,
        role,
        updated_at: now,
      },
    });
  };

  const onRequestDelete: PagesFunction<MemberHandlerEnv> = async (context) => {
    const { env, request, params } = context;
    const auth = await resolveOwnerMember(env, request, params, config);
    if (auth instanceof Response) return auth;
    const { containerId } = auth;

    const url = new URL(request.url);
    const targetUserId = (url.searchParams.get("user_id") || "").trim();
    if (!targetUserId) return config.jsonError("user_id query required", 400);

    const target = await env.DB.prepare(
      `SELECT role FROM ${config.membersTable} WHERE ${config.idColumn} = ? AND user_id = ? LIMIT 1`,
    )
      .bind(containerId, targetUserId)
      .first<{ role: string }>();

    if (!target) return config.jsonError("Member not found", 404);
    if (target.role === "owner") {
      return config.jsonError("Cannot remove owner", 400);
    }

    const now = Date.now();
    await env.DB.prepare(
      `DELETE FROM ${config.membersTable} WHERE ${config.idColumn} = ? AND user_id = ?`,
    )
      .bind(containerId, targetUserId)
      .run();
    // Hard delete leaves no member row for EXISTS probes — bump container so
    // sync invalidate still refreshes shared member GETs (105).
    await env.DB.prepare(
      `UPDATE ${config.containerTable} SET updated_at = ? WHERE id = ?`,
    )
      .bind(now, containerId)
      .run();

    await dispatchNotify(context, config.notifyDirty(env, containerId, now));

    return json({ success: true, removed: targetUserId });
  };

  return { onRequestGet, onRequestPatch, onRequestDelete };
}
