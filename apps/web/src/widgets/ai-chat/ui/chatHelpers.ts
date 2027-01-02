/**
 * Pure helpers for the chat assistant (`AiStreamPractice`).
 * Includes Turn persistence, SSE chunk parsing, verified `?tx=` deep-link
 * allowlist checks, and starter quick-prompt catalog (143-chat-ai-enhancements).
 */

import { i18n } from "@/shared/i18n";
import {
  type ChatReadWidget,
  sanitizeChatReadWidgets,
  widgetsFromContext,
} from "./readWidgets/types";

export type { ChatReadWidget };
export { sanitizeChatReadWidgets, widgetsFromContext };

export type Mode = "unknown" | "delta" | "full";

export const MAX_VERIFIED_TX_IDS = 30;
const MAX_TURNS = 20;

export interface QuickChatPrompt {
  id: string;
  label: string;
  prompt: string;
}

export type ChatDraftCardModel = {
  id: string;
  kind: string;
  status: string;
  expires_at: number;
  fields: Record<string, unknown>;
  missing: string[];
  choices: Record<string, Array<{ id: string; name: string }>>;
};

export function draftFromContext(
  raw: string | undefined,
): ChatDraftCardModel | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    const draft =
      parsed &&
      typeof parsed === "object" &&
      !Array.isArray(parsed) &&
      "draft" in parsed
        ? (parsed as { draft?: unknown }).draft
        : null;
    if (!draft || typeof draft !== "object") return null;
    const row = draft as Record<string, unknown>;
    if (typeof row.id !== "string" || typeof row.kind !== "string") return null;
    return {
      id: row.id,
      kind: row.kind,
      status: typeof row.status === "string" ? row.status : "pending",
      expires_at: Number(row.expires_at) || 0,
      fields:
        row.fields &&
        typeof row.fields === "object" &&
        !Array.isArray(row.fields)
          ? (row.fields as Record<string, unknown>)
          : {},
      missing: Array.isArray(row.missing)
        ? row.missing.filter((v): v is string => typeof v === "string")
        : [],
      choices:
        row.choices &&
        typeof row.choices === "object" &&
        !Array.isArray(row.choices)
          ? (row.choices as ChatDraftCardModel["choices"])
          : {},
    };
  } catch {
    return null;
  }
}

export const QUICK_CHAT_PROMPTS: ReadonlyArray<QuickChatPrompt> = [
  {
    id: "month-cashflow",
    label: "本月收支",
    prompt: "本月日常收支與最大消費是什麼？",
  },
  {
    id: "net-worth",
    label: "淨資產與水箱",
    prompt: "目前淨資產與各水箱餘額是多少？",
  },
  {
    id: "dividend-year",
    label: "今年配息",
    prompt: "今年領了多少配息？列出主要標的。",
  },
  {
    id: "portfolio",
    label: "投資持倉",
    prompt: "目前個人投資持倉與未實現損益如何？",
  },
  {
    id: "loans",
    label: "貸款餘額",
    prompt: "目前進行中的貸款餘額與利率各是多少？",
  },
  {
    id: "retirement",
    label: "退休進度",
    prompt: "目前的退休規劃進度與達成率是多少？",
  },
  {
    id: "colloquial-spend",
    label: "這個月花比較兇嗎",
    prompt: "這個月花比較兇嗎",
  },
];

function textOf(payload: string): string {
  try {
    const json = JSON.parse(payload) as {
      response?: unknown;
      choices?: {
        delta?: { content?: unknown };
        message?: { content?: unknown };
      }[];
    };
    if (typeof json.response === "string") return json.response;
    const choice = json.choices?.[0];
    const content = choice?.delta?.content ?? choice?.message?.content;
    if (typeof content === "string") return content;
    if (json.choices) return "";
  } catch {
    /* not JSON */
  }
  return payload;
}

export function splitSse(buffer: string): { data: string[]; rest: string } {
  const lines = buffer.split("\n");
  const rest = lines.pop() ?? "";
  const data: string[] = [];
  for (const line of lines) {
    const trimmed = line.replace(/\r$/, "");
    if (trimmed.startsWith("data:")) data.push(trimmed.slice(5).trim());
  }
  return { data, rest };
}

