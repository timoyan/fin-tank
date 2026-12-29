import { ImagePlus, X } from "lucide-react";
import {
  type ChangeEvent,
  type ClipboardEvent,
  type DragEvent,
  type FormEvent,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  CHAT_IMAGE_ALLOWED_MIMES,
  type ChatImageMime,
  compressChatImage,
  isSupportedChatImageMime,
} from "@/shared/lib/compressChatImage";

export type PendingChatImage = {
  dataUrl: string;
  mimeType: ChatImageMime;
  bytes: number;
  width: number;
  height: number;
  name: string;
};

type AttachmentState =
  | { status: "idle"; notice?: string }
  | { status: "compressing"; notice?: string }
  | { status: "ready"; image: PendingChatImage; notice?: string }
  | { status: "error"; message: string };

const ACCEPT_ATTR = CHAT_IMAGE_ALLOWED_MIMES.join(",");
const MULTI_FILE_NOTICE = "單次限附一張圖片，已選取第一張";

export function ChatComposer({
  text,
  onTextChange,
  busy,
  dock,
  resetNonce,
  onSend,
  onStop,
}: {
  text: string;
  onTextChange: (next: string) => void;
  busy: boolean;
  dock: "desk" | "phone";
  resetNonce: number;
  onSend: (payload: { text: string; image: PendingChatImage | null }) => void;
  onStop: () => void;
}) {
  const [attachment, setAttachment] = useState<AttachmentState>({
    status: "idle",
  });
  const fileInputRef = useRef<HTMLInputElement>(null);
  const requestIdRef = useRef(0);
  const prevResetNonceRef = useRef(resetNonce);

  useEffect(() => {
    if (prevResetNonceRef.current === resetNonce) return;
    prevResetNonceRef.current = resetNonce;
    requestIdRef.current += 1;
    setAttachment({ status: "idle" });
    if (fileInputRef.current) fileInputRef.current.value = "";
  }, [resetNonce]);

  useEffect(
    () => () => {
      requestIdRef.current += 1;
    },
    [],
  );

  async function attachFiles(files: File[]) {
    if (busy || files.length === 0) return;
    const notice = files.length > 1 ? MULTI_FILE_NOTICE : undefined;
    const firstImage = files.find((f) =>
      f.type.toLowerCase().startsWith("image/"),
    );
    const target = firstImage ?? files[0];
    const seq = ++requestIdRef.current;

    if (!isSupportedChatImageMime(target.type)) {
      setAttachment({
        status: "error",
        message: "僅支援 JPEG、PNG 或 WebP 圖片",
      });
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }

    setAttachment({ status: "compressing", notice });
    try {
      const compressed = await compressChatImage(target);
      if (requestIdRef.current !== seq) return;
      setAttachment({
        status: "ready",
        image: {
          ...compressed,
          name: target.name || "貼上的圖片",
        },
        notice,
      });
    } catch (error) {
      if (requestIdRef.current !== seq) return;
      const message =
        error instanceof Error && error.message
          ? error.message
          : "無法讀取此圖片，請確認檔案未損壞";
      setAttachment({ status: "error", message });
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const list = event.target.files ? Array.from(event.target.files) : [];
    if (list.length > 0) {
      void attachFiles(list);
    }
  }

  function handlePaste(event: ClipboardEvent<HTMLFormElement>) {
    const items = event.clipboardData?.items;
    const pastedImages: File[] = [];
    if (items) {
      for (const item of Array.from(items)) {
        if (
          item.kind === "file" &&
          item.type.toLowerCase().startsWith("image/")
        ) {
          const file = item.getAsFile();
          if (file) pastedImages.push(file);
        }
      }
    }
    if (pastedImages.length === 0 && event.clipboardData?.files?.length) {
      for (const file of Array.from(event.clipboardData.files)) {
        if (file.type.toLowerCase().startsWith("image/")) {
          pastedImages.push(file);
        }
      }
    }
    if (pastedImages.length === 0) return;
    event.preventDefault();
    void attachFiles(pastedImages);
  }

  function handleDragOver(event: DragEvent<HTMLFormElement>) {
    event.preventDefault();
    if (event.dataTransfer) {
      event.dataTransfer.dropEffect = busy ? "none" : "copy";
    }
  }

  function handleDrop(event: DragEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const list = event.dataTransfer?.files
      ? Array.from(event.dataTransfer.files)
      : [];
    if (list.length > 0) {
      void attachFiles(list);
    }
  }

  function handleRemove() {
    if (busy) return;
    requestIdRef.current += 1;
    setAttachment({ status: "idle" });
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || attachment.status === "compressing") return;
    const trimmed = text.trim();
    const image = attachment.status === "ready" ? attachment.image : null;
    if (!trimmed && !image) return;
    onSend({ text: trimmed, image });
    requestIdRef.current += 1;
    setAttachment({ status: "idle" });
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  const isCompressing = attachment.status === "compressing";
  const hasReadyImage = attachment.status === "ready";
  const canSend = !busy && !isCompressing && (!!text.trim() || hasReadyImage);
  const touchIconStyle =
    dock === "phone"
      ? {
          minHeight: "var(--ft-touch-min)",
          minWidth: "var(--ft-touch-min)",
        }
      : undefined;
  const touchBtnStyle =
    dock === "phone" ? { minHeight: "var(--ft-touch-min)" } : undefined;

  return (
    <form
      onSubmit={handleSubmit}
      onPaste={handlePaste}
      onDragOver={handleDragOver}
      onDrop={handleDrop}
      style={{
        flexShrink: 0,
        display: "flex",
        flexDirection: "column",
        gap: "var(--ft-space-2)",
        padding: 12,
        minWidth: 0,
        overflow: "hidden",
      }}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept={ACCEPT_ATTR}
        aria-label="選擇圖片檔案"
        tabIndex={-1}
        disabled={busy}
        onChange={handleFileChange}
        className="ft-sr-only"
      />
      {attachment.status === "compressing" ? (
        <div
          role="status"
          style={{
            fontSize: "var(--ft-font-size-xs)",
            color: "var(--ft-text-muted)",
          }}
        >
          圖片處理中…
        </div>
      ) : null}
      {attachment.status === "ready" ? (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "var(--ft-space-2)",
            padding: "var(--ft-space-1)",
            background: "var(--ft-surface)",
            border: "1px solid var(--ft-border)",
            borderRadius: "var(--ft-radius-md)",
            minWidth: 0,
          }}
        >
          <img
            src={attachment.image.dataUrl}
            alt="待送出圖片預覽"
            style={{
              width: 48,
              height: 48,
              objectFit: "cover",
              borderRadius: "var(--ft-radius-sm)",
              border: "1px solid var(--ft-border)",
              flexShrink: 0,
            }}
          />
          <div
            style={{
              flex: 1,
              minWidth: 0,
              overflow: "hidden",
            }}
          >
            <div
              style={{
                fontSize: "var(--ft-font-size-xs)",
                color: "var(--ft-text)",
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
              }}
            >
              {attachment.image.name}
            </div>
            {attachment.notice ? (
              <div
                role="status"
                style={{
                  fontSize: "var(--ft-font-size-xs)",
                  color: "var(--ft-text-muted)",
                }}
              >
                {attachment.notice}
              </div>
            ) : null}
          </div>
          <button
            type="button"
            className="ft-btn ft-btn--icon ft-btn--ghost"
            aria-label="移除圖片"
            disabled={busy}
            onClick={handleRemove}
            style={touchIconStyle}
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>
      ) : null}
      {attachment.status === "error" ? (
        <div
          role="alert"
          style={{
            fontSize: "var(--ft-font-size-xs)",
            color: "var(--ft-danger)",
            overflowWrap: "anywhere",
          }}
        >
          {attachment.message}
        </div>
      ) : null}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 6,
          minWidth: 0,
        }}
      >
        <button
          type="button"
          className="ft-btn ft-btn--icon ft-btn--ghost"
          aria-label="附加圖片"
          disabled={busy}
          onClick={() => fileInputRef.current?.click()}
          style={{ ...touchIconStyle, flexShrink: 0 }}
        >
          <ImagePlus size={18} aria-hidden="true" />
        </button>
        <input
          className="ark-input"
          value={text}
          aria-label="要送給模型的句子"
          onChange={(event) => {
            onTextChange(event.target.value);
            if (attachment.status === "error") {
              setAttachment({ status: "idle" });
            }
          }}
          style={{ flex: 1, minWidth: 0 }}
        />
        <button
          type="submit"
          className="ft-btn"
          disabled={!canSend}
          style={{ ...touchBtnStyle, flexShrink: 0 }}
        >
          送出
        </button>
        <button
          type="button"
          className="ft-btn ft-btn--ghost"
          disabled={!busy}
          onClick={onStop}
          style={{ ...touchBtnStyle, flexShrink: 0 }}
        >
          停止
        </button>
      </div>
    </form>
  );
}
