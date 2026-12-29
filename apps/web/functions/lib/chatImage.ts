/** Server-side validation and multimodal content builder for chat images (157-chat-image-analysis). */

export const CHAT_IMAGE_ALLOWED_MIMES = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

export type ChatImageMime = (typeof CHAT_IMAGE_ALLOWED_MIMES)[number];

/** Exact decoded byte cap: 1.5 MiB. */
export const CHAT_IMAGE_MAX_BYTES = 1_572_864;

export const DEFAULT_IMAGE_PROMPT =
  "請摘要這張圖片中的關鍵財務資訊（例如商家、日期、幣別、品項、總金額、付款方式）。若圖片模糊或不含財務資訊，請誠實說明。最後可簡短提示使用者可以繼續提問或請我建立記帳草稿。";

const IMAGE_FOLLOWUP_CONFIRM_RE =
  /^(?:要|好|好啊|好呀|好的|好喔|可以|行|ok|okay|yes|y|麻煩|麻煩你|麻煩了|幫我記|幫我建|建立草稿|開草稿|記吧|記一下|記這筆|幫我記這筆|幫我建立草稿)[!！。.~～]*$/i;

/**
 * True when a short follow-up message confirms or requests recording the
 * preceding image-analysis summary (e.g. "要", "好", "建立草稿", "ok").
 */
export function chatLooksLikeImageFollowupConfirm(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return false;
  return IMAGE_FOLLOWUP_CONFIRM_RE.test(trimmed);
}

export type ValidatedChatImage = {
  dataUrl: string;
  mimeType: ChatImageMime;
  bytes: number;
};

export type ParseChatImageResult =
  { ok: true; image: ValidatedChatImage | null } | { ok: false; error: string };

const DATA_URI_HEADER_RE = /^data:([^;,\s]+);base64$/i;
const BASE64_BODY_RE = /^[A-Za-z0-9+/]+={0,2}$/;
const MAX_BASE64_LENGTH = Math.ceil(CHAT_IMAGE_MAX_BYTES / 3) * 4;
const ALLOWED_MIME_SET: ReadonlySet<string> = new Set(CHAT_IMAGE_ALLOWED_MIMES);

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === "object" && !Array.isArray(v);
}

function decodedBase64Bytes(cleanBase64: string): number {
  const padding = cleanBase64.endsWith("==")
    ? 2
    : cleanBase64.endsWith("=")
      ? 1
      : 0;
  return Math.floor((cleanBase64.length * 3) / 4) - padding;
}

/**
 * Validates optional `body.image` from `POST /api/chat`.
 * Returns `{ ok: true, image: null }` when absent or null.
 */
export function parseChatImage(body: unknown): ParseChatImageResult {
  if (!isPlainObject(body)) return { ok: true, image: null };
  const raw = body.image;
  if (raw === undefined || raw === null) return { ok: true, image: null };
  if (!isPlainObject(raw) || typeof raw.dataUrl !== "string") {
    return { ok: false, error: "圖片格式無效" };
  }
  const trimmed = raw.dataUrl.trim();
  const comma = trimmed.indexOf(",");
  if (comma < 0) {
    return { ok: false, error: "圖片格式無效" };
  }
  const headerMatch = DATA_URI_HEADER_RE.exec(trimmed.slice(0, comma));
  if (!headerMatch) {
    return { ok: false, error: "圖片格式無效" };
  }
  const mime = headerMatch[1].toLowerCase();
  if (!ALLOWED_MIME_SET.has(mime)) {
    return { ok: false, error: "僅支援 JPEG、PNG 或 WebP 圖片" };
  }
  const cleanBase64 = trimmed.slice(comma + 1).replace(/\s+/g, "");
  if (!cleanBase64) {
    return { ok: false, error: "圖片資料無效" };
  }
  if (cleanBase64.length > MAX_BASE64_LENGTH) {
    return {
      ok: false,
      error: "圖片超過大小上限（1.5 MB），請壓縮後重試",
    };
  }
  if (cleanBase64.length % 4 !== 0 || !BASE64_BODY_RE.test(cleanBase64)) {
    return { ok: false, error: "圖片資料無效" };
  }
  const bytes = decodedBase64Bytes(cleanBase64);
  if (bytes < 1) {
    return { ok: false, error: "圖片資料無效" };
  }
  if (bytes > CHAT_IMAGE_MAX_BYTES) {
    return {
      ok: false,
      error: "圖片超過大小上限（1.5 MB），請壓縮後重試",
    };
  }
  return {
    ok: true,
    image: {
      dataUrl: `data:${mime};base64,${cleanBase64}`,
      mimeType: mime as ChatImageMime,
      bytes,
    },
  };
}

export type ChatUserContentPart =
  | { type: "text"; text: string }
  | { type: "image_url"; image_url: { url: string } };

/**
 * Builds the `user` message `content` for Workers AI.
 * Keeps text-only requests as a plain string to preserve existing behavior.
 */
export function buildChatUserContent(
  text: string,
  image: ValidatedChatImage | null,
): string | ChatUserContentPart[] {
  if (!image) return text;
  const effectiveText = text.trim() || DEFAULT_IMAGE_PROMPT;
  return [
    { type: "text", text: effectiveText },
    { type: "image_url", image_url: { url: image.dataUrl } },
  ];
}
