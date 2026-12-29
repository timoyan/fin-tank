import { jsonOk } from "#fn/auth";
import {
  captureMonthlySnapshotsForAllUsers,
  isFutureYearMonth,
  isTaipeiFirstOfMonth,
  isValidYearMonth,
  previousTaipeiMonth,
} from "#fn/mcp/netWorthHistory";
import { todayTaipeiYmd } from "#fn/mcp/projections";

interface Env {
  DB: D1Database;
  CRON_SECRET?: string;
  IS_TEST?: string;
}

interface CronBody {
  target_month?: unknown;
  force?: unknown;
  now_ms?: unknown;
}

function jsonError(error: string, status: number): Response {
  return new Response(JSON.stringify({ error }), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

async function constantTimeEqual(a: string, b: string): Promise<boolean> {
  const enc = new TextEncoder();
  const [hashA, hashB] = await Promise.all([
    crypto.subtle.digest("SHA-256", enc.encode(a)),
    crypto.subtle.digest("SHA-256", enc.encode(b)),
  ]);
  const bytesA = new Uint8Array(hashA);
  const bytesB = new Uint8Array(hashB);
  let diff = bytesA.length ^ bytesB.length;
  for (let i = 0; i < bytesA.length; i += 1) {
    diff |= bytesA[i] ^ bytesB[i];
  }
  return diff === 0;
}

function extractBearerToken(request: Request): string | null {
  const header = request.headers.get("Authorization") ?? "";
  const match = /^Bearer\s+(\S+)$/i.exec(header.trim());
  return match ? match[1] : null;
}

/**
 * POST /api/internal/cron/net-worth-snapshot
 * Triggered daily by @fin-tank/cron Worker at 16:05 UTC (00:05 Asia/Taipei).
 * Archives previous Taipei calendar month across all users on the 1st of the month.
 */
export const onRequestPost: PagesFunction<Env> = async (context) => {
  const expectedSecret = (context.env.CRON_SECRET || "").trim();
  if (!expectedSecret) {
    return jsonError("CRON_SECRET not configured", 503);
  }

  const providedToken = extractBearerToken(context.request);
  if (
    !providedToken ||
    !(await constantTimeEqual(providedToken, expectedSecret))
  ) {
    return jsonError("Unauthorized", 401);
  }

  let body: CronBody = {};
  const rawText = await context.request.text();
  if (rawText.trim().length > 0) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      return jsonError("請求內容須為合法 JSON", 400);
    }
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return jsonError("請求內容須為 JSON 物件", 400);
    }
    body = parsed as CronBody;
  }

  const nowMs =
    context.env.IS_TEST === "1" &&
    typeof body.now_ms === "number" &&
    Number.isFinite(body.now_ms)
      ? body.now_ms
      : Date.now();

  let targetMonth: string;
  if (body.target_month !== undefined) {
    if (
      typeof body.target_month !== "string" ||
      !isValidYearMonth(body.target_month)
    ) {
      return jsonError(
        "target_month 格式須為合法的 YYYY-MM（1970-01 至 2100-12）",
        400,
      );
    }
    if (isFutureYearMonth(body.target_month, nowMs)) {
      return jsonError("target_month 不可為未來月份", 400);
    }
    targetMonth = body.target_month;
  } else {
    const force = body.force === true;
    if (!force && !isTaipeiFirstOfMonth(nowMs)) {
      return jsonOk({
        skipped: true,
        reason: "not_first_of_taipei_month",
        today_taipei: todayTaipeiYmd(nowMs),
      });
    }
    targetMonth = previousTaipeiMonth(nowMs);
  }

  const summary = await captureMonthlySnapshotsForAllUsers(
    context.env.DB,
    targetMonth,
    nowMs,
  );
  return jsonOk({
    skipped: false,
    ...summary,
  });
};