/** Second chunk that extends the text we have is a full snapshot; otherwise a delta. */
export function foldChunk(
  prev: string,
  payload: string,
  mode: Mode,
): { text: string; mode: Mode; done: boolean } {
  if (payload === "[DONE]") return { text: prev, mode, done: true };
  const piece = textOf(payload);
  if (!piece) return { text: prev, mode, done: false };
  if (
    mode === "full" ||
    (mode === "unknown" && prev && piece.startsWith(prev))
  ) {
    return { text: piece, mode: "full", done: false };
  }
  if (mode === "unknown" && prev) {
    return { text: prev + piece, mode: "delta", done: false };
  }
  return { text: prev + piece, mode, done: false };
}

/** partial: the reply was stopped or cut off; shown, but never sent as context. */
export type Turn = {
  /** Stable across MAX_TURNS drops and draft arrival. */
  id?: string;
  role: "user" | "assistant";
  text: string;
  partial?: boolean;
  /** Lightweight reload-safe flag indicating this user turn included an image. */
  hasImage?: boolean;
  /** In-memory data URL for rendering thumbnail in current session only (never persisted or sent in prior). */
  imagePreviewUrl?: string;
  /** Raw tool JSON from the server; not shown in the bubble. */
  context?: string;
  /** Verified editable cash transaction IDs returned by tools in this assistant turn (max 30). */
  verifiedTxIds?: string[];
  /** Pending finance-event draft proposed in this turn. Confirm is a separate request. */
  draft?: ChatDraftCardModel;
  draftSettled?: {
    status: "confirmed" | "cancelled";
    viewPath?: string;
  };
  /** Read-only data cards from SSE context preamble (not sent in priorPayload). */
  widgets?: ChatReadWidget[];
};

function sanitizeVerifiedTxIds(raw: unknown): string[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item !== "string") continue;
    const trimmed = item.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    out.push(trimmed);
    if (out.length >= MAX_VERIFIED_TX_IDS) break;
  }
  return out.length > 0 ? out : undefined;
}

/**
 * Recursively scan a raw tool JSON context string for editable transaction IDs
 * inside `items` or `largest` arrays (capped at 30 unique non-empty strings).
 */
export function extractVerifiedTxIds(rawContext: string): string[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawContext);
  } catch {
    return [];
  }
  const seen = new Set<string>();
  const out: string[] = [];

  const collectFromRows = (rows: unknown): void => {
    if (!Array.isArray(rows)) return;
    for (const row of rows) {
      if (out.length >= MAX_VERIFIED_TX_IDS) return;
      if (!row || typeof row !== "object") continue;
      const id = (row as { id?: unknown }).id;
      if (typeof id !== "string") continue;
      const trimmed = id.trim();
      if (!trimmed || seen.has(trimmed)) continue;
      seen.add(trimmed);
      out.push(trimmed);
    }
  };

  const walk = (node: unknown): void => {
    if (out.length >= MAX_VERIFIED_TX_IDS || !node) return;
    if (Array.isArray(node)) {
      for (const item of node) walk(item);
      return;
    }
    if (typeof node !== "object") return;
    const obj = node as Record<string, unknown>;
    if ("items" in obj) collectFromRows(obj.items);
    if ("largest" in obj) collectFromRows(obj.largest);
    for (const val of Object.values(obj)) {
      if (val && typeof val === "object") walk(val);
    }
  };

  walk(parsed);
  return out;
}

/**
 * True when an href targets the internal `/personal?tx=...` edit drawer route
 * (used to downgrade unverified model links to plain text instead of external anchors).
 */
export function isPersonalTxHref(href: string | undefined): boolean {
  if (!href) return false;
  const trimmed = href.trim();
  if (!trimmed) return false;
  try {
    const base =
      typeof window !== "undefined" && window.location?.origin
        ? window.location.origin
        : "https://fin-tank.local";
    const url = new URL(trimmed, base);
    if (url.protocol !== "http:" && url.protocol !== "https:") return false;
    return url.pathname === "/personal" && url.searchParams.has("tx");
  } catch {
    return false;
  }
}

