import {
  mergeRowsById,
  upsertInstrumentRow,
  upsertRowById,
} from "@/shared/model/finance/financeActions/personalPortfolioRows";
import { resolveRow } from "@/shared/model/finance/financeActions/seedRow";
import type {
  FinanceActions,
  StoreGet,
  StoreSet,
} from "@/shared/model/finance/financeActions/types";
import {
  allowedDataSourceProvidersForInstrument,
  isAllowedDataSourceProviderForInstrument,
  isValidDataSourceCode,
  normalizeDataSourceCode,
} from "@/shared/model/finance/fundNavSync";
import {
  DEFAULT_DIVIDEND_CATEGORY_ID,
  DEFAULT_INVEST_GROUP_ID,
  normalizeInstrument,
  pickDefaultDividendCategoryId,
} from "@/shared/model/finance/portfolio";
import type { CategoryItem, Instrument } from "@/shared/model/finance/types";
import { requestSyncOnWrite } from "@/shared/sync/syncOnWrite";

type Input<K extends keyof FinanceActions> = Parameters<FinanceActions[K]>;

const SUPPORTED_DATA_SOURCE_PROVIDERS = new Set([
  "sitca_fund",
  "tdcc_fund",
  "tw_stock",
  "us_stock",
]);

export function upsertInstrument(
  get: StoreGet,
  set: StoreSet,
  [instrument]: Input<"upsertInstrument">,
): void {
  const now = Date.now();
  const list = get().instruments.filter((i) => i.id !== instrument.id);
  list.push(
    normalizeInstrument({
      ...instrument,
      updated_at: now,
    }),
  );
  set({ instruments: list });
  requestSyncOnWrite();
}

export function deleteInstrument(
  get: StoreGet,
  set: StoreSet,
  [instrumentId, instrumentSeed, positionsGuard]: Input<"deleteInstrument">,
): string | null {
  const instrument = resolveRow(
    get().instruments,
    instrumentId,
    instrumentSeed,
  );
  if (!instrument || instrument.is_deleted === 1) {
    return "找不到此投資標的";
  }
  const allPositions = mergeRowsById(get().positions, positionsGuard);
  if (
    allPositions.some(
      (p) => p.instrument_id === instrumentId && p.is_deleted !== 1,
    )
  ) {
    return "此標的已有持倉，無法刪除";
  }
  const updated = {
    ...instrument,
    is_deleted: 1,
    updated_at: Date.now(),
  };
  set({
    instruments: upsertInstrumentRow(get().instruments, updated),
  });
  requestSyncOnWrite();
  return null;
}

export function setInstrumentPrice(
  get: StoreGet,
  set: StoreSet,
  [
    instrumentId,
    price,
    syncedNavDate,
    instrumentSeed,
  ]: Input<"setInstrumentPrice">,
): void {
  const absPrice = Math.abs(price);
  const current = resolveRow(get().instruments, instrumentId, instrumentSeed);
  if (!current || current.is_deleted === 1) return;
  const navUnchanged =
    syncedNavDate === undefined ||
    current.last_synced_nav_date === syncedNavDate;
  if (current.last_price === absPrice && navUnchanged) {
    return;
  }
  const now = Date.now();
  const updated = {
    ...current,
    last_price: absPrice,
    last_price_at: now,
    ...(syncedNavDate !== undefined
      ? { last_synced_nav_date: syncedNavDate }
      : {}),
    updated_at: now,
  };
  set({
    instruments: upsertInstrumentRow(get().instruments, updated),
  });
  requestSyncOnWrite();
}

function invalidCodeMessage(provider: string): string {
  if (provider === "tw_stock") return "台股／ETF 代號格式錯誤";
  if (provider === "us_stock") return "美股／ETF 代號格式錯誤";
  if (provider === "tdcc_fund") return "境外基金 ISIN／代碼格式錯誤";
  return "投信公會基金統編／代碼格式錯誤";
}

