import { jsonError } from "#fn/auth";
import { requireSessionCapability } from "#fn/authz";
import {
  getUserPresenceStub,
  type UserPresenceBinding,
} from "#fn/userPresence";

interface Env {
  DB: D1Database;
  /** Bound to fin-tank-presence Worker DO (optional until deployed). */
  USER_PRESENCE?: UserPresenceBinding;
}

/**
 * Authenticated WebSocket upgrade → per-user UserPresence Durable Object.
 * Cookie session required; DO id = user.id.
 */
export const onRequestGet: PagesFunction<Env> = async (context) => {
  const { env, request } = context;

  const principal = await requireSessionCapability(
    request,
    env,
    "personal.read",
  );
  if (principal instanceof Response) return principal;

  const upgrade = request.headers.get("Upgrade");
  if (upgrade?.toLowerCase() !== "websocket") {
    return jsonError("Expected Upgrade: websocket", 426);
  }

  const stub = getUserPresenceStub(env.USER_PRESENCE, principal.userId);
  if (!stub) {
    return jsonError("WebSocket hub unavailable", 503);
  }

  return stub.fetch(request);
};
