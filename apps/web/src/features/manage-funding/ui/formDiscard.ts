export type ActiveFormSlot = null | "bank" | "child" | "other";

export function confirmDiscardUnsaved(message = "捨棄未儲存的變更？"): boolean {
  return window.confirm(message);
}
