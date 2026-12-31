/** Public barrel for the authentication core (`#fn/authn`). */

export {
  AUDIT_DEFAULT_LIMIT,
  AUDIT_RETENTION_MS,
  type AuthAuditEventItem,
  type AuthAuditEventType,
  type AuthAuditMetadata,
  type AuthAuditOutcome,
  extractEmailDomain,
  listAuthAuditEvents,
  type RecordAuthAuditEventInput,
  recordAuthAuditEvent,
  sanitizeAuditMetadata,
} from "./audit";
export { authenticate } from "./authenticate";
export {
  type CsrfEnv,
  getAllowedOrigins,
  hasSessionCookie,
  verifyCsrfOrigin,
} from "./csrf";
export { normalizeEmail, normalizeNickname } from "./normalize";
export {
  type OidcSignInResolution,
  resolveOidcSignIn,
} from "./oidc/accountResolution";
export {
  buildOidcAuthorizationUrl,
  exchangeOidcCallback,
  generateOidcOpaqueToken,
  type OidcAuthorizationRequest,
  OidcClaimValidationError,
  type OidcClientAdapter,
  type OidcVerifiedIdentity,
  resetOidcDiscoveryCacheForTesting,
  setOidcClientAdapterForTesting,
  validateOidcIdTokenClaims,
} from "./oidc/client";
export {
  clearOidcPendingCookieHeader,
  completeCollisionPendingLinkIfPresent,
  consumeOidcPendingLink,
  createOidcPendingLink,
  discardOidcPendingLink,
  getActiveOidcPendingLink,
  OIDC_PENDING_COOKIE,
  OIDC_PENDING_TTL_MS,
  type OidcPendingLinkKind,
  type OidcPendingLinkRow,
  oidcPendingCookieHeader,
  oidcPendingTokenFromCookie,
} from "./oidc/pendingLink";
export {
  getConfiguredOidcProviders,
  getOidcProviderDefinition,
  getOidcProviderLabelByIssuer,
  isAllowlistedOidcProvider,
  OIDC_PROVIDER_IDS,
  type OidcEnv,
  type OidcProviderDefinition,
  type OidcProviderId,
  type PublicOidcProvider,
  type ResolvedOidcProvider,
  resolveOidcCallbackUrl,
  resolveOidcProvider,
} from "./oidc/providers";
export {
  clearOidcStateCookieHeader,
  consumeOidcLoginState,
  createOidcLoginState,
  OIDC_STATE_COOKIE,
  OIDC_STATE_TTL_MS,
  type OidcFlowIntent,
  type OidcLoginStateRow,
  oidcStateCookieHeader,
  oidcStateTokenFromCookie,
  sanitizeOidcRedirect,
} from "./oidc/state";
export {
  bytesToHex,
  DUMMY_PASSWORD_HASH,
  hashPassword,
  needsPasswordRehash,
  SCRYPT_N,
  SCRYPT_P,
  SCRYPT_R,
  verifyPassword,
} from "./password";
export {
  clearSessionCookieHeader,
  destroyAllSessions,
  destroyOtherSessions,
  destroySession,
  extractDeviceSummary,
  hashToken,
  isHttps,
  issueSession,
  newId,
  parseCookies,
  SESSION_ABSOLUTE_MS,
  SESSION_COOKIE,
  SESSION_IDLE_MS,
  SESSION_TOUCH_INTERVAL_MS,
  sessionCookieHeader,
  sessionTokenFromCookie,
} from "./session";
export {
  type SignInWithPasswordResult,
  signInWithPassword,
} from "./signIn/password";
export {
  countUserSignInMethods,
  type UserSignInMethodsCount,
} from "./signInMethods";
export {
  isStepUpFresh,
  refreshSessionAuthenticatedAt,
  requireStepUp,
  STEP_UP_WINDOW_MS,
  stepUpExpiresAt,
} from "./stepUp";
export type {
  AuthEnv,
  AuthUser,
  IssuedSession,
  IssueSessionOptions,
  IssueSessionResult,
  SignInMethod,
  UserSessionPrincipal,
  UserStatus,
} from "./types";
export {
  isUnverifiedAccountExpired,
  purgeExpiredUnverifiedUserByEmail,
  purgeExpiredUnverifiedUserById,
  UNVERIFIED_REGISTRATION_TTL_MS,
} from "./unverifiedExpiry";
