/** Bank entity — types & helpers (store stays in shared/model/finance). */

export {
  buildFundingSelectGroups,
  canDeleteBank,
  clampStatementDay,
  formatFundingLabel,
  fundingLocationFromTank,
  fundingMatchingCurrency,
  listInvestmentFunding,
  listPayableFunding,
  listTransferEligible,
  normalizeBank,
  normalizeFundingLocation,
  shouldShowBalanceSummary,
} from "@/shared/model/finance/fundingKinds";
export type {
  Bank,
  FundingKind,
  FundingLocation,
} from "@/shared/model/finance/types";
