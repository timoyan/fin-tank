import {
  normalizeSitcaFundCode,
  normalizeTdccFundCode,
} from "#fn/officialFundNav";
import type { ChangeRow, SyncPushContext } from "#fn/syncPush/types";
import { normalizeTwStockCode } from "#fn/twStockQuote";
import { normalizeUsStockCode } from "#fn/usStockQuote";

type InstrumentProvider = "sitca_fund" | "tdcc_fund" | "tw_stock" | "us_stock";

function normalizeProviderCode(
  provider: InstrumentProvider,
  rawCode: string,
): string | null {
  if (provider === "tw_stock") return normalizeTwStockCode(rawCode) || null;
  if (provider === "us_stock") return normalizeUsStockCode(rawCode) || null;
  if (provider === "tdcc_fund") return normalizeTdccFundCode(rawCode) || null;
  return normalizeSitcaFundCode(rawCode) || null;
}

function resolveInstrumentDataSource(row: ChangeRow): {
  provider: InstrumentProvider | null;
  code: string | null;
  lastSyncedNavDate: string | null;
} {
  const provider =
    row.data_source_provider === "sitca_fund" ||
    row.data_source_provider === "tdcc_fund" ||
    row.data_source_provider === "tw_stock" ||
    row.data_source_provider === "us_stock"
      ? row.data_source_provider
      : null;
  const rawCode =
    typeof row.data_source_code === "string" && row.data_source_code.trim()
      ? row.data_source_code
      : null;
  const code =
    provider && rawCode ? normalizeProviderCode(provider, rawCode) : null;
  const linked = provider !== null && code !== null;
  const lastSyncedNavDate =
    linked &&
    typeof row.last_synced_nav_date === "string" &&
    row.last_synced_nav_date
      ? row.last_synced_nav_date
      : null;
  return {
    provider: linked ? provider : null,
    code: linked ? code : null,
    lastSyncedNavDate,
  };
}

export function pushInstruments(ctx: SyncPushContext, rows: ChangeRow[]): void {
  for (const row of rows) {
    const assetClass =
      row.asset_class === "etf" || row.asset_class === "fund"
        ? row.asset_class
        : "stock";
    const { provider, code, lastSyncedNavDate } =
      resolveInstrumentDataSource(row);
    ctx.statements.push(
      ctx.db
        .prepare(
          `INSERT INTO instruments (
            user_id, id, symbol, name, currency, asset_class,
            last_price, last_price_at,
            data_source_provider, data_source_code, last_synced_nav_date,
            updated_at, is_deleted
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(user_id, id) DO UPDATE SET
            symbol = excluded.symbol, name = excluded.name,
            currency = excluded.currency, asset_class = excluded.asset_class,
            last_price = excluded.last_price, last_price_at = excluded.last_price_at,
            data_source_provider = excluded.data_source_provider,
            data_source_code = excluded.data_source_code,
            last_synced_nav_date = excluded.last_synced_nav_date,
            updated_at = excluded.updated_at, is_deleted = excluded.is_deleted
          WHERE excluded.updated_at > instruments.updated_at`,
        )
        .bind(
          ctx.userId,
          row.id,
          row.symbol || "",
          row.name || "",
          row.currency || "TWD",
          assetClass,
          Number(row.last_price) || 0,
          Number(row.last_price_at) || 0,
          provider,
          code,
          lastSyncedNavDate,
          row.updated_at,
          row.is_deleted || 0,
        ),
    );
    ctx.processedCount++;
  }
}

export function pushPositions(ctx: SyncPushContext, rows: ChangeRow[]): void {
  for (const row of rows) {
    ctx.statements.push(
      ctx.db
        .prepare(
          `INSERT INTO positions (
            user_id, id, instrument_id, quantity, cost_basis, updated_at, is_deleted
          ) VALUES (?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(user_id, id) DO UPDATE SET
            instrument_id = excluded.instrument_id,
            quantity = excluded.quantity, cost_basis = excluded.cost_basis,
            updated_at = excluded.updated_at, is_deleted = excluded.is_deleted
          WHERE excluded.updated_at > positions.updated_at`,
        )
        .bind(
          ctx.userId,
          row.id,
          row.instrument_id || "",
          Number(row.quantity) || 0,
          Number(row.cost_basis) || 0,
          row.updated_at,
          row.is_deleted || 0,
        ),
    );
    ctx.processedCount++;
  }
}
