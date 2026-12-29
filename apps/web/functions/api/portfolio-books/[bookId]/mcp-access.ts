import { jsonError, jsonOk } from "#fn/auth";
import { authorizeSessionAudited, requireSessionCapability } from "#fn/authz";
import {
  findPortfolioBookById,
  getPortfolioMembership,
  type PortfolioRole,
} from "#fn/portfolioBooks";
import { notifyPortfolioBookDirty } from "#fn/portfolioNotify";
import type { UserPresenceBinding } from "#fn/userPresence";

interface Env {
  DB: D1Database;
  USER_PRESENCE?: UserPresenceBinding;
}

/**
 * Owner-only toggle for external AI agent (MCP) access on a shared portfolio book.
 * Human session operations remain unaffected when disabled.
 */
export const onRequestPatch: PagesFunction<Env> = async (context) => {
  const { env, request, params } = context;
  const principal = await requireSessionCapability(
    request,
    env,
    "shared.invite.manage",
  );
  if (principal instanceof Response) return principal;

  const bookId = String(params.bookId || "").trim();
  if (!bookId) return jsonError("bookId required", 400);

  const book = await findPortfolioBookById(env.DB, bookId);
  if (!book || book.is_deleted === 1) {
    return jsonError("Portfolio book not found", 404);
  }

  const member = await getPortfolioMembership(env.DB, bookId, principal.userId);
  let role: PortfolioRole | null = member?.role ?? null;
  if (!role && book.user_id === principal.userId) {
    role = "owner";
  }

  const denied = await authorizeSessionAudited(
    env.DB,
    principal,
    "shared.invite.manage",
    {
      kind: "shared_container",
      containerKind: "portfolio_book",
      containerId: bookId,
      role,
      status: book.status,
      sharingPaused: book.sharing_paused,
    },
  );
  if (denied) return denied;

  let body: { allow_mcp_access?: unknown };
  try {
    body = (await request.json()) as { allow_mcp_access?: unknown };
  } catch {
    return jsonError("Invalid JSON", 400);
  }

  if (typeof body.allow_mcp_access !== "boolean") {
    return jsonError("allow_mcp_access must be boolean", 400);
  }

  const flag: 0 | 1 = body.allow_mcp_access ? 1 : 0;
  const updatedAt = Date.now();
  await env.DB.prepare(
    "UPDATE portfolio_books SET allow_mcp_access = ?, updated_at = ? WHERE user_id = ? AND id = ?",
  )
    .bind(flag, updatedAt, book.user_id, book.id)
    .run();

  await notifyPortfolioBookDirty(env, book.id, updatedAt);

  return jsonOk({
    id: book.id,
    allow_mcp_access: flag,
    updated_at: updatedAt,
  });
};
