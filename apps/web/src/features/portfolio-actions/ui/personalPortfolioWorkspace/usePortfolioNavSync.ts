import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { fetchFundNav } from "@/shared/api/fundNav";
import { formatMoney } from "@/shared/lib/formatMoney";
import {
  isAllowedDataSourceProviderForInstrument,
  isFundNavStale,
  isInstrumentPriceSyncable,
  isStockPriceProvider,
  type PriceDataSourceProvider,
  validateFundNavResult,
} from "@/shared/model/finance/fundNavSync";
import type { Instrument } from "@/shared/model/finance/types";
import { syncInstrumentsNav } from "@/shared/sync/fundNavAutoSync";

const SYNC_COOLDOWN_MS = 60_000;

interface UsePortfolioNavSyncParams {
  instruments: Instrument[];
  hiddenIds: string[];
  activeInstrument: Instrument | null;
  setDialogError: (err: string | null) => void;
  setInstrumentPrice: (
    instrumentId: string,
    price: number,
    asOfDate?: string,
    instrumentSeed?: Instrument | null,
  ) => void;
  linkInstrumentDataSource: (
    instrumentId: string,
    provider: PriceDataSourceProvider,
    code: string,
    instrumentSeed?: Instrument | null,
  ) => string | null;
}

/** 個人投資持倉工作區：基金/股票淨值自動同步、手動同步與冷卻狀態 */
export function usePortfolioNavSync({
  instruments,
  hiddenIds,
  activeInstrument,
  setDialogError,
  setInstrumentPrice,
  linkInstrumentDataSource,
}: UsePortfolioNavSyncParams) {
  const { t } = useTranslation("portfolio");

  const [dialogSyncState, setDialogSyncState] = useState<{
    message: string | null;
    cooldown: boolean;
  }>({ message: null, cooldown: false });
  const [syncAllState, setSyncAllState] = useState<{
    running: boolean;
    cooldown: boolean;
    message: string | null;
    tone: "success" | "warning" | "error" | null;
  }>({ running: false, cooldown: false, message: null, tone: null });

  const mountedRef = useRef(true);
  const dialogCooldownTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );
  const syncAllFlightRef = useRef(false);
  const syncAllCooldownTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (dialogCooldownTimerRef.current) {
        clearTimeout(dialogCooldownTimerRef.current);
        dialogCooldownTimerRef.current = null;
      }
      if (syncAllCooldownTimerRef.current) {
        clearTimeout(syncAllCooldownTimerRef.current);
        syncAllCooldownTimerRef.current = null;
      }
    };
  }, []);

  const syncableLinkedIds = useMemo(
    () =>
      instruments
        .filter(
          (i) =>
            i.is_deleted !== 1 &&
            !hiddenIds.includes(i.id) &&
            isInstrumentPriceSyncable(i) &&
            Boolean(
              i.data_source_provider &&
                isAllowedDataSourceProviderForInstrument(
                  i,
                  i.data_source_provider,
                ) &&
                i.data_source_code,
            ),
        )
        .map((i) => i.id),
    [instruments, hiddenIds],
  );

  const visibleFundKey = useMemo(
    () =>
      instruments
        .filter(
          (i) =>
            i.is_deleted !== 1 &&
            isInstrumentPriceSyncable(i) &&
            !hiddenIds.includes(i.id),
        )
        .map((i) => i.id)
        .sort()
        .join("\0"),
    [instruments, hiddenIds],
  );

  const instrumentsRef = useRef(instruments);
  instrumentsRef.current = instruments;
  const seenFundKey = useRef<string | null>(null);
  const navSyncFlight = useRef(false);
  const pendingFundIds = useRef<string[]>([]);

  // 只在基金從隱藏變成顯示（含第一次出現）時同步過期淨值。
  // 上一輪還沒回來的新顯示基金放進 pending，結束後補跑。
  useEffect(() => {
    const prev = seenFundKey.current;
    seenFundKey.current = visibleFundKey;
    const nextIds = visibleFundKey ? visibleFundKey.split("\0") : [];
    const targetIds =
      prev === null
        ? nextIds
        : nextIds.filter((id) => !prev.split("\0").includes(id));
    const run = (ids: string[]) => {
      const visibleNow = new Set(
        seenFundKey.current ? seenFundKey.current.split("\0") : [],
      );
      const stillVisible = ids.filter((id) => visibleNow.has(id));
      if (stillVisible.length === 0) return;
      const list = instrumentsRef.current;
      const want = new Set(stillVisible);
      const staleIds = list
        .filter(
          (i) =>
            want.has(i.id) &&
            i.is_deleted !== 1 &&
            isInstrumentPriceSyncable(i) &&
            i.data_source_provider &&
            isAllowedDataSourceProviderForInstrument(
              i,
              i.data_source_provider,
            ) &&
            i.data_source_code &&
            isFundNavStale(i.last_synced_nav_date ?? null, Date.now()),
        )
        .map((i) => i.id);
      if (staleIds.length === 0) return;
      navSyncFlight.current = true;
      void syncInstrumentsNav(staleIds, {
        instruments: list,
        fetchFundNav,
        setInstrumentPrice,
      }).finally(() => {
        navSyncFlight.current = false;
        const queued = pendingFundIds.current;
        pendingFundIds.current = [];
        if (queued.length > 0) run(queued);
      });
    };
    if (targetIds.length === 0) return;
    if (navSyncFlight.current) {
      pendingFundIds.current = [
        ...new Set([...pendingFundIds.current, ...targetIds]),
      ];
      return;
    }
    run(targetIds);
  }, [visibleFundKey, setInstrumentPrice]);

  const resetDialogSync = () => {
    if (dialogCooldownTimerRef.current) {
      clearTimeout(dialogCooldownTimerRef.current);
      dialogCooldownTimerRef.current = null;
    }
    setDialogSyncState({ message: null, cooldown: false });
  };

  const startDialogCooldown = () => {
    if (dialogCooldownTimerRef.current) {
      clearTimeout(dialogCooldownTimerRef.current);
    }
    setDialogSyncState((prev) => ({ ...prev, cooldown: true }));
    dialogCooldownTimerRef.current = setTimeout(() => {
      dialogCooldownTimerRef.current = null;
      if (!mountedRef.current) return;
      setDialogSyncState((prev) => ({ ...prev, cooldown: false }));
    }, SYNC_COOLDOWN_MS);
  };

  const startSyncAllCooldown = () => {
    if (syncAllCooldownTimerRef.current) {
      clearTimeout(syncAllCooldownTimerRef.current);
    }
    syncAllCooldownTimerRef.current = setTimeout(() => {
      syncAllCooldownTimerRef.current = null;
      if (!mountedRef.current) return;
      setSyncAllState((prev) => ({ ...prev, cooldown: false }));
    }, SYNC_COOLDOWN_MS);
  };

  const handleSyncNow = async () => {
    if (!activeInstrument || dialogSyncState.cooldown) return;
    if (hiddenIds.includes(activeInstrument.id)) {
      setDialogSyncState((prev) => ({
        ...prev,
        message: isStockPriceProvider(activeInstrument.data_source_provider)
          ? t("sync.hiddenNoSyncStock")
          : t("sync.hiddenNoSyncFund"),
      }));
      return;
    }
    const provider = activeInstrument.data_source_provider;
    const code = activeInstrument.data_source_code;
    if (!provider || !code) return;
    startDialogCooldown();
    setDialogSyncState((prev) => ({ ...prev, message: null }));
    setDialogError(null);
    const result = await fetchFundNav(provider, code);
    const validated = validateFundNavResult(activeInstrument, result);
    if (validated.ok === false) {
      setDialogError(validated.reason);
      return;
    }
    setInstrumentPrice(
      activeInstrument.id,
      validated.price,
      validated.asOfDate,
      activeInstrument,
    );
    const extra = result.ok && result.fundName ? ` · ${result.fundName}` : "";
    const dateLabel = isStockPriceProvider(provider)
      ? t("sync.dateLabelClose")
      : t("sync.dateLabelNav");
    setDialogSyncState((prev) => ({
      ...prev,
      message: t("sync.updatedOne", {
        price: formatMoney(validated.price, activeInstrument.currency, {
          decimals: true,
        }),
        dateLabel,
        date: validated.asOfDate,
        extra,
      }),
    }));
  };

  const handleSyncAll = async () => {
    if (
      syncAllFlightRef.current ||
      syncAllState.cooldown ||
      syncableLinkedIds.length === 0
    ) {
      return;
    }
    syncAllFlightRef.current = true;
    setSyncAllState({
      running: true,
      cooldown: false,
      message: null,
      tone: null,
    });
    try {
      const { updated, failed } = await syncInstrumentsNav(syncableLinkedIds, {
        instruments: instrumentsRef.current,
        fetchFundNav,
        setInstrumentPrice,
      });
      if (!mountedRef.current) return;
      if (updated > 0 && failed === 0) {
        startSyncAllCooldown();
        setSyncAllState({
          running: false,
          cooldown: true,
          message: t("sync.allSuccess", { count: updated }),
          tone: "success",
        });
      } else if (updated > 0 && failed > 0) {
        startSyncAllCooldown();
        setSyncAllState({
          running: false,
          cooldown: true,
          message: t("sync.allPartial", { updated, failed }),
          tone: "warning",
        });
      } else if (updated === 0 && failed > 0) {
        setSyncAllState({
          running: false,
          cooldown: false,
          message: t("sync.allFailed", { failed }),
          tone: "error",
        });
      } else {
        setSyncAllState({
          running: false,
          cooldown: false,
          message: null,
          tone: null,
        });
      }
    } catch {
      if (mountedRef.current) {
        setSyncAllState({
          running: false,
          cooldown: false,
          message: t("sync.allError"),
          tone: "error",
        });
      }
    } finally {
      syncAllFlightRef.current = false;
    }
  };

  const handleDataSourceSubmit = async (values: {
    provider: PriceDataSourceProvider;
    code: string;
  }) => {
    if (!activeInstrument) return;
    const { provider, code } = values;
    setDialogError(null);
    setDialogSyncState((prev) => ({ ...prev, message: null }));
    if (!isAllowedDataSourceProviderForInstrument(activeInstrument, provider)) {
      setDialogError(t("validation.unsupportedProvider"));
      return;
    }
    const result = await fetchFundNav(provider, code);
    const validated = validateFundNavResult(activeInstrument, result);
    if (validated.ok === false) {
      setDialogError(validated.reason);
      return;
    }
    const err = linkInstrumentDataSource(
      activeInstrument.id,
      provider,
      code,
      activeInstrument,
    );
    if (err) {
      setDialogError(err);
      return;
    }
    setInstrumentPrice(
      activeInstrument.id,
      validated.price,
      validated.asOfDate,
      activeInstrument,
    );
    const extra = result.ok && result.fundName ? ` · ${result.fundName}` : "";
    const msgKey = isStockPriceProvider(provider)
      ? "sync.linkedAndUpdatedClose"
      : "sync.linkedAndUpdatedNav";
    setDialogSyncState((prev) => ({
      ...prev,
      message: t(msgKey, {
        price: formatMoney(validated.price, activeInstrument.currency, {
          decimals: true,
        }),
        date: validated.asOfDate,
        extra,
      }),
    }));
    startDialogCooldown();
  };

  return {
    dialogSyncState,
    syncAllState,
    syncableLinkedCount: syncableLinkedIds.length,
    resetDialogSync,
    handleSyncNow,
    handleSyncAll,
    handleDataSourceSubmit,
  };
}
