import { i18n } from "@/shared/i18n";

export type ApiErrorBodyLike = {
  error?: unknown;
  code?: unknown;
} | null;

/**
 * Resolve a user-facing error message from an API error payload.
 * Priority:
 * 1. Recognized `code` in preloaded `common:apiErrors.<code>`
 * 2. Non-empty `error` string from the server
 * 3. Caller-provided `fallback`
 */
export function resolveApiErrorMessage(
  body: ApiErrorBodyLike | undefined,
  fallback: string,
): string {
  if (typeof body?.code === "string" && body.code.trim()) {
    const key = `common:apiErrors.${body.code.trim()}`;
    if (i18n.exists(key)) {
      return i18n.t(key);
    }
  }
  if (typeof body?.error === "string" && body.error.trim()) {
    return body.error;
  }
  return fallback;
}
