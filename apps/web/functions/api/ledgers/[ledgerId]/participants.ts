import { newId } from "#fn/auth";
import { authorizeSession, requireSessionCapability } from "#fn/authz";
import { isMemberRow, jsonError, requireMembership } from "#fn/ledgers";

interface Env {
  DB: D1Database;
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

/** GET participants (any member). POST create (owner). */
export const onRequestGet: PagesFunction<Env> = async (context) => {
  const { env, request, params } = context;
  const principal = await requireSessionCapability(request, env, "ledger.read");
  if (principal instanceof Response) return principal;

  const ledgerId = String(params.ledgerId || "");
  if (!ledgerId) return jsonError("ledgerId required", 400);

  const memberOrRes = await requireMembership(
    env.DB,
    ledgerId,
    principal,
    "viewer",
  );
  if (!isMemberRow(memberOrRes)) return memberOrRes;

  const denied = authorizeSession(principal, "ledger.read", {
    kind: "shared_container",
    containerKind: "ledger",
    containerId: ledgerId,
    role: memberOrRes.role,
  });
  if (denied) return denied;

  // Include soft-delete tombstones so client LWW overlay can drop removed guests
  // after sync pull no longer ships participant rows (105).
  const rows = await env.DB.prepare(
    `SELECT ledger_id, id, display_name, linked_user_id, updated_at, is_deleted
     FROM ledger_participants
     WHERE ledger_id = ?
     ORDER BY is_deleted ASC, display_name COLLATE NOCASE`,
  )
    .bind(ledgerId)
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

  const ledgerId = String(params.ledgerId || "");
  if (!ledgerId) return jsonError("ledgerId required", 400);

  const memberOrRes = await requireMembership(
    env.DB,
    ledgerId,
    principal,
    "owner",
  );
  if (!isMemberRow(memberOrRes)) return memberOrRes;
  if (
    authorizeSession(principal, "shared.invite.manage", {
      kind: "shared_container",
      containerKind: "ledger",
      containerId: ledgerId,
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

  const id = newId("lp");
  const now = Date.now();
  await env.DB.prepare(
    `INSERT INTO ledger_participants
       (ledger_id, id, display_name, linked_user_id, updated_at, is_deleted)
     VALUES (?, ?, ?, NULL, ?, 0)`,
  )
    .bind(ledgerId, id, displayName, now)
    .run();

  return json(
    {
      success: true,
      participant: {
        ledger_id: ledgerId,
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
