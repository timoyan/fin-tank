import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BankBillPayDialog } from "@/features/pay-bank-bill/ui/BankBillPayDialog";
import { setPersonalReadsReady } from "@/shared/lib/personalReadsGate";
import { DEFAULT_STATE } from "@/shared/model/finance/persistMerge";
import { useFinanceStore } from "@/shared/model/finance/store";
import { withQueryClient } from "@/test/withQueryClient";

const get = vi.fn();

vi.mock("@/shared/api/apiClient", () => ({
  api: {
    get: (...args: unknown[]) => get(...args),
  },
}));

function jsonChain<T>(data: T) {
  return { json: vi.fn().mockResolvedValue(data) };
}

describe("BankBillPayDialog empty-store merge", () => {
  beforeEach(() => {
    get.mockReset();
    setPersonalReadsReady(true);
    useFinanceStore.getState().importState({
      ...DEFAULT_STATE,
      banks: [],
      fundingLocations: [],
      bankBillPayments: [],
      transactions: [],
    });
    get.mockImplementation((path: unknown) => {
      const p = String(path);
      if (p === "banks") {
        return jsonChain({
          banks: [
            {
              id: "bank1",
              name: "中國信託",
              typical_statement_day: 15,
              updated_at: 10,
              is_deleted: 0,
            },
          ],
        });
      }
      if (p === "funding") {
        return jsonChain({
          fundingLocations: [
            {
              id: "cash-api",
              name: "API現金",
              kind: "cash",
              bank_id: null,
              currency: "TWD",
              balance: 5000,
              card_last4: null,
              can_pay: 1,
              updated_at: 10,
              is_deleted: 0,
            },
            {
              id: "bank-api",
              name: "中信活存",
              kind: "bank_account",
              bank_id: "bank1",
              currency: "TWD",
              balance: 10000,
              card_last4: null,
              can_pay: 1,
              updated_at: 10,
              is_deleted: 0,
            },
            {
              id: "card-api",
              name: "中信信用卡",
              kind: "credit_card",
              bank_id: "bank1",
              currency: "TWD",
              balance: -2000,
              card_last4: "1234",
              can_pay: 1,
              updated_at: 10,
              is_deleted: 0,
            },
          ],
        });
      }
      if (p === "bank-bill-payments") {
        return jsonChain({ bankBillPayments: [] });
      }
      return jsonChain({});
    });
  });

  afterEach(() => {
    cleanup();
    setPersonalReadsReady(false);
  });

  it("lists API funding as debit options when the store is empty", async () => {
    const user = userEvent.setup();
    render(
      withQueryClient(
        <BankBillPayDialog
          bankId="bank1"
          bankName="中國信託"
          onSubmit={vi.fn()}
          onCancel={vi.fn()}
        />,
      ),
    );

    expect(screen.getByText("繳納 中國信託 帳單")).toBeInTheDocument();

    await waitFor(() => {
      expect(get.mock.calls.some((c) => String(c[0]) === "funding")).toBe(true);
    });

    await user.click(screen.getByText("請選擇扣款帳號"));
    expect(
      await screen.findByRole("option", { name: /API現金/ }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("option", { name: /中信活存/ }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("option", { name: /中信信用卡/ }),
    ).not.toBeInTheDocument();
  });
});