/** Returns an error message, or `{ trimmedCode }` when the link is valid. */
function validateDataSourceLink(
  instrument: Instrument,
  provider: Input<"linkInstrumentDataSource">[1],
  code: string,
): string | { trimmedCode: string } {
  if (allowedDataSourceProvidersForInstrument(instrument).length === 0) {
    return "目前僅支援基金、台幣台股／ETF 或美元美股／ETF 連結資料來源";
  }
  if (
    !SUPPORTED_DATA_SOURCE_PROVIDERS.has(provider) ||
    !isAllowedDataSourceProviderForInstrument(instrument, provider)
  ) {
    return "不支援的資料來源供應商";
  }
  const trimmedCode = normalizeDataSourceCode(provider, code);
  if (!isValidDataSourceCode(provider, trimmedCode)) {
    return invalidCodeMessage(provider);
  }
  return { trimmedCode };
}

export function linkInstrumentDataSource(
  get: StoreGet,
  set: StoreSet,
  [
    instrumentId,
    provider,
    code,
    instrumentSeed,
  ]: Input<"linkInstrumentDataSource">,
): string | null {
  const instrument = resolveRow(
    get().instruments,
    instrumentId,
    instrumentSeed,
  );
  if (!instrument || instrument.is_deleted === 1) {
    return "找不到此投資標的";
  }
  const validation = validateDataSourceLink(instrument, provider, code);
  if (typeof validation === "string") return validation;
  const now = Date.now();
  const updated = {
    ...instrument,
    data_source_provider: provider,
    data_source_code: validation.trimmedCode,
    updated_at: now,
  };
  set({
    instruments: upsertInstrumentRow(get().instruments, updated),
  });
  requestSyncOnWrite();
  return null;
}

export function unlinkInstrumentDataSource(
  get: StoreGet,
  set: StoreSet,
  [instrumentId, instrumentSeed]: Input<"unlinkInstrumentDataSource">,
): void {
  const instrument = resolveRow(
    get().instruments,
    instrumentId,
    instrumentSeed,
  );
  if (!instrument || instrument.is_deleted === 1) return;
  const now = Date.now();
  const updated = {
    ...instrument,
    data_source_provider: null,
    data_source_code: null,
    last_synced_nav_date: null,
    updated_at: now,
  };
  set({
    instruments: upsertInstrumentRow(get().instruments, updated),
  });
  requestSyncOnWrite();
}

export function ensureDefaultDividendCategory(
  get: StoreGet,
  set: StoreSet,
  [seeds]: Input<"ensureDefaultDividendCategory">,
): string {
  const state = get();
  const mergedGroups = mergeRowsById(state.groups || [], seeds?.groups);
  const mergedCategories = mergeRowsById(
    state.categories || [],
    seeds?.categories,
  );
  const existingId = pickDefaultDividendCategoryId(
    mergedCategories,
    mergedGroups,
  );
  if (existingId) return existingId;

  const now = Date.now();
  const existingInvestGroup = mergedGroups.find(
    (g) => g.is_deleted !== 1 && g.name.trim() === "投資",
  );
  let investGroupId: string;
  let nextGroups = state.groups || [];
  if (existingInvestGroup) {
    // If found in cold-cache seeds.groups, the group already exists remotely
    // and is merged via React Query, so state.groups can stay untouched.
    investGroupId = existingInvestGroup.id;
  } else {
    const hasCustomizedDefaultGroup = mergedGroups.some(
      (g) => g.id === DEFAULT_INVEST_GROUP_ID && g.is_deleted !== 1,
    );
    investGroupId = hasCustomizedDefaultGroup
      ? `group_invest_${now}`
      : DEFAULT_INVEST_GROUP_ID;
    nextGroups = upsertRowById(state.groups || [], {
      id: investGroupId,
      name: "投資",
      updated_at: now,
      is_deleted: 0,
    });
  }

  const hasCustomizedDefaultCategory = mergedCategories.some(
    (c) => c.id === DEFAULT_DIVIDEND_CATEGORY_ID && c.is_deleted !== 1,
  );
  const categoryId = hasCustomizedDefaultCategory
    ? `cat_invest_dividend_${now}`
    : DEFAULT_DIVIDEND_CATEGORY_ID;
  const nextCategories = upsertRowById<CategoryItem>(state.categories || [], {
    id: categoryId,
    group_id: investGroupId,
    name: "配息",
    type: "income",
    updated_at: now,
    is_deleted: 0,
  });
  set({ groups: nextGroups, categories: nextCategories });
  requestSyncOnWrite();
  return categoryId;
}
