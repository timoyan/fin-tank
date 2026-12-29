/**
 * Global CSRF Origin/Referer enforcement for cookie-authenticated mutations
 * (153-authn-session-ops).
 */

import { SESSION_COOKIE, sessionTokenFromCookie } from "./session";

const STATE_CHANGING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

export type CsrfEnv = {
  PUBLIC_APP_ORIGIN?: string;
};

function normalizeOrigin(raw: string | null | undefined): string | null {
  const trimmed = (raw ?? "").trim();
  if (!trimmed || trimmed === "null") return null;
  try {
    return new URL(trimmed).origin;
  } catch {
    return null;
  }
}

export function getAllowedOrigins(
  request: Request,
  env?: CsrfEnv,
): Set<string> {
  const allowed = new Set<string>();
  const url = new URL(request.url);
  allowed.add(url.origin);

  const forwardedProto = request.headers.get("X-Forwarded-Proto");
  const host = request.headers.get("Host") || url.host;
  if (forwardedProto && host) {
    const proxied = normalizeOrigin(
      `${forwardedProto.split(",")[0].trim()}://${host.split(",")[0].trim()}`,
    );
    if (proxied) allowed.add(proxied);
  }

  const configured = normalizeOrigin(env?.PUBLIC_APP_ORIGIN);
  if (configured) allowed.add(configured);

  return allowed;
}

export function hasSessionCookie(request: Request): boolean {
  if (sessionTokenFromCookie(request)) return true;
  const cookieHeader = request.headers.get("Cookie") || "";
  return cookieHeader
    .split(";")
    .some((part) => part.trim().startsWith(`${SESSION_COOKIE}=`));
}

/**
 * Validates `Origin` (or fallback `Referer`) on state-changing HTTP requests
 * carrying the `fin_tank_session` cookie.
 * Returns a `403` `Response` when blocked, or `null` when allowed.
 */
export function verifyCsrfOrigin(
  request: Request,
  env?: CsrfEnv,
): Response | null {
  const method = request.method.toUpperCase();
  if (!STATE_CHANGING_METHODS.has(method)) return null;
  if (!hasSessionCookie(request)) return null;

  const allowed = getAllowedOrigins(request, env);
  const originHeader = request.headers.get("Origin");

  if (originHeader !== null) {
    const origin = normalizeOrigin(originHeader);
    if (origin && allowed.has(origin)) {
      return null;
    }
    return Response.json(
      { error: "Invalid request origin", code: "csrf_origin_mismatch" },
      { status: 403 },
    );
  }

  const refererHeader = request.headers.get("Referer");
  if (refererHeader !== null) {
    const refererOrigin = normalizeOrigin(refererHeader);
    if (refererOrigin && allowed.has(refererOrigin)) {
      return null;
    }
  }

  return Response.json(
    { error: "Invalid request origin", code: "csrf_origin_mismatch" },
    { status: 403 },
  );
}
