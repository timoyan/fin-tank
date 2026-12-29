import { describe, expect, it } from "vitest";
import { applyFundingBalanceTxChange } from "@/shared/model/finance/fundingBalance";
import type {
  FundingLocation,
  SystemState,
  Transaction,
} from "@/shared/model/finance/types";

function fundingLoc(
  partial: Partial<FundingLocation> & Pick<FundingLocation, "id">,
): FundingLocation {
  return {
    name: partial.name ?? partial.id,
    kind: "cash",
    bank_id: null,
    currency: "TWD",
    balance: 0,
    can_pay: 1,
    updated_at: 1,
    is_deleted: 0,
    ...partial,
  };
}

function cashTx(
  partial: Partial<Transaction> & Pick<Transaction, "id" | "amount">,
): Transaction {
  return {
    date: "2026-01-01",
    category_id: "c",
    source_funding_id: "f1",
    dest_funding_id: null,
    description: null,
    currency: "TWD",
    exchange_rate: 1,
    updated_at: 1,
    is_deleted: 0,
    kind: "cash",
    ...partial,
  };
}

describe("applyFundingBalanceTxChange", () => {
  it("applies create and reverse on delete without full rebuild", () => {
    const state = {
      fundingLocations: [fundingLoc({ id: "f1", balance: 1000 })],
      rates: { rates: {}, updated_at: 1 },
    } as unknown as SystemState;
    const tx = cashTx({ id: "t1", amount: -200 });
    const afterCreate = applyFundingBalanceTxChange(state, null, tx, 10);
    expect(afterCreate[0].balance).toBe(800);

    const deleted = { ...tx, is_deleted: 1 as const };
    const afterDelete = applyFundingBalanceTxChange(
      { ...state, fundingLocations: afterCreate },
      tx,
      deleted,
      11,
    );
    expect(afterDelete[0].balance).toBe(1000);
  });
});
