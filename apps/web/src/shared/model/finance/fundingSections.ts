import type { Bank, FundingLocation } from "@/shared/model/finance/types";

export type BankSectionView = {
  bank: Bank;
  locations: FundingLocation[];
  isEmpty: boolean;
};

export type OtherSectionView = {
  locations: FundingLocation[];
};

export type FundingSectionsResult = {
  banks: BankSectionView[];
  other: OtherSectionView | null;
};

function isActive(loc: FundingLocation): boolean {
  return loc.is_deleted !== 1;
}

function isActiveBank(bank: Bank): boolean {
  return bank.is_deleted !== 1;
}

/**
 * 個人第一欄投影：活躍銀行各一節（可空）＋條件式「其他」（僅 cash／other）。
 * 孤兒帳號／卡（無有效活躍銀行）不投影（FR-002c）。
 */
export function groupFundingByBankAndOther(
  banks: Bank[],
  fundingLocations: FundingLocation[],
): FundingSectionsResult {
  const activeBanks = banks.filter(isActiveBank);
  const activeLocs = fundingLocations.filter(isActive);

  // Only attach bank_account/credit_card under matching *active* banks.
  // Orphans (deleted/missing bank_id) are omitted from every section (FR-002c).
  const banksSections: BankSectionView[] = activeBanks.map((bank) => {
    const locations = activeLocs
      .filter(
        (l) =>
          (l.kind === "bank_account" || l.kind === "credit_card") &&
          l.bank_id === bank.id,
      )
      .sort(
        (a, b) =>
          Number(a.kind === "credit_card") - Number(b.kind === "credit_card"),
      );
    return {
      bank,
      locations,
      isEmpty: locations.length === 0,
    };
  });

  const otherLocs = activeLocs.filter(
    (l) => l.kind === "cash" || l.kind === "other",
  );

  return {
    banks: banksSections,
    other: otherLocs.length > 0 ? { locations: otherLocs } : null,
  };
}
