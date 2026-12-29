/**
 * Thin compatibility barrel for Pages Functions (`#fn/auth`).
 * Delegates core password/session/authentication behavior to `#fn/authn`.
 */

import {
  type AuthEnv,
  type AuthUser,
  authenticate,
  clearSessionCookieHeader,
  DUMMY_PASSWORD_HASH,
  destroyAllSessions,
  destroyOtherSessions,
  destroySession,
  hashPassword,
  hashToken,
  isHttps,
  issueSession,
  newId,
  parseCookies,
  sessionCookieHeader,
  sessionTokenFromCookie,
  verifyPassword,
} from "#fn/authn";

export type { AuthEnv, AuthUser };

export {
  clearSessionCookieHeader,
  DUMMY_PASSWORD_HASH,
  destroyAllSessions,
  destroyOtherSessions,
  destroySession,
  hashPassword,
  hashToken,
  isHttps,
  issueSession,
  newId,
  parseCookies,
  sessionCookieHeader,
  sessionTokenFromCookie,
  verifyPassword,
};

function json(body: unknown, status = 200, headers?: HeadersInit): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      ...(headers || {}),
    },
  });
}

export function jsonOk(body: unknown, headers?: HeadersInit): Response {
  return json(body, 200, headers);
}

export function jsonError(
  message: string,
  status: number,
  code?: string,
): Response {
  return json(code ? { error: message, code } : { error: message }, status);
}

export async function requireUser(
  request: Request,
  env: AuthEnv,
): Promise<AuthUser | Response> {
  const principal = await authenticate(request, env);
  if (principal instanceof Response) return principal;
  return {
    id: principal.userId,
    email: principal.email,
    nickname: principal.nickname,
  };
}

export function isAuthUser(value: AuthUser | Response): value is AuthUser {
  return !(value instanceof Response);
}

/** Normalize email */
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function normalizeNickname(raw: string, emailFallback: string): string {
  const n = raw.trim().replace(/\s+/g, " ");
  if (n.length >= 1 && n.length <= 32) return n;
  const local = emailFallback.split("@")[0]?.trim();
  return local || "使用者";
}
