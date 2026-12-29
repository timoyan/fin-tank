import { jsonOk } from "#fn/auth";
import { requireSessionCapability } from "#fn/authz";
import {
  getReceiptUploadBytes,
  isReceiptsEnabled,
  RECEIPT_MONTHLY_QUOTA_BYTES,
  utcYearMonth,
} from "#fn/receiptQuota";

interface Env {
  DB: D1Database;
  RECEIPTS_ENABLED?: string;
}

/** GET /api/receipts/usage — current UTC-month upload usage for session user */
export const onRequestGet: PagesFunction<Env> = async (context) => {
  const { env, request } = context;
  const principal = await requireSessionCapability(
    request,
    env,
    "personal.read",
  );
  if (principal instanceof Response) return principal;

  const year_month = utcYearMonth();
  const used_bytes = await getReceiptUploadBytes(
    env.DB,
    principal.userId,
    year_month,
  );
  const limit_bytes = RECEIPT_MONTHLY_QUOTA_BYTES;
  return jsonOk({
    year_month,
    used_bytes,
    limit_bytes,
    remaining_bytes: Math.max(0, limit_bytes - used_bytes),
    receipts_enabled: isReceiptsEnabled(env.RECEIPTS_ENABLED),
  });
};
