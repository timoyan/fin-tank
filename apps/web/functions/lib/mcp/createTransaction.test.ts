/** @vitest-environment node */
import { describe, expect, it } from "vitest";
import { domainsFromOutboundChanges } from "#fn/syncInvalidate";
import {
  type CreatedTransaction,
  isPayoffEligiblePair,
  isTransferEligiblePair,
  MCP_CREATE_PERSONAL_DIRTY_DOMAINS,
  personalTxCreateMcpPayload,
  personalTxEditPath,
  type TransferFundingRow,
  validateCreateInput,
} from "./createTransaction";

function funding(
  partial: Partial<TransferFundingRow> & Pick<TransferFundingRow, "id">,
): TransferFundingRow {
  return {
    kind: "bank_account",
    currency: "TWD",
    can_pay: 1,
    is_deleted: 0,
    ...partial,
  };
}

describe("validateCreateInput", () => {
  const today = "2026-08-23";
  const base = {
    date: "2026-08-20",
    amount: 100,
    source_funding_id: "cash",
    category_id: "food",
  };

  it("rejects future date", () => {
    const r = validateCreateInput(
      { ...base, date: "2099-01-01" },
      { todayYmd: today },
    );
    expect(r.ok).toBe(false);
  });

  it("rejects non-positive amount", () => {
    expect(
      validateCreateInput({ ...base, amount: 0 }, { todayYmd: today }).ok,
    ).toBe(false);
    expect(
      validateCreateInput({ ...base, amount: -5 }, { todayYmd: today }).ok,
    ).toBe(false);
  });

  it("rejects missing date / source / category for expense", () => {
    expect(
      validateCreateInput(
        { amount: 1, source_funding_id: "cash", category_id: "c" },
        { todayYmd: today },
      ).ok,
    ).toBe(false);
    expect(
      validateCreateInput(
        { date: today, amount: 1, category_id: "c" },
        { todayYmd: today },
      ).ok,
    ).toBe(false);
    expect(
      validateCreateInput(
        { date: today, amount: 1, source_funding_id: "cash" },
        { todayYmd: today },
      ).ok,
    ).toBe(false);
  });

  it("rejects position_id / quantity", () => {
    expect(
      validateCreateInput({ ...base, position_id: "p1" }, { todayYmd: today })
        .ok,
    ).toBe(false);
    expect(
      validateCreateInput({ ...base, quantity: 2 }, { todayYmd: today }).ok,
    ).toBe(false);
  });

  it("rejects transfer with same source/dest", () => {
    const r = validateCreateInput(
      {
        ...base,
        dest_funding_id: "cash",
        category_id: "system-transfer",
      },
      { todayYmd: today },
    );
    expect(r.ok).toBe(false);
  });

  it("accepts transfer with default system-transfer category", () => {
    const r = validateCreateInput(
      {
        date: today,
        amount: 50,
        source_funding_id: "a",
        dest_funding_id: "b",
      },
      { todayYmd: today },
    );
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.data.category_id).toBe("system-transfer");
      expect(r.data.is_transfer).toBe(true);
    }
  });

  it("requires exchange_rate for non-TWD", () => {
    expect(
      validateCreateInput({ ...base, currency: "USD" }, { todayYmd: today }).ok,
    ).toBe(false);
    const ok = validateCreateInput(
      { ...base, currency: "USD", exchange_rate: 0.03 },
      { todayYmd: today },
    );
    expect(ok.ok).toBe(true);
  });
});

describe("isTransferEligiblePair (product listTransferEligible)", () => {
  it("allows same-currency payable non-card pair", () => {
    expect(
      isTransferEligiblePair(
        funding({ id: "a", kind: "cash" }),
        funding({ id: "b", kind: "bank_account" }),
      ).ok,
    ).toBe(true);
  });

  it("rejects credit_card source or dest", () => {
    expect(
      isTransferEligiblePair(
        funding({ id: "a", kind: "credit_card" }),
        funding({ id: "b" }),
      ).ok,
    ).toBe(false);
    expect(
      isTransferEligiblePair(
        funding({ id: "a" }),
        funding({ id: "b", kind: "credit_card" }),
      ).ok,
    ).toBe(false);
  });

  it("rejects different currencies", () => {
    expect(
      isTransferEligiblePair(
        funding({ id: "a", currency: "TWD" }),
        funding({ id: "b", currency: "USD" }),
      ).ok,
    ).toBe(false);
  });

  it("rejects other with can_pay=0", () => {
    expect(
      isTransferEligiblePair(
        funding({ id: "a", kind: "other", can_pay: 0 }),
        funding({ id: "b" }),
      ).ok,
    ).toBe(false);
  });
});

describe("isPayoffEligiblePair", () => {
  it("allows payable non-card source to same-currency card", () => {
    expect(
      isPayoffEligiblePair(
        funding({ id: "a", kind: "cash" }),
        funding({ id: "b", kind: "credit_card" }),
      ).ok,
    ).toBe(true);
  });

  it("rejects card source and non-card dest", () => {
    expect(
      isPayoffEligiblePair(
        funding({ id: "a", kind: "credit_card" }),
        funding({ id: "b", kind: "credit_card" }),
      ).ok,
    ).toBe(false);
    expect(
      isPayoffEligiblePair(
        funding({ id: "a", kind: "cash" }),
        funding({ id: "b", kind: "bank_account" }),
      ).ok,
    ).toBe(false);
  });
});

describe("personalTxEditPath", () => {
  it("builds /personal?tx= path", () => {
    expect(personalTxEditPath("tx-1")).toBe("/personal?tx=tx-1");
    expect(personalTxEditPath("a b")).toBe("/personal?tx=a%20b");
    expect(personalTxEditPath("a&b#1/2")).toBe("/personal?tx=a%26b%231%2F2");
    expect(personalTxEditPath("   ")).toBe("/personal?tx=");
  });
});

describe("personalTxCreateMcpPayload", () => {
  const row: CreatedTransaction = {
    id: "tx-replay",
    date: "2026-11-01",
    amount: -10,
    currency: "TWD",
    exchange_rate: 1,
    category_id: "food",
    source_funding_id: "cash",
    dest_funding_id: null,
    description: null,
    kind: "cash",
    updated_at: 1,
  };

  it("attaches edit_path for idempotency replay bodies", () => {
    const payload = personalTxCreateMcpPayload(row);
    expect(payload.edit_path).toBe(personalTxEditPath(row.id));
    expect(payload.id).toBe("tx-replay");
  });
});

describe("MCP_CREATE_PERSONAL_DIRTY_DOMAINS", () => {
  it("matches client outbound transactions domain map", () => {
    expect([...MCP_CREATE_PERSONAL_DIRTY_DOMAINS].sort()).toEqual(
      domainsFromOutboundChanges({ transactions: [{}] }).sort(),
    );
  });
});
