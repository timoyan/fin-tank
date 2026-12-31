import { useEffect, useMemo, useRef, useState } from "react";
import { resolveApiErrorMessage } from "@/shared/api/apiErrorCode";
import { notifySessionExpired } from "@/shared/auth/sessionEvents";
import { i18n } from "@/shared/i18n";
import type { ChatDraftCardModel } from "../chatHelpers";
import {
  cancelChatDraft,
  confirmChatDraft,
  patchChatDraft,
  resolveSettleFailure,
} from "./draftApi";
import {
  applyDirtyFields,
  buildChoiceOptions,
  createCleanDirtyFlags,
  createInitialInputValues,
  type DraftDirtyFlags,
  type DraftInputValues,
  type DraftSettledInfo,
  mergeSyncedInputs,
  updateDirtyAfterSync,
} from "./helpers";

interface UseChatDraftStateParams {
  draft: ChatDraftCardModel;
  onUpdated: (next: ChatDraftCardModel) => void;
  onSettled: (info: DraftSettledInfo) => void;
}

interface DraftMutableRefs {
  inFlight: Promise<void> | null;
  inFlightKeys: Set<string>;
  queuedFields: Record<string, unknown>;
  mounted: boolean;
  settled: boolean;
  cancelling: boolean;
  lastPatchFailed: boolean;
  committed: ChatDraftCardModel;
  local: ChatDraftCardModel;
  dirty: DraftDirtyFlags;
  inputs: DraftInputValues;
}

function isPatchStale(refs: DraftMutableRefs, draftId: string): boolean {
  return (
    !refs.mounted ||
    refs.settled ||
    refs.cancelling ||
    draftId !== refs.committed.id
  );
}

function mergePendingFieldsFromRefs(
  refs: DraftMutableRefs,
  base: Record<string, unknown>,
  includeInFlight: boolean,
): Record<string, unknown> {
  const next = { ...base };
  if (includeInFlight) {
    for (const key of refs.inFlightKeys) {
      if (key in refs.local.fields) {
        next[key] = refs.local.fields[key];
      }
    }
  }
  for (const [key, value] of Object.entries(refs.queuedFields)) {
    next[key] = value;
  }
  return next;
}

function unqueuedKeysFromBatch(
  batchKeys: readonly string[],
  queuedFields: Record<string, unknown>,
): string[] {
  return batchKeys.filter((key) => !(key in queuedFields));
}

function revertFieldsToCommitted(
  localFields: Record<string, unknown>,
  committedFields: Record<string, unknown>,
  keys: readonly string[],
): Record<string, unknown> {
  const reverted = { ...localFields };
  for (const key of keys) {
    reverted[key] = committedFields[key];
  }
  return reverted;
}

