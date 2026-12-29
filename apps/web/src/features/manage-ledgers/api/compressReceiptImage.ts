/**
 * Compress a receipt image in the browser before upload.
 * Longest edge ≤ 1600px; target ≤ ~1MB; prefer webp else jpeg.
 * Uses createImageBitmap with EXIF orientation when available.
 */
import { i18n } from "@/shared/i18n";

export const RECEIPT_MAX_EDGE = 1600;
export const RECEIPT_TARGET_BYTES = 1024 * 1024;
export const RECEIPT_HARD_MAX_BYTES = 5 * 1024 * 1024;

export type CompressReceiptResult = {
  blob: Blob;
  contentType: "image/webp" | "image/jpeg";
  width: number;
  height: number;
};

export function computeReceiptScale(
  width: number,
  height: number,
  maxEdge = RECEIPT_MAX_EDGE,
): { width: number; height: number; scale: number } {
  const w = Math.max(1, width);
  const h = Math.max(1, height);
  const longest = Math.max(w, h);
  if (longest <= maxEdge) {
    return { width: w, height: h, scale: 1 };
  }
  const scale = maxEdge / longest;
  return {
    width: Math.max(1, Math.round(w * scale)),
    height: Math.max(1, Math.round(h * scale)),
    scale,
  };
}

function canvasToBlob(
  canvas: HTMLCanvasElement | OffscreenCanvas,
  type: string,
  quality: number,
): Promise<Blob | null> {
  if (
    typeof OffscreenCanvas !== "undefined" &&
    canvas instanceof OffscreenCanvas
  ) {
    return canvas.convertToBlob({ type, quality });
  }
  return new Promise((resolve) => {
    (canvas as HTMLCanvasElement).toBlob((b) => resolve(b), type, quality);
  });
}

async function encodePreferWebp(
  canvas: HTMLCanvasElement | OffscreenCanvas,
): Promise<{ blob: Blob; contentType: "image/webp" | "image/jpeg" } | null> {
  const qualities = [0.8, 0.72, 0.62, 0.5];
  for (const type of ["image/webp", "image/jpeg"] as const) {
    for (const q of qualities) {
      const blob = await canvasToBlob(canvas, type, q);
      if (!blob || blob.size === 0) continue;
      // webp unsupported → browser may return empty or wrong type
      if (type === "image/webp" && blob.type && !blob.type.includes("webp")) {
        break;
      }
      if (blob.size <= RECEIPT_TARGET_BYTES) {
        return { blob, contentType: type };
      }
      // keep trying lower quality; if last quality still over target, accept if under hard max
      if (
        q === qualities[qualities.length - 1] &&
        blob.size <= RECEIPT_HARD_MAX_BYTES
      ) {
        return { blob, contentType: type };
      }
    }
  }
  return null;
}

/**
 * Compress File/Blob to upload-ready image.
 * Rejects non-images / encode failures (do not upload original).
 */
export async function compressReceiptImage(
  input: Blob,
): Promise<CompressReceiptResult> {
  if (!(input instanceof Blob) || input.size <= 0) {
    throw new Error(i18n.t("share:receipts.invalidImage"));
  }
  if (input.size > RECEIPT_HARD_MAX_BYTES * 4) {
    // absurd raw size — refuse before decode
    throw new Error(i18n.t("share:receipts.imageTooLarge"));
  }

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(input, {
      // Prefer EXIF orientation so phones aren't upside-down
      imageOrientation: "from-image",
    } as ImageBitmapOptions);
  } catch {
    throw new Error(i18n.t("share:receipts.unreadableImage"));
  }

  try {
    const { width, height } = computeReceiptScale(bitmap.width, bitmap.height);
    let canvas: HTMLCanvasElement | OffscreenCanvas;
    let ctx:
      | CanvasRenderingContext2D
      | OffscreenCanvasRenderingContext2D
      | null;

    if (typeof OffscreenCanvas !== "undefined") {
      canvas = new OffscreenCanvas(width, height);
      ctx = canvas.getContext("2d");
    } else {
      const el = document.createElement("canvas");
      el.width = width;
      el.height = height;
      canvas = el;
      ctx = el.getContext("2d");
    }
    if (!ctx) throw new Error(i18n.t("share:receipts.cannotCompress"));

    ctx.drawImage(bitmap, 0, 0, width, height);
    const encoded = await encodePreferWebp(canvas);
    if (!encoded) throw new Error(i18n.t("share:receipts.compressFailed"));
    if (encoded.blob.size > RECEIPT_HARD_MAX_BYTES) {
      throw new Error(i18n.t("share:receipts.stillOverLimit"));
    }

    return {
      blob: encoded.blob,
      contentType: encoded.contentType,
      width,
      height,
    };
  } finally {
    bitmap.close();
  }
}
