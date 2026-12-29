import type {
  LedgerCategory,
  LedgerCategoryTemplate,
} from "@/shared/model/finance/types";
import { newLedgerCategoryId } from "@/shared/model/finance/types";

/**
 * VR-01–05：驗證帳本科目範本。
 * @param existing 同使用者全部範本（含已刪亦可；唯一性只比對未刪）
 */
export function validateLedgerCategoryTemplate(
  tpl: { id?: string; name: string; names: string[] },
  existing: LedgerCategoryTemplate[],
): string | null {
  const name = (tpl.name ?? "").trim();
  if (!name) return "請輸入範本名稱";

  const taken = existing.some(
    (t) =>
      t.is_deleted !== 1 && t.id !== tpl.id && (t.name || "").trim() === name,
  );
  if (taken) return "已有相同名稱的範本";

  const rawNames = Array.isArray(tpl.names) ? tpl.names : [];
  const trimmed = rawNames.map((n) => (n ?? "").trim());
  if (trimmed.length === 0) return "請至少新增一個科目";
  if (trimmed.some((n) => !n)) return "科目名稱不可空白";

  const seen = new Set<string>();
  for (const n of trimmed) {
    if (seen.has(n)) return "同一範本內科目名稱不可重複";
    seen.add(n);
  }
  return null;
}

/** 依有序名稱種子帳本科目（新 id；不連回範本） */
export function seedLedgerCategoriesFromNames(
  ledgerId: string,
  names: string[],
  now = Date.now(),
): LedgerCategory[] {
  return names
    .map((n) => (n ?? "").trim())
    .filter(Boolean)
    .map((name) => ({
      id: newLedgerCategoryId(),
      ledger_id: ledgerId,
      name,
      updated_at: now,
      is_deleted: 0 as const,
    }));
}

/** 正規化寫入用：trim 名稱與科目列 */
export function normalizeLedgerCategoryTemplateInput(tpl: {
  id: string;
  name: string;
  names: string[];
  is_deleted?: number;
}): Omit<LedgerCategoryTemplate, "updated_at"> {
  return {
    id: tpl.id,
    name: (tpl.name ?? "").trim(),
    names: (tpl.names || []).map((n) => (n ?? "").trim()).filter(Boolean),
    is_deleted: tpl.is_deleted === 1 ? 1 : 0,
  };
}
