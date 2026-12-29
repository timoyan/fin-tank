/**
 * Step-up authentication recency window & refresh helper (152-authn-oidc).
 * Reuses `sessions.authenticated_at` with a 10-minute freshness window.
 */

export const STEP_UP_WINDOW_MS = 10 * 60 * 1000;

export function isStepUpFresh(
  authenticatedAt: number,
  now = Date.now(),
): boolean {
  return authenticatedAt + STEP_UP_WINDOW_MS > now;
}

export function stepUpExpiresAt(authenticatedAt: number): number {
  return authenticatedAt + STEP_UP_WINDOW_MS;
}

export async function refreshSessionAuthenticatedAt(
  db: D1Database,
  sessionId: string,
  now = Date.now(),
): Promise<number> {
  await db
    .prepare("UPDATE sessions SET authenticated_at = ? WHERE id = ?")
    .bind(now, sessionId)
    .run();
  return stepUpExpiresAt(now);
}

/**
 * Returns a standardized 403 JSON response when the session's `authenticated_at`
 * is outside the 10-minute step-up window, or `null` when step-up is fresh.
 */
export function requireStepUp(
  principal: { authenticatedAt: number },
  now = Date.now(),
): Response | null {
  if (isStepUpFresh(principal.authenticatedAt, now)) {
    return null;
  }
  return Response.json(
    {
      error: "Step-up verification required",
      code: "step_up_required",
    },
    { status: 403 },
  );
}
