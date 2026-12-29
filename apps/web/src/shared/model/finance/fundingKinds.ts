import { i18n } from "@/shared/i18n";
import {
  getFundingKindDisplayName,
  normalizeCardLast4,
} from "@/shared/model/finance/tankTypes";
import type {
  Bank,
  FundingKind,
  FundingLocation,
  Tank,
} from "@/shared/model/finance/types";

export function clampStatementDay(
  year: number,
  month: number,
  day: number,
): number {
  if (!Number.isFinite(day) || day < 1) return 1;
  const dim = new Date(year, month, 0).getDate();
  return Math.min(Math.max(1, Math.floor(day)), dim);
}

export function parseStatementDay(v: unknown): number | null {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string" && v.trim() !== "") {
    const n = Number(v);
    if (Number.isFinite(n)) return n;
  }
  return null;
}

export function normalizeBank(
  raw: Partial<Bank> & { id: string; name?: string },
): Bank {
  let day: number | null = null;
  if (
    raw.typical_statement_day != null &&
    Number.isFinite(Number(raw.typical_statement_day))
  ) {
    const n = Math.floor(Number(raw.typical_statement_day));
    day = n >= 1 && n <= 31 ? n : null;
  }
  return {
    id: raw.id,
    name: (raw.name || "").trim() || "未命名銀行",
    typical_statement_day: day,
    updated_at: raw.updated_at || Date.now(),
    is_deleted: raw.is_deleted ? 1 : 0,
  };
}

export function normalizeFundingKind(raw: unknown): FundingKind {
  if (
    raw === "bank_account" ||
    raw === "credit_card" ||
    raw === "cash" ||
    raw === "other"
  ) {
    return raw;
  }
  return "other";
}

/**
 * 信用卡末四碼表單驗證（寫入前）。
 * 剝除非數字後：空＝通過；非空必須恰好 4 位。不依賴 normalizeCardLast4 的靜默截斷／清空。
 */
export function validateCreditCardLast4Input(raw: string): string | null {
  const digits = String(raw ?? "").replace(/\D/g, "");
  if (digits.length === 0) return null;
  if (digits.length !== 4) {
    return i18n.t("validation.cardLast4", {
      ns: "common",
      defaultValue: "卡號末四碼須為 4 位數字",
    });
  }
  return null;
}

export function normalizeFundingLocation(
  raw: Partial<FundingLocation> & { id: string },
): FundingLocation {
  const kind = normalizeFundingKind(raw.kind);
  const bankId =
    kind === "bank_account" || kind === "credit_card"
      ? raw.bank_id || null
      : null;
  const canPay = kind === "other" ? (raw.can_pay ? 1 : 0) : 1;
  return {
    id: raw.id,
    name: (raw.name || "").trim() || raw.id,
    kind,
    bank_id: bankId,
    currency: raw.currency || "TWD",
    balance: Number(raw.balance) || 0,
    card_last4:
      kind === "credit_card" ? normalizeCardLast4(raw.card_last4) : null,
    can_pay: canPay,
    updated_at: raw.updated_at || Date.now(),
    is_deleted: raw.is_deleted ? 1 : 0,
  };
}

/** 舊 tank.type → kind 啟發式（遷移用） */
export function kindFromLegacyTankType(
  type: string | undefined | null,
): FundingKind {
  if (type === "cash") return "cash";
  if (type === "credit_card" || type === "liability") return "credit_card";
  if (type === "asset") return "cash";
  return "other";
}

export function fundingLocationFromTank(
  tank: Tank,
  bankId: string | null = null,
): FundingLocation {
  const kind = tank.kind || kindFromLegacyTankType(tank.type);
  return normalizeFundingLocation({
    id: tank.id,
    name: tank.name,
    kind,
    bank_id:
      kind === "bank_account" || kind === "credit_card"
        ? (bankId ?? tank.bank_id ?? null)
        : null,
    currency: tank.currency,
    balance: tank.balance,
    card_last4: tank.card_last4,
    can_pay: tank.can_pay ?? 1,
    updated_at: tank.updated_at,
    is_deleted: tank.is_deleted,
  });
}

/** 鏡像給仍讀 tanks 的舊路徑（type 粗推） */
export function tankMirrorFromFunding(loc: FundingLocation): Tank {
  const type =
    loc.kind === "credit_card"
      ? "credit_card"
      : loc.kind === "cash"
        ? "cash"
        : loc.kind === "bank_account"
          ? "cash"
          : "cash";
  return {
    id: loc.id,
    name: loc.name,
    type,
    balance: loc.balance,
    currency: loc.currency,
    card_last4: loc.card_last4,
    kind: loc.kind,
    bank_id: loc.bank_id,
    can_pay: loc.can_pay,
    updated_at: loc.updated_at,
    is_deleted: loc.is_deleted,
  };
}

