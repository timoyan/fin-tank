import { useFinanceStore } from "@/shared/model/finance/store";
import { applyDueSchedules } from "@/shared/sync/runClientSync/applyDueSchedules";
import {
  collectLocalChanges,
  getMaxOutboundUpdatedAt,
  hasAnyLocalChanges,
} from "@/shared/sync/runClientSync/collectChanges";
import { runPullPhase } from "@/shared/sync/runClientSync/pullPhase";
import { runPushPhase } from "@/shared/sync/runClientSync/pushPhase";
import type {
  RunClientSyncOptions,
  RunClientSyncResult,
} from "@/shared/sync/runClientSync/types";
import type { SyncInvalidateDomain } from "@/shared/sync/syncInvalidate";
import {
  includesLedgersScope,
  includesPersonalScope,
} from "@/shared/sync/syncScope";
import { saneSyncWatermark } from "@/shared/sync/syncWatermark";

export type { RunClientSyncOptions, RunClientSyncResult };
export { applyDueSchedules };

function readNormalizedWatermark() {
  let storeState = useFinanceStore.getState();
  const lastSync = saneSyncWatermark(storeState.last_sync_time);
  if (lastSync !== (storeState.last_sync_time || 0)) {
    useFinanceStore.setState({ last_sync_time: lastSync });
    storeState = useFinanceStore.getState();
  }
  return { storeState, lastSync };
}

function advancePostSyncWatermark(
  newServerTime: number,
  maxOutboundUpdatedAt: number,
  pushSucceeded: boolean,
): void {
  // P4: pull watermark is server pull time, but applyDueSchedules / local writes
  // in this same cycle can push rows with newer updated_at (client clock). Advance
  // past those only after a successful push so the next invalidate probes do not
  // re-fire forever (instruments+portfolio loop).
  const current = useFinanceStore.getState().last_sync_time || 0;
  const next = saneSyncWatermark(
    pushSucceeded
      ? Math.max(current, newServerTime, maxOutboundUpdatedAt)
      : Math.max(current, newServerTime),
  );
  if (next > current) {
    useFinanceStore.setState({ last_sync_time: next });
  }
}

/**
 * Pull then push client sync for the given scope.
 * Used as the React Query mutationFn from App.
 */
export async function runClientSync({
  scope = "all",
  userId,
  pullSince: pullSinceOpt,
  skipPush = false,
  skipPull: skipPullOpt = false,
}: RunClientSyncOptions): Promise<RunClientSyncResult> {
  const initial = readNormalizedWatermark();
  const { lastSync } = initial;
  const pullSince = pullSinceOpt !== undefined ? pullSinceOpt : lastSync;
  // Explicit heal `pullSince` always pulls.
  const skipPull = skipPullOpt && pullSinceOpt === undefined;
  const advanceWatermark = includesPersonalScope(scope);

  let newServerTime = lastSync;
  let invalidateAcc = new Set<SyncInvalidateDomain>();
  let sawInvalidateField = false;

  if (!skipPull) {
    const pullResult = await runPullPhase({
      storeState: initial.storeState,
      scope,
      pullSince,
      advanceWatermark,
      initialServerTime: newServerTime,
    });
    newServerTime = pullResult.serverTime;
    invalidateAcc = pullResult.invalidateAcc;
    sawInvalidateField = pullResult.sawInvalidateField;
  }

  if (includesPersonalScope(scope)) {
    await applyDueSchedules();
  }

  const localChanges = collectLocalChanges(useFinanceStore.getState(), {
    pushSince: lastSync,
    userId,
    wantPersonal: includesPersonalScope(scope),
    wantLedgers: includesLedgersScope(scope),
  });
  const maxOutboundUpdatedAt = getMaxOutboundUpdatedAt(localChanges);

  let pushSucceeded = false;
  if (!skipPush && hasAnyLocalChanges(localChanges)) {
    const pushResult = await runPushPhase({
      scope,
      localChanges,
      advanceWatermark,
      currentServerTime: newServerTime,
      sawInvalidateField,
      skipPull,
      invalidateAcc,
    });
    pushSucceeded = pushResult.pushSucceeded;
    newServerTime = pushResult.serverTime;
  } else if (advanceWatermark && newServerTime > lastSync) {
    useFinanceStore.setState({ last_sync_time: newServerTime });
  }

  if (advanceWatermark) {
    advancePostSyncWatermark(
      newServerTime,
      maxOutboundUpdatedAt,
      pushSucceeded,
    );
  }

  // 096: do not rebuild balances from incomplete local cash after slim pull.
  // Trust fundingLocations from server / write-path deltas.

  return {
    serverTime: pushSucceeded
      ? Math.max(newServerTime, maxOutboundUpdatedAt)
      : newServerTime,
    // skipPull: present invalidate (possibly []) so settle does not scope-wipe.
    invalidate: sawInvalidateField || skipPull ? [...invalidateAcc] : undefined,
  };
}
