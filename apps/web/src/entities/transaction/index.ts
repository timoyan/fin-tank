/** Transaction entity — types & month projection helpers. */

export {
  getMonthProjection,
  getYearProjections,
  toTWD,
} from "@/shared/model/finance/projections";
export type {
  CurrencyCode,
  Transaction,
  TransactionKind,
} from "@/shared/model/finance/types";

/** 月報／流水抽屜目前選中的科目＋月份單元格 */
export type ActiveCell = {
  categoryId: string;
  categoryName: string;
  month: string;
};
