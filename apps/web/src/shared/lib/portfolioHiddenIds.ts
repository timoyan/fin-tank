import {
  PENDING_STORAGE_KEY,
  USER_STORAGE_PREFIX,
} from "@/shared/auth/purgeLegacyLocalState";
import { useFinanceStore } from "@/shared/model/finance/store";

const HIDDEN_IDS_KEY = "fin_tank_portfolio_hidden_ids";

function portfolioHiddenUserId(): string | null {
  const name = useFinanceStore.persist.getOptions().name;
  if (!name?.startsWith(USER_STORAGE_PREFIX)) return null;
  const id = name.slice(USER_STORAGE_PREFIX.length);
  if (!id || name === PENDING_STORAGE_KEY) return null;
  return id;
}

export function portfolioHiddenIdsStorageKey(userId: string): string {
  return `${HIDDEN_IDS_KEY}:${userId}`;
}

function parseIds(raw: string | null): string[] {
  if (!raw) return [];
  const parsed: unknown = JSON.parse(raw);
  if (!Array.isArray(parsed)) return [];
  return [
    ...new Set(parsed.filter((id) => typeof id === "string" && id.length > 0)),
  ];
}

export function readHiddenInstrumentIds(): string[] {
  const userId = portfolioHiddenUserId();
  if (!userId) return [];
  try {
    return parseIds(localStorage.getItem(portfolioHiddenIdsStorageKey(userId)));
  } catch {
    return [];
  }
}

export function writeHiddenInstrumentIds(ids: readonly string[]) {
  const userId = portfolioHiddenUserId();
  if (!userId) return;
  try {
    localStorage.setItem(
      portfolioHiddenIdsStorageKey(userId),
      JSON.stringify(ids),
    );
  } catch {
    /* ignore quota / private mode */
  }
}