export function useChatDraftState({
  draft,
  onUpdated,
  onSettled,
}: UseChatDraftStateParams) {
  const [busy, setBusy] = useState(false);
  const [patching, setPatching] = useState(false);
  const [error, setError] = useState("");
  const [local, setLocal] = useState(draft);
  const [inputs, setInputs] = useState<DraftInputValues>(() =>
    createInitialInputValues(draft.fields),
  );

  const refs = useRef<DraftMutableRefs>({
    inFlight: null,
    inFlightKeys: new Set(),
    queuedFields: {},
    mounted: true,
    settled: false,
    cancelling: false,
    lastPatchFailed: false,
    committed: draft,
    local,
    dirty: createCleanDirtyFlags(),
    inputs,
  });
  refs.current.local = local;
  refs.current.inputs = inputs;

  function applyLocal(next: ChatDraftCardModel) {
    refs.current.local = next;
    setLocal(next);
  }

  function syncInputs(
    fields: Record<string, unknown>,
    keys?: readonly string[],
  ) {
    setInputs((prev) => {
      const next = mergeSyncedInputs(prev, fields, refs.current.dirty, keys);
      refs.current.inputs = next;
      return next;
    });
  }

  function updateInputField(key: keyof DraftInputValues, value: string) {
    setInputs((prev) => {
      const next = { ...prev, [key]: value };
      refs.current.inputs = next;
      return next;
    });
  }

  function setDirty(key: keyof DraftDirtyFlags, value: boolean) {
    refs.current.dirty[key] = value;
  }

  function getCurrentFields(): Record<string, unknown> {
    return refs.current.local.fields;
  }

  function settleDirty(
    fields: Record<string, unknown>,
    keys: readonly string[],
  ) {
    updateDirtyAfterSync(refs.current.dirty, refs.current.inputs, fields, keys);
  }

  function handlePatchRevert(
    batch: Record<string, unknown>,
    batchKeys: readonly string[],
    message: string,
  ) {
    const r = refs.current;
    r.lastPatchFailed = true;
    const unqueued = unqueuedKeysFromBatch(batchKeys, r.queuedFields);
    const reverted = revertFieldsToCommitted(
      r.local.fields,
      r.committed.fields,
      unqueued,
    );
    applyLocal({ ...r.local, fields: reverted });
    settleDirty(batch, unqueued);
    syncInputs(reverted, unqueued);
    setError(message);
  }

  function handlePatchSuccess(
    nextDraft: ChatDraftCardModel,
    batchKeys: readonly string[],
  ) {
    const r = refs.current;
    r.lastPatchFailed = false;
    r.committed = nextDraft;
    const unqueued = unqueuedKeysFromBatch(batchKeys, r.queuedFields);
    const mergedFields = mergePendingFieldsFromRefs(r, nextDraft.fields, false);
    applyLocal({ ...nextDraft, fields: mergedFields });
    settleDirty(mergedFields, unqueued);
    syncInputs(mergedFields, unqueued);
    onUpdated(nextDraft);
  }

  async function processSinglePatchBatch(draftId: string) {
    const r = refs.current;
    const batch = r.queuedFields;
    r.queuedFields = {};
    r.lastPatchFailed = false;
    const batchKeys = Object.keys(batch);
    r.inFlightKeys = new Set(batchKeys);
    try {
      const { res, body } = await patchChatDraft(draftId, batch);
      if (isPatchStale(r, draftId)) return false;
      if (!res.ok || !body?.draft) {
        if (res.status === 401) notifySessionExpired();
        handlePatchRevert(
          batch,
          batchKeys,
          resolveApiErrorMessage(body, i18n.t("chat:draft.patchError")),
        );
        return true;
      }
      handlePatchSuccess(body.draft, batchKeys);
      return true;
    } catch {
      if (isPatchStale(r, draftId)) return false;
      handlePatchRevert(batch, batchKeys, i18n.t("chat:draft.networkError"));
      return true;
    }
  }

  async function drainPatches() {
    const r = refs.current;
    try {
      while (
        r.mounted &&
        !r.settled &&
        !r.cancelling &&
        Object.keys(r.queuedFields).length > 0
      ) {
        const keepGoing = await processSinglePatchBatch(r.committed.id);
        if (!keepGoing) break;
      }
    } finally {
      r.inFlightKeys = new Set();
      r.inFlight = null;
      if (r.mounted) setPatching(false);
    }
  }

  function patch(fields: Record<string, unknown>) {
    const r = refs.current;
    if (!r.mounted || r.settled || r.cancelling) return Promise.resolve();
    r.lastPatchFailed = false;
    r.queuedFields = { ...r.queuedFields, ...fields };
    setPatching(true);
    setError("");
    applyLocal({ ...r.local, fields: { ...r.local.fields, ...fields } });
    if (!r.inFlight) {
      r.inFlight = drainPatches();
    }
    return r.inFlight;
  }

  function markSettledCancelled() {
    refs.current.settled = true;
    refs.current.queuedFields = {};
    onSettled({ status: "cancelled" });
  }

  async function waitBeforeConfirm(r: DraftMutableRefs): Promise<boolean> {
    const waitedForPatch = Boolean(r.inFlight);
    while (r.inFlight) await r.inFlight;
    if (!r.mounted || r.settled || r.cancelling) return false;
    if ((waitedForPatch && r.lastPatchFailed) || r.local.missing.length > 0) {
      return false;
    }
    return true;
  }

  async function confirm() {
    const r = refs.current;
    setBusy(true);
    try {
      const ready = await waitBeforeConfirm(r);
      if (!ready) return;
      r.lastPatchFailed = false;
      setError("");
      const { res, body } = await confirmChatDraft(r.local.id);
      if (!res.ok) {
        const failure = resolveSettleFailure(
          res,
          body,
          "chat:draft.confirmError",
        );
        if (failure.expiredOrCancelled) return markSettledCancelled();
        setError(failure.message);
        return;
      }
      r.settled = true;
      r.queuedFields = {};
      onSettled({ status: "confirmed", viewPath: body?.result?.view_path });
    } catch {
      if (r.mounted) setError(i18n.t("chat:draft.networkError"));
    } finally {
      if (r.mounted) setBusy(false);
    }
  }

  async function cancel() {
    const r = refs.current;
    setBusy(true);
    r.cancelling = true;
    setError("");
    try {
      const { res, body } = await cancelChatDraft(local.id);
      if (!res.ok) {
        const failure = resolveSettleFailure(
          res,
          body,
          "chat:draft.cancelError",
        );
        if (failure.expiredOrCancelled) return markSettledCancelled();
        r.cancelling = false;
        setError(failure.message);
        return;
      }
      markSettledCancelled();
    } catch {
      r.cancelling = false;
      if (r.mounted) setError(i18n.t("chat:draft.networkError"));
    } finally {
      if (r.mounted) setBusy(false);
    }
  }

  const syncInputsRef = useRef(syncInputs);
  syncInputsRef.current = syncInputs;

  useEffect(() => {
    const r = refs.current;
    r.mounted = true;
    return () => {
      r.mounted = false;
      r.queuedFields = {};
    };
  }, []);

  useEffect(() => {
    const r = refs.current;
    if (draft.id !== r.local.id) {
      r.committed = draft;
      r.inFlightKeys = new Set();
      r.queuedFields = {};
      r.settled = false;
      r.cancelling = false;
      r.lastPatchFailed = false;
      r.dirty = createCleanDirtyFlags();
      r.local = draft;
      setLocal(draft);
      syncInputsRef.current(draft.fields);
      return;
    }
    const mergedFields = mergePendingFieldsFromRefs(r, draft.fields, true);
    applyDirtyFields(mergedFields, r.local.fields, r.dirty);
    const next = { ...draft, fields: mergedFields };
    r.local = next;
    setLocal(next);
    syncInputsRef.current(mergedFields);
  }, [draft]);

  const choiceOptions = useMemo(
    () => buildChoiceOptions(local.choices),
    [local.choices],
  );
  const expired = local.expires_at > 0 && local.expires_at <= Date.now();

  return {
    busy,
    patching,
    error,
    local,
    inputs,
    expired,
    choiceOptions,
    setDirty,
    getCurrentFields,
    updateInputField,
    patch,
    confirm,
    cancel,
  };
}
