/** @vitest-environment node */

import { describe, expect, it } from "vitest";
import { todayTaipeiYmd } from "#fn/mcp/projections";
import { chatLooksLikeQuery, chatLooksLikeWrite } from "./propose";
import {
  extractChatDate,
  matchByName,
  matchCategory,
  matchTank,
  matchTankFromUtterance,
  parseChatDate,
  parsePnlAmount,
  resolveDate,
} from "./resolve";

describe("chat draft matching and query split", () => {
  it("dedupes instrument name and ticker rows and skips empty names", () => {
    const rows = [
      { id: "aapl", name: "Apple" },
      { id: "aapl", name: "AAPL" },
      { id: "empty", name: "  " },
      { id: "msft", name: "Microsoft" },
    ];
    const ticker = matchByName(rows, "AAPL");
    expect(ticker.status).toBe("unique");
    if (ticker.status === "unique") expect(ticker.row.id).toBe("aapl");
    const same = matchByName(
      [
        { id: "dup", name: "AAPL" },
        { id: "dup", name: "AAPL" },
      ],
      "AAPL",
    );
    expect(same.status).toBe("unique");
    const blank = matchByName(rows, "zzz");
    expect(blank.status).toBe("none");
    expect(matchByName([{ id: "x", name: "" }], "現金").status).toBe("none");
  });

  it("does not treat a month number as a pnl amount", () => {
    expect(parsePnlAmount("12 月賺 3000")).toBe(3000);
    expect(parsePnlAmount("12 月")).toBeNull();
    expect(parsePnlAmount("虧損 5000")).toBe(-5000);
    expect(parsePnlAmount("-1200")).toBe(-1200);
  });

  it("treats mixed query and record sentences as writes", () => {
    expect(chatLooksLikeQuery("記錄午餐 120，餘額多少")).toBe(false);
    expect(chatLooksLikeWrite("記錄午餐 120，餘額如何")).toBe(true);
    expect(chatLooksLikeQuery("記錄午餐 120，餘額如何")).toBe(false);
    expect(chatLooksLikeWrite("幫我記午餐 120，怎麼分類")).toBe(true);
    expect(chatLooksLikeQuery("幫我記午餐 120，怎麼分類")).toBe(false);
    expect(chatLooksLikeQuery("剛買了 10 股")).toBe(false);
    expect(chatLooksLikeQuery("這個月午餐花多少")).toBe(true);
    expect(chatLooksLikeQuery("這個月花了多少")).toBe(true);
    expect(chatLooksLikeQuery("轉帳記錄怎麼看")).toBe(true);
    expect(chatLooksLikeQuery("配息進度如何")).toBe(true);
    expect(chatLooksLikeQuery("這個月一共花了多少")).toBe(true);
    expect(chatLooksLikeQuery("3 月花了多少")).toBe(true);
    expect(chatLooksLikeQuery("十二月轉帳記錄怎麼看")).toBe(true);
    expect(chatLooksLikeWrite("記錄 晚餐 便當 120塊 現金")).toBe(true);
    expect(chatLooksLikeWrite("這個月午餐花多少")).toBe(false);
    expect(chatLooksLikeWrite("你好")).toBe(false);
    expect(chatLooksLikeWrite("幫我記今天午餐 120")).toBe(true);
    expect(chatLooksLikeWrite("怎麼記帳")).toBe(false);
    expect(chatLooksLikeWrite("買進成本怎麼算")).toBe(false);
    expect(chatLooksLikeWrite("賣出後稅怎麼處理")).toBe(false);
    expect(chatLooksLikeQuery("怎麼記帳")).toBe(true);
    expect(chatLooksLikeQuery("買進成本怎麼算")).toBe(true);
    expect(chatLooksLikeQuery("賣出後稅怎麼處理")).toBe(true);
  });

  it("handles multilingual write/query classification for en, ja, and ko", () => {
    // English
    expect(chatLooksLikeWrite("record lunch 150")).toBe(true);
    expect(chatLooksLikeWrite("I spent 12 dollars on coffee")).toBe(true);
    expect(chatLooksLikeWrite("show my spending record")).toBe(false);
    expect(chatLooksLikeQuery("show my spending record")).toBe(true);
    expect(chatLooksLikeWrite("find my coffee record 150")).toBe(false);
    expect(chatLooksLikeWrite("how to record an expense")).toBe(false);
    expect(chatLooksLikeQuery("how to record an expense")).toBe(true);
    expect(chatLooksLikeQuery("what's my balance")).toBe(true);
    expect(chatLooksLikeQuery("how much did I spend")).toBe(true);
    expect(chatLooksLikeWrite("how much did I spend")).toBe(false);
    // Japanese
    expect(chatLooksLikeWrite("ランチ 800円 記録して")).toBe(true);
    expect(chatLooksLikeWrite("どうやって記帳するの")).toBe(false);
    expect(chatLooksLikeQuery("残高はいくら")).toBe(true);
    // Korean
    expect(chatLooksLikeWrite("점심 9000원 기록해")).toBe(true);
    expect(chatLooksLikeWrite("어떻게 기록해")).toBe(false);
    expect(chatLooksLikeQuery("잔액 얼마 남았어")).toBe(true);
  });
});