/**
 * Allowlist check for `/personal?tx=<id>` links:
 * returns decoded `txId` only when href resolves to same-origin `/personal?tx=<id>`
 * and `verifiedSet.has(txId)`. Otherwise returns `null`.
 */
export function parseVerifiedPersonalTxId(
  href: string | undefined,
  verifiedSet: ReadonlySet<string>,
): string | null {
  if (!href || verifiedSet.size === 0) return null;
  const trimmed = href.trim();
  if (!trimmed) return null;

  const origin =
    typeof window !== "undefined" && window.location?.origin
      ? window.location.origin
      : "https://fin-tank.local";
  try {
    const url = new URL(trimmed, origin);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    if (url.origin !== origin) return null;
    if (url.pathname !== "/personal") return null;
    const txId = url.searchParams.get("tx")?.trim();
    if (!txId || !verifiedSet.has(txId)) return null;
    return txId;
  } catch {
    return null;
  }
}

/** Check whether an external href uses a safe `http:` or `https:` protocol. */
export function isSafeExternalHref(href: string | undefined): boolean {
  if (!href) return false;
  const trimmed = href.trim();
  if (!trimmed) return false;
  try {
    const url = new URL(trimmed);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

/** Only from `{"choices":[],"context":...}` — never from normal model chunks. */
export function contextOf(payload: string): string | undefined {
  try {
    const json = JSON.parse(payload) as {
      choices?: unknown;
      context?: unknown;
    };
    if (!Array.isArray(json.choices) || json.choices.length !== 0) {
      return undefined;
    }
    if (json.context === undefined) return undefined;
    return typeof json.context === "string"
      ? json.context
      : JSON.stringify(json.context);
  } catch {
    return undefined;
  }
}

function dropContext(turn: Turn): Turn {
  if (turn.context === undefined) return turn;
  const { context: _drop, ...rest } = turn;
  return rest;
}

/** Only the latest assistant context is worth keeping. Older tool JSON is large. `verifiedTxIds` stays preserved. */
export function keepLatestContext(turns: Turn[]): Turn[] {
  let latest = -1;
  for (let i = turns.length - 1; i >= 0; i--) {
    if (turns[i].role === "assistant" && typeof turns[i].context === "string") {
      latest = i;
      break;
    }
  }
  if (latest < 0) return turns;
  return turns.map((t, i) => (i === latest ? t : dropContext(t)));
}

function sanitizeDraft(raw: unknown): ChatDraftCardModel | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const row = raw as Record<string, unknown>;
  if (typeof row.id !== "string" || typeof row.kind !== "string")
    return undefined;
  return {
    id: row.id,
    kind: row.kind,
    status: typeof row.status === "string" ? row.status : "pending",
    expires_at: Number(row.expires_at) || 0,
    fields:
      row.fields && typeof row.fields === "object" && !Array.isArray(row.fields)
        ? (row.fields as Record<string, unknown>)
        : {},
    missing: Array.isArray(row.missing)
      ? row.missing.filter((v): v is string => typeof v === "string")
      : [],
    choices:
      row.choices &&
      typeof row.choices === "object" &&
      !Array.isArray(row.choices)
        ? (row.choices as ChatDraftCardModel["choices"])
        : {},
  };
}

export function setLastContext(turns: Turn[], context: string): Turn[] {
  const verified = extractVerifiedTxIds(context);
  const draft = draftFromContext(context) ?? undefined;
  const widgets = widgetsFromContext(context);
  return turns.map((t, i) => {
    if (i !== turns.length - 1) return t;
    const merged = sanitizeVerifiedTxIds([
      ...(t.verifiedTxIds ?? []),
      ...verified,
    ]);
    const next: Turn = merged
      ? { ...t, context, verifiedTxIds: merged }
      : { ...t, context };
    const withDraft = draft ? { ...next, draft } : next;
    return widgets ? { ...withDraft, widgets } : withDraft;
  });
}

/** Per signed-in user, so the next account in this tab never sees the last thread. */
export function threadKey(userId: string): string {
  return `ft-chat-thread:${userId}`;
}

/** Keep the last 20, starting on a user turn (never a dangling reply). */
function capTurns(turns: Turn[]): Turn[] {
  const kept = turns.slice(-MAX_TURNS);
  const first = kept.findIndex((t) => t.role === "user");
  return first < 0 ? [] : kept.slice(first);
}

export function setLastText(turns: Turn[], text: string): Turn[] {
  return turns.map((t, i) => (i === turns.length - 1 ? { ...t, text } : t));
}

/** Fence, heading, bold, strike, code, link, list, quote, rule or table row; a plain sentence is false. */
const MARKDOWN_RE =
  /^```|^#{1,6}\s|\*\*[^*\n]+\*\*|\[[^\]\n]+\]\([^)\s]+\)|^\s*(?:[-*+]|\d+\.)\s+\S|^>\s|`[^`\n]+`|__[^_\n]+__|~~[^~\n]+~~|^\s*-{3,}\s*$|\|/m;

export function looksLikeMarkdown(text: string): boolean {
  return MARKDOWN_RE.test(text);
}

/** Half-written markdown flickers, so format only once the reply is done. */
export function showMarkdown(text: string, streaming: boolean): boolean {
  return !streaming && looksLikeMarkdown(text);
}

/** Finished turns sent as context; the server caps count and length. */
export function priorPayload(turns: Turn[]): Turn[] {
  return keepLatestContext(turns)
    .filter(
      (t) => !t.partial && (t.text.trim() || (t.role === "user" && t.hasImage)),
    )
    .map(({ role, text, context, hasImage }) => {
      const effectiveText =
        role === "user" && hasImage && !text.trim()
          ? i18n.t("chat:message.priorImagePlaceholder", {
              defaultValue: "[使用者附上一張圖片]",
            })
          : text;
      const base: Turn =
        role === "user" && hasImage === true
          ? { role, text: effectiveText, hasImage: true }
          : { role, text: effectiveText };
      return typeof context === "string" ? { ...base, context } : base;
    });
}

export function markLastPartial(turns: Turn[]): Turn[] {
  const last = turns[turns.length - 1];
  return last?.role === "assistant" && last.text
    ? [...turns.slice(0, -1), { ...last, partial: true }]
    : turns;
}

export function dropEmptyAssistant(turns: Turn[]): Turn[] {
  const last = turns[turns.length - 1];
  return last?.role === "assistant" && !last.text ? turns.slice(0, -1) : turns;
}

export type RegenerateTarget = {
  baseTurns: Turn[];
  userTurn: Turn;
};

/**
 * Returns the preceding user turn and prior conversation slice when the thread
 * ends with an assistant reply that can be safely regenerated.
 * Post-reload image-only turns (no text, no in-memory preview) return `null`.
 */
export function findRegeneratableTarget(
  turns: Turn[],
): RegenerateTarget | null {
  if (turns.length < 2) return null;
  const lastTurn = turns[turns.length - 1];
  const userTurn = turns[turns.length - 2];
  if (lastTurn.role !== "assistant" || userTurn.role !== "user") return null;
  if (!userTurn.text.trim() && !userTurn.imagePreviewUrl) return null;
  return {
    baseTurns: turns.slice(0, -2),
    userTurn,
  };
}

export function newTurnId(): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return crypto.randomUUID();
  }
  return `turn-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function ensureTurnIds(turns: Turn[]): Turn[] {
  return turns.map((turn) => {
    const id = typeof turn.id === "string" ? turn.id.trim() : "";
    return id
      ? turn.id === id
        ? turn
        : { ...turn, id }
      : { ...turn, id: newTurnId() };
  });
}

export function appendTurns(turns: Turn[], ...add: Turn[]): Turn[] {
  return capTurns(ensureTurnIds([...turns, ...add]));
}

function stripEphemeralImage(turn: Turn): Turn {
  if (turn.imagePreviewUrl === undefined) return turn;
  const { imagePreviewUrl: _drop, ...rest } = turn;
  return rest;
}

export function serializeTurns(turns: Turn[]): string {
  return JSON.stringify(
    keepLatestContext(capTurns(ensureTurnIds(turns))).map(stripEphemeralImage),
  );
}

/** Corrupt or foreign storage reads as an empty list. */
export function parseTurns(raw: string | null): Turn[] {
  try {
    const list: unknown = JSON.parse(raw ?? "[]");
    if (!Array.isArray(list)) return [];
    const kept = capTurns(
      list
        .filter(
          (t): t is Turn =>
            !!t &&
            (t.role === "user" || t.role === "assistant") &&
            typeof t.text === "string" &&
            (t.role === "user" || t.text !== ""),
        )
        .map((t) => {
          const {
            id,
            role,
            text,
            partial,
            hasImage,
            context,
            verifiedTxIds,
            draft,
            draftSettled,
            widgets: rawWidgets,
          } = t as Turn;
          const turnId =
            typeof id === "string" && id.trim() ? id.trim() : newTurnId();
          const base: Turn =
            role === "assistant" && partial === true
              ? { id: turnId, role, text, partial }
              : role === "user" && hasImage === true
                ? { id: turnId, role, text, hasImage: true }
                : { id: turnId, role, text };
          const withContext =
            typeof context === "string" ? { ...base, context } : base;
          if (role !== "assistant") return withContext;
          const cleanIds = sanitizeVerifiedTxIds(verifiedTxIds);
          const withIds = cleanIds
            ? { ...withContext, verifiedTxIds: cleanIds }
            : withContext;
          const cleanDraft =
            sanitizeDraft(draft) ?? draftFromContext(withIds.context);
          const withDraft = cleanDraft
            ? { ...withIds, draft: cleanDraft }
            : withIds;
          const fromContext = widgetsFromContext(withDraft.context);
          const cleanWidgets =
            sanitizeChatReadWidgets(rawWidgets) ?? fromContext;
          const withWidgets = cleanWidgets
            ? { ...withDraft, widgets: cleanWidgets }
            : withDraft;
          if (
            draftSettled &&
            (draftSettled.status === "confirmed" ||
              draftSettled.status === "cancelled")
          ) {
            return {
              ...withWidgets,
              draftSettled: {
                status: draftSettled.status,
                viewPath:
                  typeof draftSettled.viewPath === "string"
                    ? draftSettled.viewPath
                    : undefined,
              },
            };
          }
          return withWidgets;
        }),
    );
    return keepLatestContext(ensureTurnIds(kept));
  } catch {
    return [];
  }
}

export function loadTurns(key: string): Turn[] {
  try {
    return parseTurns(sessionStorage.getItem(key));
  } catch {
    return [];
  }
}

/** Near the bottom, so new tokens can follow. A reader who scrolled up stays put. */
export function stickToBottom(el: {
  scrollHeight: number;
  scrollTop: number;
  clientHeight: number;
}): boolean {
  return el.scrollHeight - el.scrollTop - el.clientHeight < 48;
}

/** Panel is anchored bottom-right, so dragging the top-left grip up-left grows it. */
export function resizeFromCorner(
  start: { x: number; y: number; w: number; h: number },
  point: { x: number; y: number },
  bounds: { minW: number; minH: number; maxW: number; maxH: number },
): { w: number; h: number } {
  return {
    w: Math.min(
      bounds.maxW,
      Math.max(bounds.minW, start.w + start.x - point.x),
    ),
    h: Math.min(
      bounds.maxH,
      Math.max(bounds.minH, start.h + start.y - point.y),
    ),
  };
}

export const CHAT_PANEL_DEFAULT_SIZE = { w: 400, h: 480 } as const;

/** 拖拉離開最大化時，用當下視窗算出起始寬高；顯示中的最大化尺寸由 CSS calc 跟隨。 */
export function maximizedChatPanelSize(viewport: {
  width: number;
  height: number;
}): { w: number; h: number } {
  return {
    w: Math.max(0, Math.floor(viewport.width - 32)),
    h: Math.max(0, Math.floor(viewport.height - 120)),
  };
}
