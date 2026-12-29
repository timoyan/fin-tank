import { describe, expect, it } from "vitest";
import { resolveRetirementAssetPool } from "./assetPool";

describe("resolveRetirementAssetPool", () => {
  it("sums selected tanks, personal instruments, signed-in shared book equity (to TWD), and external assets without affecting unselected items", () => {
    const pool = resolveRetirementAssetPool({
      banks: [],
      fundingLocations: [
        {
          id: "f_twd",
          name: "台幣活存",
          kind: "cash",
          bank_id: null,
          currency: "TWD",
          balance: 300000,
          card_last4: null,
          can_pay: 1,
          updated_at: 1,
          is_deleted: 0,
        },
        {
          id: "f_cc",
          name: "信用卡未繳",
          kind: "credit_card",
          bank_id: null,
          currency: "TWD",
          balance: -20000,
          card_last4: "1234",
          can_pay: 0,
          updated_at: 1,
          is_deleted: 0,
        },
      ],
      instruments: [
        {
          id: "inst_usd",
          symbol: "VT",
          name: "VT",
          currency: "USD",
          asset_class: "etf",
          last_price: 100,
          last_price_at: 1,
          updated_at: 1,
          is_deleted: 0,
        },
      ],
      positions: [
        {
          id: "pos_1",
          instrument_id: "inst_usd",
          quantity: 10,
          cost_basis: 900,
          updated_at: 1,
          is_deleted: 0,
        },
      ],
      portfolioBooks: [
        {
          id: "book_1",
          name: "夫妻共享投資",
          currency: "USD",
          status: "open",
          sharing_paused: 0,
          sharing_paused_at: null,
          updated_at: 1,
          is_deleted: 0,
        },
      ],
      portfolioMembers: [
        { book_id: "book_1", user_id: "user_me", role: "owner", updated_at: 1 },
        {
          book_id: "book_1",
          user_id: "user_other",
          role: "editor",
          updated_at: 1,
        },
      ],
      portfolioParticipants: [],
      portfolioCapitalEvents: [
        {
          id: "e1",
          book_id: "book_1",
          kind: "contribute",
          member_user_id: "user_me",
          participant_id: null,
          amount: 1000,
          currency: "USD",
          note: null,
          created_by: "user_me",
          date: "2026-01-01",
          updated_at: 1,
          is_deleted: 0,
        },
        {
          id: "e2",
          book_id: "book_1",
          kind: "contribute",
          member_user_id: "user_other",
          participant_id: null,
          amount: 5000,
          currency: "USD",
          note: null,
          created_by: "user_other",
          date: "2026-01-01",
          updated_at: 1,
          is_deleted: 0,
        },
      ],
      rates: { TWD: 1, USD: 0.03125 }, // 1 USD = 32 TWD
      userId: "user_me",
      linkedFundingIds: ["f_twd", "f_cc"],
      linkedInstrumentIds: ["inst_usd"],
      linkedBookIds: ["book_1"],
      externalAssets: [
        {
          id: "ext_1",
          name: "美元儲蓄險",
          category: "insurance",
          current_value_twd: 600000,
          expected_return_pct: 2.5,
          note: null,
          updated_at: 1,
          is_deleted: 0,
        },
      ],
    });

    expect(pool.tanks.map((t) => t.id)).toEqual(["f_twd"]);
    expect(pool.selectedTanksTwd).toBe(300000);
    // 10 * 100 USD = 1000 USD -> 32000 TWD
    expect(pool.selectedInstrumentsTwd).toBe(32000);
    // Only user_me equity (1000 USD -> 32000 TWD), excludes user_other (5000 USD)
    expect(pool.selectedBooksTwd).toBe(32000);
    expect(pool.externalAssetsTwd).toBe(600000);
    expect(pool.liquidPoolTwd).toBe(964000);
    expect(pool.missingRateCurrencies).toEqual([]);
  });

  it("flags missing FX rate currencies on selected items without crashing", () => {
    const pool = resolveRetirementAssetPool({
      banks: [],
      fundingLocations: [
        {
          id: "f_jpy",
          name: "日幣旅遊帳戶",
          kind: "cash",
          bank_id: null,
          currency: "JPY",
          balance: 100000,
          card_last4: null,
          can_pay: 1,
          updated_at: 1,
          is_deleted: 0,
        },
      ],
      instruments: [],
      positions: [],
      portfolioBooks: [],
      portfolioMembers: [],
      portfolioParticipants: [],
      portfolioCapitalEvents: [],
      rates: { TWD: 1 },
      userId: "user_me",
      linkedFundingIds: ["f_jpy"],
      linkedInstrumentIds: [],
      linkedBookIds: [],
      externalAssets: [],
    });

    expect(pool.missingRateCurrencies).toEqual(["JPY"]);
  });

  it("ignores foreign-currency credit_card in linkedFundingIds when checking missing FX rates", () => {
    const pool = resolveRetirementAssetPool({
      banks: [],
      fundingLocations: [
        {
          id: "f_eur_cc",
          name: "歐元信用卡",
          kind: "credit_card",
          bank_id: null,
          currency: "EUR",
          balance: -500,
          card_last4: "5678",
          can_pay: 0,
          updated_at: 1,
          is_deleted: 0,
        },
      ],
      instruments: [],
      positions: [],
      portfolioBooks: [],
      portfolioMembers: [],
      portfolioParticipants: [],
      portfolioCapitalEvents: [],
      rates: { TWD: 1 },
      userId: "user_me",
      linkedFundingIds: ["f_eur_cc"],
      linkedInstrumentIds: [],
      linkedBookIds: [],
      externalAssets: [],
    });

    expect(pool.tanks).toEqual([]);
    expect(pool.selectedTanksTwd).toBe(0);
    expect(pool.missingRateCurrencies).toEqual([]);
  });
});
