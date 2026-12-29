/**
 * Browser EXIF-aware image compressor for 「聊聊」 multimodal turns (157-chat-image-analysis).
 * Targets ≤ 512 KB (≤ 1280px longest edge) with a hard cap of 1.5 MiB decoded bytes.
 */

import { i18n } from "@/shared/i18n";

export const CHAT_IMAGE_MAX_EDGE = 1280;
export const CHAT_IMAGE_TARGET_BYTES = 512 * 1024;
export const CHAT_IMAGE_HARD_MAX_BYTES = 1_572_864;

export const CHAT_IMAGE_ALLOWED_MIMES = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

export type ChatImageMime = (typeof CHAT_IMAGE_ALLOWED_MIMES)[number];

export type CompressedChatImage = {
  dataUrl: string;
  mimeType: ChatImageMime;
  bytes: number;
  width: number;
  height: number;
};

const ALLOWED_MIME_SET: ReadonlySet<string> = new Set(CHAT_IMAGE_ALLOWED_MIMES);
const QUALITY_STEPS = [0.82, 0.72, 0.62, 0.5] as const;
const ENCODE_ORDER: readonly ChatImageMime[] = ["image/webp", "image/jpeg"];
const FALLBACK_MAX_EDGE = 960;

export function isSupportedChatImageMime(mime: string): mime is ChatImageMime {
  return ALLOWED_MIME_SET.has(mime.toLowerCase());
}

/** Scales width/height proportionally so longest edge is at most `maxEdge`. */
export function computeScaledSize(
  width: number,
  height: number,
  maxEdge = CHAT_IMAGE_MAX_EDGE,
): { width: number; height: number } {
  if (width <= 0 || height <= 0) return { width: 0, height: 0 };
  const longest = Math.max(width, height);
  if (longest <= maxEdge) {
    return { width: Math.round(width), height: Math.round(height) };
  }
  const scale = maxEdge / longest;
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

/** Computes exact decoded byte length from a base64 data URI. */
export function estimateDataUrlBytes(dataUrl: string): number {
  const comma = dataUrl.indexOf(",");
  if (comma < 0) return 0;
  const b64 = dataUrl.slice(comma + 1).replace(/\s+/g, "");
  if (!b64) return 0;
  const padding = b64.endsWith("==") ? 2 : b64.endsWith("=") ? 1 : 0;
  return Math.max(0, Math.floor((b64.length * 3) / 4) - padding);
}

function encodeCanvas(
  bitmap: ImageBitmap,
  width: number,
  height: number,
  qualities: readonly number[],
): CompressedChatImage | null {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error(i18n.t("chat:imageErrors.unsupportedBrowser"));
  }
  ctx.drawImage(bitmap, 0, 0, width, height);

  let smallest: CompressedChatImage | null = null;
  for (const mimeType of ENCODE_ORDER) {
    for (const quality of qualities) {
      const dataUrl = canvas.toDataURL(mimeType, quality);
      if (!dataUrl.startsWith(`data:${mimeType};base64,`)) continue;
      const bytes = estimateDataUrlBytes(dataUrl);
      if (bytes <= 0) continue;
      const candidate: CompressedChatImage = {
        dataUrl,
        mimeType,
        bytes,
        width,
        height,
      };
      if (!smallest || bytes < smallest.bytes) smallest = candidate;
      if (bytes <= CHAT_IMAGE_TARGET_BYTES) return candidate;
    }
  }
  return smallest;
}

/**
 * Validates, EXIF-orients, resizes, and compresses a user-selected image file
 * into a base64 data URI suitable for `POST /api/chat`.
 */
export async function compressChatImage(
  file: Blob,
): Promise<CompressedChatImage> {
  const mime = (file.type || "").toLowerCase();
  if (!isSupportedChatImageMime(mime)) {
    throw new Error(i18n.t("chat:imageErrors.unsupportedMime"));
  }
  if (file.size <= 0) {
    throw new Error(i18n.t("chat:imageErrors.invalidData"));
  }
  if (typeof createImageBitmap !== "function") {
    throw new Error(i18n.t("chat:imageErrors.unsupportedBrowser"));
  }

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new Error(i18n.t("chat:imageErrors.readError"));
  }

  try {
    const primary = computeScaledSize(
      bitmap.width,
      bitmap.height,
      CHAT_IMAGE_MAX_EDGE,
    );
    if (primary.width <= 0 || primary.height <= 0) {
      throw new Error(i18n.t("chat:imageErrors.readError"));
    }

    let best = encodeCanvas(
      bitmap,
      primary.width,
      primary.height,
      QUALITY_STEPS,
    );
    if (best && best.bytes <= CHAT_IMAGE_TARGET_BYTES) {
      return best;
    }

    if (
      (!best || best.bytes > CHAT_IMAGE_HARD_MAX_BYTES) &&
      Math.max(primary.width, primary.height) > FALLBACK_MAX_EDGE
    ) {
      const smaller = computeScaledSize(
        bitmap.width,
        bitmap.height,
        FALLBACK_MAX_EDGE,
      );
      const retry = encodeCanvas(bitmap, smaller.width, smaller.height, [0.5]);
      if (retry && (!best || retry.bytes < best.bytes)) {
        best = retry;
      }
    }

    if (!best) {
      throw new Error(i18n.t("chat:imageErrors.compressFailed"));
    }
    if (best.bytes > CHAT_IMAGE_HARD_MAX_BYTES) {
      throw new Error(i18n.t("chat:imageErrors.tooLarge"));
    }
    return best;
  } finally {
    bitmap.close?.();
  }
}
