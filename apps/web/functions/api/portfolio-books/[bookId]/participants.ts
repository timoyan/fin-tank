import { newId } from "#fn/auth";
import { authorizeSession, requireSessionCapability } from "#fn/authz";
import {
  isPortfolioMemberRow,
  jsonError,
  requirePortfolioMembership,
} from "#fn/portfolioBooks";
import { notifyPortfolioBookDirty } from "#fn/portfolioNotify";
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

function normalizeDisplayName(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const name = raw.trim();
  if (!name || name.length > 80) return null;
  return name;
}

/** GET guests (any member). POST create (owner). */
export const onRequestGet: PagesFunction<Env> = async (context) => {
  const { env, request, params } = context;
  const principal = await requireSessionCapability(
    request,
    env,
    "portfolio.read",
  );
  if (principal instanceof Response) return principal;

  const bookId = String(params.bookId || "");
  if (!bookId) return jsonError("bookId required", 400);

  const memberOrRes = await requirePortfolioMembership(
    env.DB,
    bookId,
    principal,
    "viewer",
  );
  if (!isPortfolioMemberRow(memberOrRes)) return memberOrRes;

  const denied = authorizeSession(principal, "portfolio.read", {
    kind: "shared_container",
    containerKind: "portfolio_book",
    containerId: bookId,
    role: memberOrRes.role,
  });
  if (denied) return denied;

  // Include soft-delete tombstones for LWW overlay after sync omit (105).
  const rows = await env.DB.prepare(
    `SELECT book_id, id, display_name, linked_user_id, updated_at, is_deleted
     FROM portfolio_participants
     WHERE book_id = ?
     ORDER BY is_deleted ASC, display_name COLLATE NOCASE`,
  )
    .bind(bookId)
    .all();

  return json({ participants: rows.results || [] });
};

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const { env, request, params } = context;
  const principal = await requireSessionCapability(
    request,
    env,
    "shared.invite.manage",
  );
  if (principal instanceof Response) return principal;

  const bookId = String(params.bookId || "");
  if (!bookId) return jsonError("bookId required", 400);

  const memberOrRes = await requirePortfolioMembership(
    env.DB,
    bookId,
    principal,
    "owner",
  );
  if (!isPortfolioMemberRow(memberOrRes)) return memberOrRes;
  if (
    authorizeSession(principal, "shared.invite.manage", {
      kind: "shared_container",
      containerKind: "portfolio_book",
      containerId: bookId,
      role: memberOrRes.role,
    })
  ) {
    return jsonError("Insufficient role", 403);
  }

  let body: { display_name?: string };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return jsonError("Invalid JSON", 400);
  }

  const displayName = normalizeDisplayName(body.display_name);
  if (!displayName) {
    return jsonError("display_name required (1–80 chars)", 400);
  }

  const id = newId("pp");
  const now = Date.now();
  await env.DB.prepare(
    `INSERT INTO portfolio_participants
       (book_id, id, display_name, linked_user_id, updated_at, is_deleted)
     VALUES (?, ?, ?, NULL, ?, 0)`,
  )
    .bind(bookId, id, displayName, now)
    .run();

  const notifyPromise = notifyPortfolioBookDirty(env, bookId, now);
  if (typeof context.waitUntil === "function") {
    context.waitUntil(notifyPromise);
  } else {
    await notifyPromise;
  }

  return json(
    {
      success: true,
      participant: {
        book_id: bookId,
        id,
        display_name: displayName,
        linked_user_id: null,
        updated_at: now,
        is_deleted: 0,
      },
    },
    201,
  );
};
