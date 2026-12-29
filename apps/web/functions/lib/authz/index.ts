/** Public barrel for the authorization policy kernel (`#fn/authz`). */

export {
  AUTHZ_AUDIT_RETENTION_MS,
  type AuthzAuditEventView,
  type AuthzAuditResourceType,
  type ListAuthzAuditEventsOptions,
  listAuthzAuditEvents,
  type RecordAuthzAuditEventInput,
  recordAuthzAuditEvent,
  shouldAuditAuthzDecision,
} from "./audit";
export {
  authorize,
  canCallMcpTool,
  userSessionFromAuthUser,
} from "./authorize";
export {
  CAPABILITY_TO_OAUTH_SCOPE,
  type Capability,
  CHAT_READ_TOOL_CAPABILITIES,
  MCP_TOOL_CAPABILITIES,
  oauthScopeForCapability,
  requiredCapabilityForChatReadTool,
  requiredCapabilityForMcpTool,
  requiredScopeForMcpTool,
} from "./capabilities";
export {
  authorizeSession,
  authorizeSessionAudited,
  requireSessionCapability,
} from "./http";
export type {
  AccountResource,
  AuthorizationDecision,
  AuthzDenyReason,
  AuthzResource,
  CapabilityOnlyResource,
  GrantResourceConstraints,
  InternalPrincipal,
  InviteTokenPrincipal,
  OAuthGrantPrincipal,
  PersonalResource,
  Principal,
  SharedContainerResource,
  UserSessionPrincipal,
} from "./types";
