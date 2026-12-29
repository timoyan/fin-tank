import { i18n } from "@/shared/i18n";

export type ActiveFormSlot = null | "bank" | "child" | "other";

export function confirmDiscardUnsaved(message?: string): boolean {
  const msg =
    message ??
    i18n.t("funding.discardConfirm", {
      ns: "tanks",
      defaultValue: "捨棄未儲存的變更？",
    });
  return window.confirm(msg);
}
