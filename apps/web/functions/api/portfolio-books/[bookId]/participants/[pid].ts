import { authorizeSession, requireSessionCapability } from "#fn/authz";
import {
  findPortfolioParticipant,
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

export const onRequestPatch: PagesFunction<Env> = async (context) => {
  const { env, request, params } = context;
  const principal = await requireSessionCapability(
    request,
    env,
    "shared.invite.manage",
  );
  if (principal instanceof Response) return principal;

  const bookId = String(params.bookId || "");
  const pid = String(params.pid || "");
  if (!bookId || !pid) return jsonError("bookId and pid required", 400);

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

  const existing = await findPortfolioParticipant(env.DB, bookId, pid);
  if (!existing || existing.is_deleted === 1) {
    return jsonError("Participant not found", 404);
  }

  const now = Date.now();
  await env.DB.prepare(
    `UPDATE portfolio_participants
     SET display_name = ?, updated_at = ?
     WHERE book_id = ? AND id = ?`,
  )
    .bind(displayName, now, bookId, pid)
    .run();

  const notifyPromise = notifyPortfolioBookDirty(env, bookId, now);
  if (typeof context.waitUntil === "function") {
    context.waitUntil(notifyPromise);
  } else {
    await notifyPromise;
  }

  return json({
    success: true,
    participant: {
      ...existing,
      display_name: displayName,
      updated_at: now,
    },
  });
};

export const onRequestDelete: PagesFunction<Env> = async (context) => {
  const { env, request, params } = context;
  const principal = await requireSessionCapability(
    request,
    env,
    "shared.invite.manage",
  );
  if (principal instanceof Response) return principal;

  const bookId = String(params.bookId || "");
  const pid = String(params.pid || "");
  if (!bookId || !pid) return jsonError("bookId and pid required", 400);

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

  const existing = await findPortfolioParticipant(env.DB, bookId, pid);
  if (!existing || existing.is_deleted === 1) {
    return jsonError("Participant not found", 404);
  }

  const now = Date.now();
  await env.DB.prepare(
    `UPDATE portfolio_participants
     SET is_deleted = 1, updated_at = ?
     WHERE book_id = ? AND id = ?`,
  )
    .bind(now, bookId, pid)
    .run();

  const notifyPromise = notifyPortfolioBookDirty(env, bookId, now);
  if (typeof context.waitUntil === "function") {
    context.waitUntil(notifyPromise);
  } else {
    await notifyPromise;
  }

  return json({ success: true, removed: pid });
};
