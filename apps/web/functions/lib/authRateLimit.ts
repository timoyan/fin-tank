import { hashToken } from "#fn/auth";

export const AUTH_LOGIN_EMAIL_MAX = 20;
export const AUTH_LOGIN_IP_MAX = 100;
export const AUTH_LOGIN_WINDOW_MS = 15 * 60 * 1000;

export const AUTH_REGISTER_EMAIL_MAX = 10;
export const AUTH_REGISTER_IP_MAX = 80;
export const AUTH_REGISTER_WINDOW_MS = 60 * 60 * 1000;

export const AUTH_FORGOT_EMAIL_MAX = 10;
export const AUTH_FORGOT_IP_MAX = 60;
export const AUTH_FORGOT_WINDOW_MS = 60 * 60 * 1000;

export const AUTH_PASSKEY_LOGIN_IP_MAX = 60;
export const AUTH_PASSKEY_LOGIN_WINDOW_MS = 15 * 60 * 1000;

export const AUTH_OIDC_START_IP_MAX = 60;
export const AUTH_OIDC_START_WINDOW_MS = 15 * 60 * 1000;

export const AUTH_OIDC_CALLBACK_IP_MAX = 60;
export const AUTH_OIDC_CALLBACK_WINDOW_MS = 15 * 60 * 1000;

export const AUTH_STEP_UP_IP_MAX = 30;
export const AUTH_STEP_UP_WINDOW_MS = 15 * 60 * 1000;

export const MCP_GRANT_RATE_MAX = 120;
export const MCP_USER_RATE_MAX = 240;
export const MCP_RATE_WINDOW_MS = 60_000;

export const DCR_IP_RATE_MAX = 20;
export const DCR_RATE_WINDOW_MS = 3_600_000;

export const AUTH_RATE_LIMIT_MESSAGE = "Too many attempts; try again later";

export type AuthRateAction = "login" | "register" | "forgot" | "step_up";
export type AuthIpRateAction =
  "passkey_login" | "oidc_start" | "oidc_callback" | "step_up";

type Limits = { emailMax: number; ipMax: number; windowMs: number };

const IP_LIMITS: Record<AuthIpRateAction, { ipMax: number; windowMs: number }> =
  {
    passkey_login: {
      ipMax: AUTH_PASSKEY_LOGIN_IP_MAX,
      windowMs: AUTH_PASSKEY_LOGIN_WINDOW_MS,
    },
    oidc_start: {
      ipMax: AUTH_OIDC_START_IP_MAX,
      windowMs: AUTH_OIDC_START_WINDOW_MS,
    },
    oidc_callback: {
      ipMax: AUTH_OIDC_CALLBACK_IP_MAX,
      windowMs: AUTH_OIDC_CALLBACK_WINDOW_MS,
    },
    step_up: {
      ipMax: AUTH_STEP_UP_IP_MAX,
      windowMs: AUTH_STEP_UP_WINDOW_MS,
    },
  };

const LIMITS: Record<AuthRateAction, Limits> = {
  login: {
    emailMax: AUTH_LOGIN_EMAIL_MAX,
    ipMax: AUTH_LOGIN_IP_MAX,
    windowMs: AUTH_LOGIN_WINDOW_MS,
  },
  register: {
    emailMax: AUTH_REGISTER_EMAIL_MAX,
    ipMax: AUTH_REGISTER_IP_MAX,
    windowMs: AUTH_REGISTER_WINDOW_MS,
  },
  forgot: {
    emailMax: AUTH_FORGOT_EMAIL_MAX,
    ipMax: AUTH_FORGOT_IP_MAX,
    windowMs: AUTH_FORGOT_WINDOW_MS,
  },
  step_up: {
    emailMax: 10,
    ipMax: AUTH_STEP_UP_IP_MAX,
    windowMs: AUTH_STEP_UP_WINDOW_MS,
  },
};

export function clientIp(request: Request): string {
  const cf = (request.headers.get("CF-Connecting-IP") || "").trim();
  if (cf) return cf;
  const forwarded = (request.headers.get("X-Forwarded-For") || "")
    .split(",")[0]
    ?.trim();
  if (forwarded) return forwarded;
  return "unknown";
}

export async function authRateBucketKey(
  action: AuthRateAction | AuthIpRateAction,
  kind: "email" | "ip",
  value: string,
): Promise<string> {
  const digest = await hashToken(`${action}\n${kind}\n${value}`);
  return `${action}:${kind}:${digest}`;
}

