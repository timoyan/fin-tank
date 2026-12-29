import type { FundNavResult } from "@/shared/api/fundNav";
import { fetchFundNav } from "@/shared/api/fundNav";
import type { FinanceActions } from "@/shared/model/finance/financeActions/types";
import {
  isAllowedDataSourceProviderForInstrument,
  isInstrumentPriceSyncable,
  validateFundNavResult,
} from "@/shared/model/finance/fundNavSync";
import { enumerateOccurrences } from "@/shared/model/finance/scheduleEngine";
import { todayLocalYmd } from "@/shared/model/finance/scheduleTime";
import type { Instrument, SystemState } from "@/shared/model/finance/types";

export type SyncInstrumentsNavDeps = {
  instruments: Instrument[];
  fetchFundNav: (provider: string, code: string) => Promise<FundNavResult>;
  setInstrumentPrice: FinanceActions["setInstrumentPrice"];
};

export type SyncInstrumentsNavSummary = {
  total: number;
  updated: number;
  failed: number;
};

/**
 * 共用的「fetch → validate → apply」核心：US2（排程投資執行前）與 US3
 * （投資頁面開啟／切換）都只負責算出要同步哪些 instrument id，實際的
 * 同步流程都委派給這裡——避免在兩個呼叫端各寫一份。
 *
 * 任何失敗（逾時、網路錯誤、幣別不符、未連結、非基金、找不到 id）一律吞掉，
 * 最多 `console.warn`，永不拋出。
 */
export async function syncInstrumentsNav(
  instrumentIds: string[],
  deps: SyncInstrumentsNavDeps,
): Promise<SyncInstrumentsNavSummary> {
  const uniqueIds = Array.from(new Set(instrumentIds));
  const byId = new Map(deps.instruments.map((i) => [i.id, i]));

  const targets = uniqueIds
    .map((id) => byId.get(id))
    .filter((instrument): instrument is Instrument => {
      if (!instrument || instrument.is_deleted === 1) return false;
      if (!isInstrumentPriceSyncable(instrument)) return false;
      return Boolean(
        instrument.data_source_provider &&
          isAllowedDataSourceProviderForInstrument(
            instrument,
            instrument.data_source_provider,
          ) &&
          instrument.data_source_code,
      );
    });

  let updated = 0;
  let failed = 0;

  await Promise.allSettled(
    targets.map(async (instrument) => {
      try {
        const result = await deps.fetchFundNav(
          instrument.data_source_provider as string,
          instrument.data_source_code as string,
        );
        const validated = validateFundNavResult(instrument, result);
        if (!validated.ok) {
          failed += 1;
          console.warn(
            `fund NAV sync skipped for ${instrument.id}: ${validated.reason}`,
          );
          return;
        }
        deps.setInstrumentPrice(
          instrument.id,
          validated.price,
          validated.asOfDate,
          instrument,
        );
        updated += 1;
      } catch (err) {
        failed += 1;
        console.warn(`fund NAV sync failed for ${instrument.id}`, err);
      }
    }),
  );

  return { total: targets.length, updated, failed };
}

export type SyncDueInvestBuyPricesDeps = {
  fetchFundNav: (provider: string, code: string) => Promise<FundNavResult>;
  setInstrumentPrice: FinanceActions["setInstrumentPrice"];
};

/**
 * US2／FR-006：找出「今天到期」的 `invest_buy` 排程對應的已連結基金標的，
 * 委派給 `syncInstrumentsNav` 做實際的同步——這裡只負責算出「要同步哪些 id」。
 */
export async function syncDueInvestBuyPrices(
  state: SystemState,
  deps: SyncDueInvestBuyPricesDeps,
): Promise<void> {
  const today = todayLocalYmd();
  const dueInstrumentIds = new Set<string>();

  for (const rule of state.schedules || []) {
    if (rule.is_deleted === 1) continue;
    if (rule.is_paused === 1) continue;
    if (rule.kind !== "invest_buy") continue;
    if (!rule.instrument_id) continue;
    const occurrences = enumerateOccurrences(rule, today, today);
    if (occurrences.length === 0) continue;
    dueInstrumentIds.add(rule.instrument_id);
  }

  if (dueInstrumentIds.size === 0) return;

  const instruments = (state.instruments || []).filter(
    (i) => dueInstrumentIds.has(i.id) && isInstrumentPriceSyncable(i),
  );

  await syncInstrumentsNav(Array.from(dueInstrumentIds), {
    instruments,
    fetchFundNav: deps.fetchFundNav,
    setInstrumentPrice: deps.setInstrumentPrice,
  });
}

export { fetchFundNav };
