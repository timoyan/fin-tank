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
import { useTranslation } from "react-i18next";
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

type AttachmentNotice = "multiFileNotice";

type AttachmentError =
  | { kind: "key"; key: "composer.unsupportedMime" | "composer.readError" }
  | { kind: "raw"; message: string };

type AttachmentState =
  | { status: "idle"; notice?: AttachmentNotice }
  | { status: "compressing"; notice?: AttachmentNotice }
  | {
      status: "ready";
      image: PendingChatImage;
      isPastedDefault?: boolean;
      notice?: AttachmentNotice;
    }
  | { status: "error"; error: AttachmentError };

const ACCEPT_ATTR = CHAT_IMAGE_ALLOWED_MIMES.join(",");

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
  const { t } = useTranslation("chat");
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
    const notice: AttachmentNotice | undefined =
      files.length > 1 ? "multiFileNotice" : undefined;
    const firstImage = files.find((f) =>
      f.type.toLowerCase().startsWith("image/"),
    );
    const target = firstImage ?? files[0];
    const seq = ++requestIdRef.current;

    if (!isSupportedChatImageMime(target.type)) {
      setAttachment({
        status: "error",
        error: { kind: "key", key: "composer.unsupportedMime" },
      });
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }

    setAttachment({ status: "compressing", notice });
    try {
      const compressed = await compressChatImage(target);
      if (requestIdRef.current !== seq) return;
      const isPastedDefault = !target.name;
      setAttachment({
        status: "ready",
        image: {
          ...compressed,
          name: target.name || t("composer.pastedImageName"),
        },
        isPastedDefault,
        notice,
      });
    } catch (error) {
      if (requestIdRef.current !== seq) return;
      const attachmentError: AttachmentError =
        error instanceof Error && error.message
          ? { kind: "raw", message: error.message }
          : { kind: "key", key: "composer.readError" };
      setAttachment({ status: "error", error: attachmentError });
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
        aria-label={t("composer.fileInputAria")}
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
          {t("composer.compressing")}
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
            alt={t("composer.previewAlt")}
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
              {attachment.isPastedDefault
                ? t("composer.pastedImageName")
                : attachment.image.name}
            </div>
            {attachment.notice ? (
              <div
                role="status"
                style={{
                  fontSize: "var(--ft-font-size-xs)",
                  color: "var(--ft-text-muted)",
                }}
              >
                {t(`composer.${attachment.notice}`)}
              </div>
            ) : null}
          </div>
          <button
            type="button"
            className="ft-btn ft-btn--icon ft-btn--ghost"
            aria-label={t("composer.removeImageAria")}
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
          {attachment.error.kind === "key"
            ? t(attachment.error.key)
            : attachment.error.message}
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
          aria-label={t("composer.attachImageAria")}
          disabled={busy}
          onClick={() => fileInputRef.current?.click()}
          style={{ ...touchIconStyle, flexShrink: 0 }}
        >
          <ImagePlus size={18} aria-hidden="true" />
        </button>
        <input
          className="ark-input"
          value={text}
          aria-label={t("composer.inputAria")}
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
          {t("composer.send")}
        </button>
        <button
          type="button"
          className="ft-btn ft-btn--ghost"
          disabled={!busy}
          onClick={onStop}
          style={{ ...touchBtnStyle, flexShrink: 0 }}
        >
          {t("composer.stop")}
        </button>
      </div>
    </form>
  );
}