async function bumpBucket(
  db: D1Database,
  key: string,
  now: number,
  windowMs: number,
): Promise<number> {
  const row = await db
    .prepare(
      `SELECT window_start AS windowStart, hit_count AS hitCount
       FROM auth_rate_buckets WHERE bucket_key = ? LIMIT 1`,
    )
    .bind(key)
    .first<{ windowStart: number; hitCount: number }>();

  if (!row || now - row.windowStart >= windowMs) {
    await db
      .prepare(
        `INSERT INTO auth_rate_buckets (bucket_key, window_start, hit_count)
         VALUES (?, ?, 1)
         ON CONFLICT(bucket_key) DO UPDATE SET
           window_start = excluded.window_start,
           hit_count = 1`,
      )
      .bind(key, now)
      .run();
    return 1;
  }

  const next = row.hitCount + 1;
  await db
    .prepare(
      "UPDATE auth_rate_buckets SET hit_count = ? WHERE bucket_key = ? AND window_start = ?",
    )
    .bind(next, key, row.windowStart)
    .run();
  return next;
}

/** Count one attempt against the email and the client IP. False when either cap is passed. */
export async function authAttemptAllowed(
  db: D1Database,
  action: AuthRateAction,
  request: Request,
  email: string,
  now = Date.now(),
): Promise<boolean> {
  const limits = LIMITS[action];
  const emailHits = await bumpBucket(
    db,
    await authRateBucketKey(action, "email", email),
    now,
    limits.windowMs,
  );
  const ipHits = await bumpBucket(
    db,
    await authRateBucketKey(action, "ip", clientIp(request)),
    now,
    limits.windowMs,
  );
  return emailHits <= limits.emailMax && ipHits <= limits.ipMax;
}

/** Count one attempt against client IP only (e.g. discoverable Passkey login). */
export async function authIpAttemptAllowed(
  db: D1Database,
  action: AuthIpRateAction,
  request: Request,
  now = Date.now(),
): Promise<boolean> {
  const limits = IP_LIMITS[action];
  const ipHits = await bumpBucket(
    db,
    await authRateBucketKey(action, "ip", clientIp(request)),
    now,
    limits.windowMs,
  );
  return ipHits <= limits.ipMax;
}

export type RateLimitCheckResult = {
  allowed: boolean;
  retryAfterSec: number;
  remaining: number;
};

/**
 * Fixed-window D1 rate limit check backed by `auth_rate_buckets`.
 * Returns remaining quota and `retryAfterSec` for HTTP `429` responses.
 */
export async function checkRateLimit(
  db: D1Database,
  input: {
    key: string;
    max: number;
    windowMs: number;
    now?: number;
  },
): Promise<RateLimitCheckResult> {
  const now = input.now ?? Date.now();
  const row = await db
    .prepare(
      `INSERT INTO auth_rate_buckets (bucket_key, window_start, hit_count)
       VALUES (?, ?, 1)
       ON CONFLICT(bucket_key) DO UPDATE SET
         hit_count = CASE
           WHEN ? - window_start >= ? THEN 1
           ELSE hit_count + 1
         END,
         window_start = CASE
           WHEN ? - window_start >= ? THEN ?
           ELSE window_start
         END
       RETURNING window_start AS windowStart, hit_count AS hitCount`,
    )
    .bind(input.key, now, now, input.windowMs, now, input.windowMs, now)
    .first<{ windowStart: number; hitCount: number }>();

  const windowStart = row?.windowStart ?? now;
  const hits = row?.hitCount ?? 1;

  const remaining = Math.max(0, input.max - hits);
  const retryAfterSec = Math.max(
    1,
    Math.ceil((windowStart + input.windowMs - now) / 1000),
  );
  return {
    allowed: hits <= input.max,
    retryAfterSec,
    remaining,
  };
}

/** Standard HTTP 429 response for MCP & DCR rate limiting. */
export function rateLimitExceededResponse(retryAfterSec: number): Response {
  const retry = Math.max(1, Math.ceil(retryAfterSec));
  return new Response(
    JSON.stringify({
      error: "rate_limit_exceeded",
      retry_after: retry,
    }),
    {
      status: 429,
      headers: {
        "Content-Type": "application/json",
        "Retry-After": String(retry),
      },
    },
  );
}
