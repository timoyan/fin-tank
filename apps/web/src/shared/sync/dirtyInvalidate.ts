import type { SyncInvalidateDomain } from "./syncInvalidate";
import { parseSyncInvalidateList } from "./syncInvalidate";

/** Which shared dirty kinds arrived in the current debounce window. */
export type SharedDirtyKinds = {
  ledger?: boolean;
  portfolio?: boolean;
};

/** Map buffered dirty kinds → SyncInvalidateDomain list (contract 109). */
export function domainsFromSharedDirtyKinds(
  kinds: SharedDirtyKinds,
): SyncInvalidateDomain[] {
  const out: SyncInvalidateDomain[] = [];
  if (kinds.ledger) out.push("ledgers");
  if (kinds.portfolio) out.push("portfolio");
  return out;
}

/** Union personal domain tokens from wire (drop unknown／shared). */
export function personalDomainsFromDirtyPayload(
  raw: readonly string[],
): SyncInvalidateDomain[] {
  return parseSyncInvalidateList(raw).filter(
    (d) => d !== "ledgers" && d !== "portfolio",
  );
}