describe("chat draft dates and tank names", () => {
  const nowMs = Date.parse("2026-12-26T12:00:00+08:00");
  const today = todayTaipeiYmd(nowMs);

  it("parses spoken, slash, and dotted dates", () => {
    expect(parseChatDate("2026-12-25", nowMs)).toBe("2026-12-25");
    expect(parseChatDate("2026/12/25", nowMs)).toBe("2026-12-25");
    expect(parseChatDate("2026.12.25", nowMs)).toBe("2026-12-25");
    expect(parseChatDate("12/25", nowMs)).toBe("2026-12-25");
    expect(parseChatDate("12月25日", nowMs)).toBe("2026-12-25");
    expect(parseChatDate("12月25號", nowMs)).toBe("2026-12-25");
    expect(parseChatDate("2026年12月25日", nowMs)).toBe("2026-12-25");
    expect(parseChatDate("今天", nowMs)).toBe(today);
    expect(parseChatDate("昨日", nowMs)).toBe("2026-12-25");
    expect(parseChatDate("前天", nowMs)).toBe("2026-12-24");
    expect(parseChatDate("下週", nowMs)).toBeNull();
    expect(extractChatDate("幫我記昨天午餐 120", nowMs)).toBe("2026-12-25");
    expect(resolveDate("亂寫", nowMs, "幫我記 12/25 午餐")).toBe("2026-12-25");
    expect(resolveDate(undefined, nowMs)).toBe(today);
    expect(extractChatDate("買 1/2 張", nowMs)).toBeNull();
    expect(extractChatDate("買 1/2 顆", nowMs)).toBeNull();
    expect(extractChatDate("3/4 杯", nowMs)).toBeNull();
    expect(extractChatDate("幫我記 12/25 午餐", nowMs)).toBe("2026-12-25");
    const januaryMs = Date.parse("2027-01-10T12:00:00+08:00");
    expect(parseChatDate("12/25", januaryMs)).toBe("2026-12-25");
    expect(parseChatDate("12月25日", januaryMs)).toBe("2026-12-25");
    expect(parseChatDate("2/29", januaryMs)).toBeNull();
    expect(resolveDate("2/29", januaryMs)).toBe("2027-01-10");
  });

  it("matches same-name checking accounts by bank and unique card nicknames", () => {
    const tanks = [
      {
        id: "first",
        name: "活存",
        bank_name: "第一銀行",
        kind: "bank_account",
        currency: "TWD",
      },
      {
        id: "fubon",
        name: "活存",
        bank_name: "富邦銀行",
        kind: "bank_account",
        currency: "TWD",
      },
      {
        id: "cathay",
        name: "活存",
        bank_name: "國泰世華銀行",
        kind: "bank_account",
        currency: "TWD",
      },
      {
        id: "ctbc",
        name: "活存",
        bank_name: "中國信託",
        kind: "bank_account",
        currency: "TWD",
      },
      {
        id: "cube",
        name: "國泰世華CUBE卡",
        bank_name: "國泰世華銀行",
        kind: "credit_card",
        currency: "TWD",
      },
      {
        id: "eva",
        name: "國泰長榮極致無限卡",
        bank_name: "國泰世華銀行",
        kind: "credit_card",
        currency: "TWD",
      },
      {
        id: "cash-twd",
        name: "現金 TWD",
        bank_name: null,
        kind: "cash",
        currency: "TWD",
      },
    ];
    const cathay = matchTank(tanks, "國泰活存");
    expect(cathay.status).toBe("unique");
    if (cathay.status === "unique") expect(cathay.row.id).toBe("cathay");
    const spaced = matchTank(tanks, "國泰世華 活存");
    expect(spaced.status).toBe("unique");
    if (spaced.status === "unique") expect(spaced.row.id).toBe("cathay");
    const full = matchTank(tanks, "國泰世華銀行 活存");
    expect(full.status).toBe("unique");
    if (full.status === "unique") expect(full.row.id).toBe("cathay");
    expect(matchTank(tanks, "活存").status).toBe("many");
    const cube = matchTank(tanks, "CUBE");
    expect(cube.status).toBe("unique");
    if (cube.status === "unique") expect(cube.row.id).toBe("cube");
    const eva = matchTank(tanks, "長榮");
    expect(eva.status).toBe("unique");
    if (eva.status === "unique") expect(eva.row.id).toBe("eva");
    const cash = matchTank(tanks, "現金");
    expect(cash.status).toBe("unique");
    if (cash.status === "unique") expect(cash.row.id).toBe("cash-twd");
    const fromText = matchTankFromUtterance(
      tanks,
      "幫我記今天午餐 120 國泰活存",
    );
    expect(fromText.status).toBe("unique");
    if (fromText.status === "unique") expect(fromText.row.id).toBe("cathay");
  });

  it("matches concatenated group+category names uniquely when category names collide", () => {
    const categories = [
      { id: "cat-food-other", name: "其他", group_name: "餐飲" },
      { id: "cat-trans-other", name: "其他", group_name: "交通" },
    ];
    expect(matchCategory(categories, "其他").status).toBe("many");

    const concat = matchCategory(categories, "餐飲其他");
    expect(concat.status).toBe("unique");
    if (concat.status === "unique") {
      expect(concat.row).toEqual({
        id: "cat-food-other",
        name: "餐飲 · 其他",
      });
    }

    const dotted = matchCategory(categories, "交通 · 其他");
    expect(dotted.status).toBe("unique");
    if (dotted.status === "unique") {
      expect(dotted.row).toEqual({
        id: "cat-trans-other",
        name: "交通 · 其他",
      });
    }
  });
});
