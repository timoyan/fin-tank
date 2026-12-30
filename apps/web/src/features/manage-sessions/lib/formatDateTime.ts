import { getActiveLocale } from "@/shared/i18n";

export function formatDateTime(ts: number): string {
  try {
    return new Date(ts).toLocaleString(getActiveLocale(), {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return String(ts);
  }
}