export function isPayableFunding(loc: FundingLocation): boolean {
  if (loc.is_deleted === 1) return false;
  if (loc.kind === "other") return loc.can_pay === 1;
  return true;
}

export function listPayableFunding(locs: FundingLocation[]): FundingLocation[] {
  return locs.filter(isPayableFunding);
}

/** 支付／列表標籤：含 kind、幣別、銀行名、末四碼 */
export function formatFundingLabel(
  loc: Pick<
    FundingLocation,
    "name" | "kind" | "currency" | "card_last4" | "bank_id"
  >,
  banks: Bank[] = [],
): string {
  const kindName = getFundingKindDisplayName(loc.kind) ?? loc.kind;
  const currency = (loc.currency || "TWD").toUpperCase();
  const last4 = normalizeCardLast4(loc.card_last4);
  const suffix = last4 ? ` ${last4}` : "";
  const bank = loc.bank_id
    ? banks.find((b) => b.id === loc.bank_id && b.is_deleted !== 1)
    : undefined;
  const bankPrefix = bank ? `${bank.name} · ` : "";
  return `(${kindName})(${currency}) ${bankPrefix}${loc.name}${suffix}`;
}

export type FundingSelectGroup = {
  label: string;
  options: { value: string; label: string }[];
};

/** AppSelect 分組：依銀行；現金／其他歸「其他」 */
export function buildFundingSelectGroups(
  locs: FundingLocation[],
  banks: Bank[],
): FundingSelectGroup[] {
  const activeBanks = banks.filter((b) => b.is_deleted !== 1);
  const byBank = new Map<string, FundingLocation[]>();
  const other: FundingLocation[] = [];
  for (const loc of locs) {
    if (loc.bank_id && activeBanks.some((b) => b.id === loc.bank_id)) {
      const list = byBank.get(loc.bank_id) || [];
      list.push(loc);
      byBank.set(loc.bank_id, list);
    } else {
      other.push(loc);
    }
  }
  const groups: FundingSelectGroup[] = [];
  for (const b of activeBanks) {
    const items = byBank.get(b.id);
    if (!items?.length) continue;
    groups.push({
      label: b.name,
      options: items.map((l) => ({
        value: l.id,
        label: formatFundingLabel(l, banks),
      })),
    });
  }
  if (other.length) {
    groups.push({
      label: getFundingKindDisplayName("other") ?? "其他",
      options: other.map((l) => ({
        value: l.id,
        label: formatFundingLabel(l, banks),
      })),
    });
  }
  return groups;
}

export function fundingMatchingCurrency(
  locs: FundingLocation[],
  currencyCode: string,
): FundingLocation[] {
  const code = (currencyCode || "TWD").toUpperCase();
  return locs.filter(
    (l) => l.is_deleted !== 1 && (l.currency || "TWD").toUpperCase() === code,
  );
}

export function listTransferEligible(
  locs: FundingLocation[],
  sourceId: string,
): FundingLocation[] {
  const source = locs.find((l) => l.id === sourceId && l.is_deleted !== 1);
  if (!source || !isPayableFunding(source) || source.kind === "credit_card") {
    return [];
  }
  return locs.filter(
    (l) =>
      l.id !== sourceId &&
      isPayableFunding(l) &&
      l.kind !== "credit_card" &&
      l.currency === source.currency,
  );
}

export function listInvestmentFunding(
  locs: FundingLocation[],
): FundingLocation[] {
  return locs.filter(
    (l) =>
      l.is_deleted !== 1 && (l.kind === "cash" || l.kind === "bank_account"),
  );
}

export function shouldShowBalanceSummary(loc: FundingLocation): boolean {
  return loc.kind !== "credit_card";
}

export function validateFundingForBank(
  loc: FundingLocation,
  banks: Bank[],
): string | null {
  if (loc.kind === "bank_account" || loc.kind === "credit_card") {
    if (!loc.bank_id) return "銀行帳號／信用卡必須隸屬銀行";
    const b = banks.find((x) => x.id === loc.bank_id && x.is_deleted !== 1);
    if (!b) return "找不到所屬銀行";
  } else if (loc.bank_id) {
    return "現金／其他不可掛銀行";
  }
  return null;
}

export function canDeleteBank(
  bankId: string,
  locs: FundingLocation[],
): boolean {
  return !locs.some((l) => l.is_deleted !== 1 && l.bank_id === bankId);
}
