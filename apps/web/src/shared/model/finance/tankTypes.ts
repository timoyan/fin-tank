import { i18n } from "@/shared/i18n";
import type {
  Tank,
  TankClassification,
  TankType,
  TankTypeDefinition,
} from "@/shared/model/finance/types";

const SEED_AT = 1;

/** 預設水箱類型（資產／負債） */
export const DEFAULT_TANK_TYPES: TankTypeDefinition[] = [
  {
    id: "cash",
    name: "現金水箱",
    classification: "asset",
    can_payoff: 0,
    can_use_for_investment: 1,
    updated_at: SEED_AT,
    is_deleted: 0,
  },
  {
    id: "credit_card",
    name: "信用卡水箱",
    classification: "liability",
    can_payoff: 1,
    can_use_for_investment: 0,
    updated_at: SEED_AT,
    is_deleted: 0,
  },
];

/** 舊字串 → 預設類型 id */
export function normalizeTankTypeId(raw: string | undefined | null): TankType {
  if (!raw) return "cash";
  if (raw === "asset") return "cash";
  if (raw === "liability") return "credit_card";
  return raw;
}

/**
 * 正規化卡號末四碼：剝除非數字；超過 4 位取末四碼；不足 4 位回 null。
 */
export function normalizeCardLast4(raw: unknown): string | null {
  if (raw == null) return null;
  const digits = String(raw).replace(/\D/g, "");
  if (digits.length < 4) return null;
  return digits.slice(-4);
}

export function normalizeTank(tank: Tank): Tank {
  return {
    ...tank,
    type: normalizeTankTypeId(tank.type as string),
    card_last4: normalizeCardLast4(tank.card_last4),
  };
}

/** 活躍水箱中卡號末四碼相符者（可多筆；OCR 自動歸類宜僅在唯一命中時套用） */
export function findTanksByCardLast4(
  tanks: Tank[],
  last4: string | null | undefined,
): Tank[] {
  const key = normalizeCardLast4(last4);
  if (!key) return [];
  return tanks.filter(
    (t) => t.is_deleted !== 1 && normalizeCardLast4(t.card_last4) === key,
  );
}

/** 唯一命中才回傳水箱；0 或多筆回 null（避免誤歸類） */
export function matchTankByCardLast4(
  tanks: Tank[],
  last4: string | null | undefined,
): Tank | null {
  const hits = findTanksByCardLast4(tanks, last4);
  return hits.length === 1 ? hits[0] : null;
}

export function normalizeTankTypeDef(
  def: Partial<TankTypeDefinition> & { id: string },
): TankTypeDefinition {
  const classification: TankClassification =
    def.classification === "liability" ? "liability" : "asset";
  return {
    id: def.id,
    name: def.name || def.id,
    classification,
    can_payoff: def.can_payoff ? 1 : 0,
    can_use_for_investment: def.can_use_for_investment ? 1 : 0,
    updated_at: def.updated_at || Date.now(),
    is_deleted: def.is_deleted ? 1 : 0,
  };
}

/** 合併預設與已存類型（同 id 以已存為準，缺預設則補上） */
export function mergeTankTypesWithDefaults(
  existing: TankTypeDefinition[] | undefined | null,
): TankTypeDefinition[] {
  const map = new Map<string, TankTypeDefinition>();
  for (const d of DEFAULT_TANK_TYPES) {
    map.set(d.id, { ...d });
  }
  for (const raw of existing || []) {
    const normalized = normalizeTankTypeDef(raw);
    const prev = map.get(normalized.id);
    if (!prev || normalized.updated_at >= prev.updated_at) {
      map.set(normalized.id, normalized);
    }
  }
  return Array.from(map.values());
}

export function resolveTankTypeDef(
  typeId: string | undefined | null,
  tankTypes: TankTypeDefinition[],
): TankTypeDefinition {
  const id = normalizeTankTypeId(typeId);
  const found = tankTypes.find((t) => t.id === id && t.is_deleted !== 1);
  if (found) return found;
  const fallback = DEFAULT_TANK_TYPES.find((t) => t.id === id);
  return fallback || DEFAULT_TANK_TYPES[0];
}

/**
 * UI-layer read-only display name for a tank type definition.
 * Unmodified built-in defaults (`cash` / `credit_card`) localize via `common:tankTypes.*`
 * without mutating persisted records. User-renamed or custom tank types stay verbatim.
 */
export function getTankTypeDisplayName(
  def: Pick<TankTypeDefinition, "id" | "name">,
  opts?: { short?: boolean },
): string {
  const trimmed = (def.name ?? "").trim();
  const short = Boolean(opts?.short);

  if (def.id === "cash" && (!trimmed || trimmed === "現金水箱")) {
    return i18n.t(short ? "tankTypes.cashShort" : "tankTypes.cash", {
      ns: "common",
      defaultValue: short ? "現金" : "現金水箱",
    });
  }
  if (def.id === "credit_card" && (!trimmed || trimmed === "信用卡水箱")) {
    return i18n.t(
      short ? "tankTypes.creditCardShort" : "tankTypes.credit_card",
      {
        ns: "common",
        defaultValue: short ? "信用卡" : "信用卡水箱",
      },
    );
  }
  return short ? def.name.replace(/水箱$/u, "") || def.name : def.name;
}

