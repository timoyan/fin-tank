import { useCallback, useEffect, useRef, useState } from "react";
import { resolveApiErrorMessage } from "@/shared/api/apiErrorCode";
import { notifySessionExpired } from "@/shared/auth/sessionEvents";
import { getActiveLocale, i18n } from "@/shared/i18n";
import type { PendingChatImage } from "../ui/ChatComposer";
import {
  appendTurns,
  type ChatDraftCardModel,
  contextOf,
  dropEmptyAssistant,
  findRegeneratableTarget,
  foldChunk,
  loadTurns,
  type Mode,
  markLastPartial,
  priorPayload,
  serializeTurns,
  setLastContext,
  setLastText,
  splitSse,
  type Turn,
  threadKey,
} from "../ui/chatHelpers";

export interface UseFinanceChatOptions {
  userId: string;
  triggerSync: (scope: "all") => void;
}

export function useFinanceChat({ userId, triggerSync }: UseFinanceChatOptions) {
  const storageKey = threadKey(userId);
  const [draft, setDraft] = useState("");
  const [thread, setThread] = useState<{ key: string; turns: Turn[] }>(() => ({
    key: storageKey,
    turns: loadTurns(storageKey),
  }));
  const [status, setStatus] = useState<string>(() =>
    i18n.t("chat:status.idle"),
  );
  const [statusKey, setStatusKey] = useState<string>("idle");
  const [busy, setBusy] = useState(false);
  const [composerResetNonce, setComposerResetNonce] = useState(0);

  const turns = thread.key === storageKey ? thread.turns : [];
  const turnsRef = useRef(turns);
  turnsRef.current = turns;
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const busyRef = useRef(busy);
  busyRef.current = busy;
  const abortRef = useRef<AbortController | null>(null);
  const loggedFirst = useRef(false);
  const activeKeyRef = useRef(storageKey);
  activeKeyRef.current = storageKey;
  const prevStorageKeyRef = useRef(storageKey);

  // Abort any active stream on unmount to prevent state updates after teardown.
  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      abortRef.current = null;
    };
  }, []);

  // Isolate chat thread & verifiedTxIds immediately when switching signed-in accounts.
  useEffect(() => {
    if (prevStorageKeyRef.current === storageKey) return;
    prevStorageKeyRef.current = storageKey;
    abortRef.current?.abort();
    abortRef.current = null;
    setThread({ key: storageKey, turns: loadTurns(storageKey) });
    setDraft("");
    setComposerResetNonce((n) => n + 1);
    setStatusKey("idle");
    setStatus(i18n.t("chat:status.idle"));
    setBusy(false);
  }, [storageKey]);

  // Persist thread to sessionStorage; never write mid-stream or across account transition.
  useEffect(() => {
    if (busy || thread.key !== storageKey) return;
    try {
      if (thread.turns.length === 0) {
        sessionStorage.removeItem(storageKey);
      } else {
        sessionStorage.setItem(storageKey, serializeTurns(thread.turns));
      }
    } catch {
      /* storage unavailable */
    }
  }, [thread, storageKey, busy]);

  const runRequest = useCallback(
    async ({
      baseTurns,
      userTurn,
      imageDataUrl,
    }: {
      baseTurns: Turn[];
      userTurn: Turn;
      imageDataUrl: string | null;
    }) => {
      const sendKey = storageKey;
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      loggedFirst.current = false;
      setBusy(true);
      setThread({
        key: sendKey,
        turns: appendTurns(baseTurns, userTurn, {
          role: "assistant",
          text: "",
        }),
      });
      setStatusKey("streaming");
      setStatus(i18n.t("chat:status.streaming"));
      let acc = "";
      let mode: Mode = "unknown";
      let saw = false;
      let finished = false;
      try {
        const requestBody = imageDataUrl
          ? {
              text: userTurn.text,
              image: { dataUrl: imageDataUrl },
              prior: priorPayload(baseTurns),
            }
          : { text: userTurn.text, prior: priorPayload(baseTurns) };
        const res = await fetch("/api/chat", {
          method: "POST",
          credentials: "include",
          headers: {
            "content-type": "application/json",
            "Accept-Language": getActiveLocale(),
          },
          body: JSON.stringify(requestBody),
          signal: controller.signal,
        });
        if (activeKeyRef.current !== sendKey) return;
        if (!res.ok) {
          if (res.status === 401) {
            notifySessionExpired();
          }
          let detail = "";
          try {
            const err = (await res.json()) as {
              error?: unknown;
              code?: unknown;
            };
            detail = resolveApiErrorMessage(err, `HTTP ${res.status}`);
          } catch {
            /* body was not JSON */
          }
          if (activeKeyRef.current !== sendKey) return;
          setStatusKey("error");
          setStatus(detail || `HTTP ${res.status}`);
          return;
        }
        if (!res.body) {
          setStatusKey("emptyStream");
          setStatus(i18n.t("chat:status.emptyStream"));
          return;
        }
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buf = "";
        const take = (payload: string) => {
          if (activeKeyRef.current !== sendKey) return;
          const ctx = contextOf(payload);
          if (ctx !== undefined) {
            setThread((prev) =>
              prev.key === sendKey
                ? { key: sendKey, turns: setLastContext(prev.turns, ctx) }
                : prev,
            );
            return;
          }
          if (!loggedFirst.current) {
            loggedFirst.current = true;
            console.log("chat sse first", payload);
          }
          const next = foldChunk(acc, payload, mode);
          acc = next.text;
          mode = next.mode;
          finished = next.done;
          saw = true;
          const reply = acc;
          setThread((prev) =>
            prev.key === sendKey
              ? { key: sendKey, turns: setLastText(prev.turns, reply) }
              : prev,
          );
        };
        while (!finished) {
          const { value, done } = await reader.read();
          if (activeKeyRef.current !== sendKey) return;
          if (controller.signal.aborted) break;
          if (done) break;
          buf += decoder.decode(value, { stream: true });
          const split = splitSse(buf);
          buf = split.rest;
          for (const payload of split.data) {
            take(payload);
            if (finished || activeKeyRef.current !== sendKey) break;
          }
        }
        if (activeKeyRef.current !== sendKey) return;
        if (!finished && !controller.signal.aborted && buf.startsWith("data:"))
          take(buf.slice(5).trim());
        if (activeKeyRef.current !== sendKey) return;
        if (controller.signal.aborted) {
          setStatusKey("stopped");
          setStatus(i18n.t("chat:status.stopped"));
        } else if (!saw) {
          setStatusKey("emptyStream");
          setStatus(i18n.t("chat:status.emptyStream"));
        } else if (finished) {
          setStatusKey("done");
          setStatus(i18n.t("chat:status.done"));
        } else {
          setStatusKey("endedWithoutDone");
          setStatus(i18n.t("chat:status.endedWithoutDone"));
        }
      } catch (error) {
        if (activeKeyRef.current !== sendKey) return;
        if (error instanceof DOMException && error.name === "AbortError") {
          setStatusKey("stopped");
          setStatus(i18n.t("chat:status.stopped"));
        } else {
          setStatusKey("interrupted");
          setStatus(i18n.t("chat:status.interrupted"));
        }
      } finally {
        if (abortRef.current === controller) abortRef.current = null;
        if (activeKeyRef.current === sendKey) {
          if (!acc) {
            setThread((prev) =>
              prev.key === sendKey
                ? { key: sendKey, turns: dropEmptyAssistant(prev.turns) }
                : prev,
            );
          } else if (!finished) {
            setThread((prev) =>
              prev.key === sendKey
                ? { key: sendKey, turns: markLastPartial(prev.turns) }
                : prev,
            );
          }
          setBusy(false);
        }
      }
    },
    [storageKey],
  );

  const send = useCallback(
    async (
      override?: string | { text: string; image: PendingChatImage | null },
    ) => {
      const text =
        typeof override === "string"
          ? override.trim()
          : override
            ? override.text.trim()
            : draftRef.current.trim();
      const image =
        override && typeof override === "object" ? override.image : null;
      if ((!text && !image) || busyRef.current) return;
      if (typeof override !== "string") setDraft("");
      const userTurn: Turn = image
        ? {
            role: "user",
            text,
            hasImage: true,
            imagePreviewUrl: image.dataUrl,
          }
        : { role: "user", text };
      await runRequest({
        baseTurns: turnsRef.current,
        userTurn,
        imageDataUrl: image ? image.dataUrl : null,
      });
    },
    [runRequest],
  );

  const regenerateLast = useCallback(async () => {
    if (busyRef.current) return;
    const target = findRegeneratableTarget(turnsRef.current);
    if (!target) return;
    await runRequest({
      baseTurns: target.baseTurns,
      userTurn: target.userTurn,
      imageDataUrl: target.userTurn.imagePreviewUrl ?? null,
    });
  }, [runRequest]);

  const stop = useCallback(() => {
    abortRef.current?.abort();
  }, []);

  const resetThread = useCallback(() => {
    if (busy) return;
    abortRef.current?.abort();
    abortRef.current = null;
    setThread({ key: storageKey, turns: [] });
    setDraft("");
    setComposerResetNonce((n) => n + 1);
    setStatusKey("idle");
    setStatus(i18n.t("chat:status.idle"));
    try {
      sessionStorage.removeItem(storageKey);
    } catch {
      /* storage unavailable */
    }
  }, [busy, storageKey]);

  const updateTurnDraft = useCallback(
    (draftId: string, next: ChatDraftCardModel) => {
      setThread((prev) => {
        if (prev.key !== storageKey) return prev;
        return {
          key: storageKey,
          turns: prev.turns.map((turn) =>
            turn.draft?.id === draftId ? { ...turn, draft: next } : turn,
          ),
        };
      });
    },
    [storageKey],
  );

  const settleTurnDraft = useCallback(
    (
      draftId: string,
      info: { status: "confirmed" | "cancelled"; viewPath?: string },
    ) => {
      setThread((prev) => {
        if (prev.key !== storageKey) return prev;
        return {
          key: storageKey,
          turns: prev.turns.map((turn) =>
            turn.draft?.id === draftId
              ? {
                  ...turn,
                  draft: turn.draft
                    ? { ...turn.draft, status: info.status }
                    : turn.draft,
                  draftSettled: info,
                }
              : turn,
          ),
        };
      });
      if (info.status === "confirmed") triggerSync("all");
    },
    [storageKey, triggerSync],
  );

  const canRegenerate = !busy && findRegeneratableTarget(turns) !== null;

  return {
    turns,
    draft,
    setDraft,
    status,
    statusKey,
    busy,
    composerResetNonce,
    canRegenerate,
    send,
    stop,
    resetThread,
    regenerateLast,
    updateTurnDraft,
    settleTurnDraft,
  };
}
