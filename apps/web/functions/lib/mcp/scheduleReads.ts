/** MCP read helper for personal schedules with optional funding constraint filtering. */
import { listSchedules as listSchedulesFromDomain } from "#fn/personalDomain";

const MAX_SCHEDULES = 100;

export type McpScheduleItem = {
  id: string;
  name: string;
  kind: string;
  frequency: string;
  interval: number;
  amount: number;
  currency: string;
  funding_id: string;
  funding_name: string | null;
  to_funding_id: string | null;
  to_funding_name: string | null;
  category_id: string | null;
  category_name: string | null;
  start_date: string;
  end_date: string | null;
  next_run_date: string | null;
  enabled: boolean;
  note: string | null;
};

export type ListSchedulesResult = {
  count: number;
  enabled_count: number;
  truncated: boolean;
  schedules: McpScheduleItem[];
};

function scheduleEnabled(row: Record<string, unknown>): boolean {
  return row.is_paused !== 1;
}

function passesFundingFilter(
  row: Record<string, unknown>,
  allowedFundingIds: readonly string[] | undefined,
): boolean {
  if (allowedFundingIds === undefined) return true;
  if (allowedFundingIds.length === 0) return false;
  const allow = new Set(allowedFundingIds);
  const source = String(row.source_funding_id ?? "").trim();
  if (!source || !allow.has(source)) return false;
  const dest = row.dest_funding_id;
  if (dest == null || dest === "") return true;
  return allow.has(String(dest).trim());
}

async function loadFundingNames(
  db: D1Database,
  userId: string,
  ids: string[],
): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  if (ids.length === 0) return map;
  const placeholders = ids.map(() => "?").join(",");
  const res = await db
    .prepare(
      `SELECT id, name FROM funding_locations
       WHERE user_id = ? AND is_deleted = 0 AND id IN (${placeholders})`,
    )
    .bind(userId, ...ids)
    .all<{ id: string; name: string }>();
  for (const row of res.results ?? []) {
    map.set(row.id, row.name);
  }
  return map;
}

async function loadCategoryNames(
  db: D1Database,
  userId: string,
  ids: string[],
): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  if (ids.length === 0) return map;
  const placeholders = ids.map(() => "?").join(",");
  const res = await db
    .prepare(
      `SELECT id, name FROM categories
       WHERE user_id = ? AND is_deleted = 0 AND id IN (${placeholders})`,
    )
    .bind(userId, ...ids)
    .all<{ id: string; name: string }>();
  for (const row of res.results ?? []) {
    map.set(row.id, row.name);
  }
  return map;
}

export async function listSchedules(
  db: D1Database,
  userId: string,
  opts: {
    includeDisabled?: boolean;
    allowedFundingIds?: readonly string[];
  } = {},
): Promise<ListSchedulesResult> {
  const includeDisabled = opts.includeDisabled === true;
  const rows = await listSchedulesFromDomain(db, userId);

  const filtered = rows.filter((row) => {
    if (row.is_deleted === 1) return false;
    if (!includeDisabled && !scheduleEnabled(row)) return false;
    return passesFundingFilter(row, opts.allowedFundingIds);
  });

  const fundingIdSet = new Set<string>();
  const categoryIdSet = new Set<string>();
  for (const row of filtered) {
    const src = String(row.source_funding_id ?? "").trim();
    if (src) fundingIdSet.add(src);
    const dest = row.dest_funding_id;
    if (dest != null && String(dest).trim()) {
      fundingIdSet.add(String(dest).trim());
    }
    const cat = row.category_id;
    if (cat != null && String(cat).trim()) {
      categoryIdSet.add(String(cat).trim());
    }
  }

  const [fundingNames, categoryNames] = await Promise.all([
    loadFundingNames(db, userId, [...fundingIdSet]),
    loadCategoryNames(db, userId, [...categoryIdSet]),
  ]);

  const truncated = filtered.length > MAX_SCHEDULES;
  const slice = filtered.slice(0, MAX_SCHEDULES);

  const schedules: McpScheduleItem[] = slice.map((row) => {
    const fundingId = String(row.source_funding_id ?? "");
    const toFundingId =
      row.dest_funding_id != null && String(row.dest_funding_id).trim()
        ? String(row.dest_funding_id).trim()
        : null;
    const categoryId =
      row.category_id != null && String(row.category_id).trim()
        ? String(row.category_id).trim()
        : null;
    return {
      id: row.id,
      name: row.name,
      kind: String(row.kind ?? "cash"),
      frequency: String(row.frequency ?? "monthly"),
      interval: Number(row.interval) || 1,
      amount: Number(row.amount) || 0,
      currency: String(row.currency ?? "TWD"),
      funding_id: fundingId,
      funding_name: fundingNames.get(fundingId) ?? null,
      to_funding_id: toFundingId,
      to_funding_name: toFundingId
        ? (fundingNames.get(toFundingId) ?? null)
        : null,
      category_id: categoryId,
      category_name: categoryId
        ? (categoryNames.get(categoryId) ?? null)
        : null,
      start_date: String(row.start_date ?? ""),
      end_date:
        row.end_date != null && String(row.end_date).trim()
          ? String(row.end_date).trim()
          : null,
      next_run_date: null,
      enabled: scheduleEnabled(row),
      note: null,
    };
  });

  const enabled_count = schedules.filter((s) => s.enabled).length;
  return {
    count: schedules.length,
    enabled_count,
    truncated,
    schedules,
  };
}
