import { HTTPError } from "ky";
import { resolveApiErrorMessage } from "./apiErrorCode";

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Safely read a JSON object body from a ky `HTTPError`.
 *
 * In ky v2, `response.body` is consumed automatically to populate `err.data`
 * before throwing `HTTPError`, so calling `err.response.clone().json()` fails
 * with `TypeError`. Check `err.data` first and only fall back to cloning the
 * response when `err.data === undefined && !err.response.bodyUsed`.
 */
export async function readHttpErrorJson<
  T extends Record<string, unknown> = Record<string, unknown>,
>(err: HTTPError): Promise<T | null> {
  const { data } = err;
  if (data !== undefined) {
    if (isPlainRecord(data)) {
      return data as T;
    }
    if (typeof data === "string") {
      try {
        const parsed: unknown = JSON.parse(data);
        return isPlainRecord(parsed) ? (parsed as T) : null;
      } catch {
        return null;
      }
    }
    return null;
  }

  if (err.response.bodyUsed) {
    return null;
  }

  try {
    const parsed: unknown = await err.response.clone().json();
    return isPlainRecord(parsed) ? (parsed as T) : null;
  } catch {
    return null;
  }
}

/** Parse ky HTTPError JSON `code` / `error` or rethrow / wrap with fallback. */
export async function apiErr(err: unknown, fallback: string): Promise<never> {
  if (err instanceof HTTPError) {
    const body = await readHttpErrorJson<{ error?: unknown; code?: unknown }>(
      err,
    );
    if (body) {
      throw new Error(resolveApiErrorMessage(body, fallback));
    }
  }
  throw err instanceof Error ? err : new Error(fallback);
}
