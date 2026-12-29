/** Shared MCP types */

import type { OAuthGrantPrincipal } from "#fn/authz/types";

export type McpAuthContext = OAuthGrantPrincipal;

export type McpToolErrorCode =
  "invalid_input" | "not_found" | "conflict" | "forbidden" | "internal";

export type McpToolFailure = {
  ok: false;
  code: McpToolErrorCode;
  message: string;
};

export type McpToolSuccess<T> = {
  ok: true;
  data: T;
};

export type McpToolResult<T> = McpToolSuccess<T> | McpToolFailure;
