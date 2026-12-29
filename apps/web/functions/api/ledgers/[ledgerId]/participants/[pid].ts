import { authorizeSession, requireSessionCapability } from "#fn/authz";
import {
  findParticipant,
  isMemberRow,
  jsonError,
  requireMembership,
} from "#fn/ledgers";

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

export const onRequestPatch: PagesFunction<Env> = async (context) => {
  const { env, request, params } = context;
  const principal = await requireSessionCapability(
    request,
    env,
    "shared.invite.manage",
  );
  if (principal instanceof Response) return principal;

  const ledgerId = String(params.ledgerId || "");
  const pid = String(params.pid || "");
  if (!ledgerId || !pid) return jsonError("ledgerId and pid required", 400);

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

  const existing = await findParticipant(env.DB, ledgerId, pid);
  if (!existing || existing.is_deleted === 1) {
    return jsonError("Participant not found", 404);
  }

  const now = Date.now();
  await env.DB.prepare(
    `UPDATE ledger_participants
     SET display_name = ?, updated_at = ?
     WHERE ledger_id = ? AND id = ?`,
  )
    .bind(displayName, now, ledgerId, pid)
    .run();

  return json({
    success: true,
    participant: {
      ...existing,
      display_name: displayName,
      updated_at: now,
    },
  });
};

/** Soft-delete: historical expense splits may keep the id; picker excludes deleted. */
export const onRequestDelete: PagesFunction<Env> = async (context) => {
  const { env, request, params } = context;
  const principal = await requireSessionCapability(
    request,
    env,
    "shared.invite.manage",
  );
  if (principal instanceof Response) return principal;

  const ledgerId = String(params.ledgerId || "");
  const pid = String(params.pid || "");
  if (!ledgerId || !pid) return jsonError("ledgerId and pid required", 400);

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

  const existing = await findParticipant(env.DB, ledgerId, pid);
  if (!existing || existing.is_deleted === 1) {
    return jsonError("Participant not found", 404);
  }

  const now = Date.now();
  await env.DB.prepare(
    `UPDATE ledger_participants
     SET is_deleted = 1, updated_at = ?
     WHERE ledger_id = ? AND id = ?`,
  )
    .bind(now, ledgerId, pid)
    .run();

  return json({ success: true, removed: pid });
};
