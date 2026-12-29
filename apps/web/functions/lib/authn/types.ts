/** Shared identity and session types for the authn core (151-authn-identity). */

export type AuthUser = { id: string; email: string; nickname: string };

export type AuthEnv = {
  DB: D1Database;
};

export type UserStatus = "active" | "disabled";

export type SignInMethod =
  "password" | "passkey" | "email_verification" | "oidc";

export type UserSessionPrincipal = {
  kind: "user_session";
  userId: string;
  email: string;
  nickname: string;
  sessionId: string;
  authenticatedAt: number;
};

export type IssuedSession = {
  ok: true;
  sessionId: string;
  token: string;
  setCookie: string;
  user: AuthUser;
  authenticatedAt: number;
};

export type IssueSessionResult =
  IssuedSession | { ok: false; reason: "account_ineligible" };

export type IssueSessionOptions = {
  authenticatedAt?: number;
  now?: number;
};