const FUNDING_KIND_FALLBACK: Record<string, string> = {
  bank_account: "帳號",
  credit_card: "信用卡",
  cash: "現金",
  other: "其他",
};

/**
 * UI-layer read-only display label for a funding kind code.
 */
export function getFundingKindDisplayName(
  kind: string | null | undefined,
): string | null {
  if (!kind || !(kind in FUNDING_KIND_FALLBACK)) return null;
  return i18n.t(`fundingKinds.${kind}`, {
    ns: "common",
    defaultValue: FUNDING_KIND_FALLBACK[kind],
  });
}

export function tankTypeLabel(
  typeId: string | undefined | null,
  tankTypes: TankTypeDefinition[],
): string {
  return getTankTypeDisplayName(resolveTankTypeDef(typeId, tankTypes));
}

/** Select／列表用：`(類別)(幣別) 水箱名稱`，例 `(信用卡)(TWD) 國泰 Cube 卡`；有末四碼時附 ` 1234` */
export function formatTankLabel(
  tank: Pick<Tank, "name" | "type" | "currency" | "card_last4"> & {
    kind?: string | null;
    bank_id?: string | null;
  },
  tankTypes: TankTypeDefinition[],
  banks: { id: string; name: string; is_deleted?: number }[] = [],
): string {
  const currency = (tank.currency || "TWD").toUpperCase();
  const last4 = normalizeCardLast4(tank.card_last4);
  const suffix = last4 ? ` ${last4}` : "";
  const kindLabel = getFundingKindDisplayName(tank.kind);
  if (kindLabel) {
    const bank = tank.bank_id
      ? banks.find((b) => b.id === tank.bank_id && b.is_deleted !== 1)
      : undefined;
    const bankPrefix = bank ? `${bank.name} · ` : "";
    return `(${kindLabel})(${currency}) ${bankPrefix}${tank.name}${suffix}`;
  }
  const typeName = getTankTypeDisplayName(
    resolveTankTypeDef(tank.type, tankTypes),
    { short: true },
  );
  return `(${typeName})(${currency}) ${tank.name}${suffix}`;
}

export function isAssetClassification(
  tank: Pick<Tank, "type">,
  tankTypes: TankTypeDefinition[],
): boolean {
  return resolveTankTypeDef(tank.type, tankTypes).classification === "asset";
}

export function isLiabilityClassification(
  tank: Pick<Tank, "type">,
  tankTypes: TankTypeDefinition[],
): boolean {
  return (
    resolveTankTypeDef(tank.type, tankTypes).classification === "liability"
  );
}

export function canPayoffTank(
  tank: Pick<Tank, "type">,
  tankTypes: TankTypeDefinition[],
): boolean {
  return resolveTankTypeDef(tank.type, tankTypes).can_payoff === 1;
}

export function canUseForInvestment(
  tank: Pick<Tank, "type">,
  tankTypes: TankTypeDefinition[],
): boolean {
  return resolveTankTypeDef(tank.type, tankTypes).can_use_for_investment === 1;
}

export function countTanksUsingType(typeId: string, tanks: Tank[]): number {
  return tanks.filter(
    (t) => t.is_deleted !== 1 && normalizeTankTypeId(t.type) === typeId,
  ).length;
}

/** 依類型定義分組活躍水箱（區塊標題用 typeDef.name） */
export function groupActiveTanksByType(
  tanks: Tank[],
  tankTypes: TankTypeDefinition[],
): Array<{ typeDef: TankTypeDefinition; tanks: Tank[] }> {
  const activeTanks = tanks.filter((t) => t.is_deleted !== 1);
  const activeTypes = tankTypes.filter((t) => t.is_deleted !== 1);
  const result: Array<{ typeDef: TankTypeDefinition; tanks: Tank[] }> = [];
  const assigned = new Set<string>();

  for (const typeDef of activeTypes) {
    const group = activeTanks.filter(
      (t) => normalizeTankTypeId(t.type) === typeDef.id,
    );
    if (group.length > 0) {
      result.push({ typeDef, tanks: group });
      for (const t of group) assigned.add(t.id);
    }
  }

  for (const tank of activeTanks) {
    if (assigned.has(tank.id)) continue;
    const typeDef = resolveTankTypeDef(tank.type, tankTypes);
    const existing = result.find((g) => g.typeDef.id === typeDef.id);
    if (existing) existing.tanks.push(tank);
    else result.push({ typeDef, tanks: [tank] });
  }

  return result;
}

/** @deprecated 改用 isAssetClassification */
export function isCashTank(
  tank: Pick<Tank, "type">,
  tankTypes: TankTypeDefinition[] = DEFAULT_TANK_TYPES,
): boolean {
  return isAssetClassification(tank, tankTypes);
}

/** @deprecated 改用 isLiabilityClassification / canPayoffTank */
export function isCreditCardTank(
  tank: Pick<Tank, "type">,
  tankTypes: TankTypeDefinition[] = DEFAULT_TANK_TYPES,
): boolean {
  return isLiabilityClassification(tank, tankTypes);
}

/** 相容舊 API */
export function normalizeTankType(raw: string | undefined | null): TankType {
  return normalizeTankTypeId(raw);
}
