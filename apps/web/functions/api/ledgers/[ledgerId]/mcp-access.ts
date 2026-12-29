import { jsonError, jsonOk } from "#fn/auth";
import { authorizeSessionAudited, requireSessionCapability } from "#fn/authz";
import { notifyLedgerDirty } from "#fn/ledgerNotify";
import { findLedgerById, getMembership, type LedgerRole } from "#fn/ledgers";
import type { UserPresenceBinding } from "#fn/userPresence";

interface Env {
  DB: D1Database;
  USER_PRESENCE?: UserPresenceBinding;
}

/**
 * Owner-only toggle for external AI agent (MCP) access on a shared ledger.
 * Human session operations and in-app chat remain unaffected when disabled.
 */
export const onRequestPatch: PagesFunction<Env> = async (context) => {
  const { env, request, params } = context;
  const principal = await requireSessionCapability(
    request,
    env,
    "shared.invite.manage",
  );
  if (principal instanceof Response) return principal;

  const ledgerId = String(params.ledgerId || "").trim();
  if (!ledgerId) return jsonError("ledgerId required", 400);

  const ledger = await findLedgerById(env.DB, ledgerId);
  if (!ledger || ledger.is_deleted === 1) {
    return jsonError("Ledger not found", 404);
  }

  const member = await getMembership(env.DB, ledgerId, principal.userId);
  let role: LedgerRole | null = member?.role ?? null;
  if (!role && ledger.user_id === principal.userId) {
    role = "owner";
  }

  const denied = await authorizeSessionAudited(
    env.DB,
    principal,
    "shared.invite.manage",
    {
      kind: "shared_container",
      containerKind: "ledger",
      containerId: ledgerId,
      role,
      status: ledger.status,
      sharingPaused: ledger.sharing_paused,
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
    "UPDATE ledgers SET allow_mcp_access = ?, updated_at = ? WHERE user_id = ? AND id = ?",
  )
    .bind(flag, updatedAt, ledger.user_id, ledger.id)
    .run();

  await notifyLedgerDirty(env, ledger.id, updatedAt);

  return jsonOk({
    id: ledger.id,
    allow_mcp_access: flag,
    updated_at: updatedAt,
  });
};
