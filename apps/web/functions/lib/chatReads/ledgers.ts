/** Shared-ledger read-only tools for practice chat reads. */
import {
  getLedgerSettlementView,
  listLedgerExpenses,
  listLedgerParties,
  listSharedLedgers,
  type McpSharedLedger,
} from "#fn/mcp/ledgerReads";

function uniqueDisplayNames(
  rows: ReadonlyArray<{
    user_id: string;
    paid: number;
    share: number;
    net: number;
  }>,
  labels: Map<string, string>,
): Array<{ name: string; paid: number; share: number; net: number }> {
  const seen = new Map<string, number>();
  return rows.map(({ paid, share, net, user_id }) => {
    const base = labels.get(user_id) || "未命名";
    const n = (seen.get(base) || 0) + 1;
    seen.set(base, n);
    return {
      name: n === 1 ? base : `${base}（${n}）`,
      paid,
      share,
      net,
    };
  });
}

const LEDGER_READ = [
  "每本獨立，只回答對上的那一本，不要把各本加總。",
  "expense_twd、income_twd、net_twd 是帳本合計，與帳本卡片的支出、收入、淨額相同，淨額＝收入−支出。",
  "settlement 是各人結算：paid_twd 已付、share_twd 應分攤、net_twd 已付−應分攤。正＝多付（別人欠他），負＝他欠。",
  "各人 settlement.net_twd 加總約為 0，這不是帳本淨額，不要加總，也不要改算誰該付給誰。金額都是台幣。",
  "帳本名稱只能照 name 原文，不要改年份。工具裡沒有的帳本不要編。",
  "若 ledgers 只有 name 與 start_date，不要補支出、收入、淨額或結算。",
].join("");

const LEDGER_EXPENSE_READ = [
  "每本獨立，只回答對上的那一本，不要把各本加總。",
  "expenses 是該本明細：date、entry_type、amount_twd、description、payer。多人付款時 payer 只列主要付款人。金額都是台幣。",
  "more 為 true 表示還有更多筆，不要說已經列完。",
  "帳本名稱只能照 name 原文，不要改年份。工具裡沒有的帳本不要編。",
  "若 ledgers 只有 name 與 start_date，不要補明細。",
].join("");

function partyLabels(
  parties: Awaited<ReturnType<typeof listLedgerParties>>,
): Map<string, string> {
  const labels = new Map<string, string>();
  if (!parties.ok) return labels;
  for (const p of parties.data.participants) {
    if (p.display_name.trim()) labels.set(p.id, p.display_name.trim());
  }
  for (const m of parties.data.members) {
    const nick = m.nickname?.trim();
    if (nick) labels.set(m.user_id, nick);
  }
  return labels;
}

/** Fold spaces and case for ledger name matching. */
function foldLedgerName(s: string): string {
  return s.replace(/\s+/g, "").toLowerCase();
}

function sameLedgerName(ledgerName: string, chosen: string): boolean {
  return foldLedgerName(ledgerName) === foldLedgerName(chosen);
}

/**
 * Exact name wins before a trailing 帳本 is removed.
 * Then year+place (a space is optional) and a unique substring.
 */
function pickLedgers(
  all: readonly McpSharedLedger[],
  chosenRaw: string,
): McpSharedLedger[] {
  const dated = chosenRaw
    .trim()
    .replace(/[（(]\d{4}-\d{2}-\d{2}[）)]$/u, "")
    .trim();
  if (!dated) return [];
  const exactFull = all.filter((l) => sameLedgerName(l.name, dated));
  if (exactFull.length > 0) return exactFull;

  const chosen = dated.replace(/帳本$/u, "").trim();
  if (!chosen) return [];
  const exact = all.filter((l) => sameLedgerName(l.name, chosen));
  if (exact.length > 0) return exact;

  const yearPlace = /^((?:19|20)\d{2})\s*(.+)$/u.exec(chosen);
  if (yearPlace) {
    const year = yearPlace[1];
    const place = foldLedgerName(yearPlace[2]);
    if (place) {
      const byYear = all.filter(
        (l) =>
          foldLedgerName(l.name) === place && l.start_date.startsWith(year),
      );
      if (byYear.length > 0) return byYear;
    }
  }

  return all.filter((l) =>
    foldLedgerName(l.name).includes(foldLedgerName(chosen)),
  );
}

function ledgerNamesJson(
  read: string,
  rows: readonly { name: string; start_date: string }[],
): string {
  return JSON.stringify({
    read,
    ledgers: rows.map((l) => ({ name: l.name, start_date: l.start_date })),
  });
}

function ledgerReadError(
  read: string,
  ledger: { name: string; start_date: string },
  message: string,
  count?: number,
): string {
  return JSON.stringify({
    read,
    ledgers: [
      {
        name: ledger.name,
        start_date: ledger.start_date,
        ...(count === undefined ? {} : { count }),
        error: message,
      },
    ],
  });
}

/** Blank, zero, or many: names only. Exactly one: that ledger. */
async function resolveNamedLedger(
  db: D1Database,
  userId: string,
  rawName: unknown,
  read: string,
): Promise<{ send: string } | { ledger: McpSharedLedger }> {
  const listed = await listSharedLedgers(db, userId);
  if (!listed.ok) return { send: listed.message };
  const name = typeof rawName === "string" ? rawName.trim() : "";
  if (!name) return { send: ledgerNamesJson(read, listed.data) };
  const picked = pickLedgers(listed.data, name);
  if (picked.length !== 1) {
    const rows = picked.length === 0 ? listed.data : picked;
    return { send: ledgerNamesJson(read, rows) };
  }
  return { ledger: picked[0] };
}

export async function listSettlements(
  db: D1Database,
  userId: string,
  rawName: unknown,
): Promise<string> {
  const hit = await resolveNamedLedger(db, userId, rawName, LEDGER_READ);
  if ("send" in hit) return hit.send;
  const ledger = hit.ledger;
  const [settlement, parties] = await Promise.all([
    getLedgerSettlementView(db, userId, ledger.id),
    listLedgerParties(db, userId, ledger.id),
  ]);
  if (!settlement.ok) {
    return ledgerReadError(LEDGER_READ, ledger, settlement.message);
  }
  if (!parties.ok) return ledgerReadError(LEDGER_READ, ledger, parties.message);
  const labels = partyLabels(parties);
  const book = settlement.data.book;
  return JSON.stringify({
    read: LEDGER_READ,
    ledgers: [
      {
        name: ledger.name,
        start_date: ledger.start_date,
        end_date: ledger.end_date ?? null,
        status: ledger.status ?? null,
        count: book?.count ?? null,
        expense_twd: book?.expense_twd ?? null,
        income_twd: book?.income_twd ?? null,
        net_twd: book?.net_twd ?? null,
        settlement: uniqueDisplayNames(settlement.data.rows, labels).map(
          (row) => ({
            name: row.name,
            paid_twd: row.paid,
            share_twd: row.share,
            net_twd: row.net,
          }),
        ),
        settlement_count: settlement.data.expense_count,
        unsplit_count: settlement.data.skipped_legacy_count,
      },
    ],
  });
}

export async function listExpenseRows(
  db: D1Database,
  userId: string,
  rawName: unknown,
): Promise<string> {
  const hit = await resolveNamedLedger(
    db,
    userId,
    rawName,
    LEDGER_EXPENSE_READ,
  );
  if ("send" in hit) return hit.send;
  const ledger = hit.ledger;
  const [page, parties] = await Promise.all([
    listLedgerExpenses(db, userId, ledger.id, { limit: 20 }),
    listLedgerParties(db, userId, ledger.id),
  ]);
  if (!page.ok)
    return ledgerReadError(LEDGER_EXPENSE_READ, ledger, page.message, 0);
  if (!parties.ok) {
    return ledgerReadError(LEDGER_EXPENSE_READ, ledger, parties.message, 0);
  }
  const labels = partyLabels(parties);
  const expenses = page.data.expenses.map((e) => ({
    date: e.date,
    entry_type: e.entry_type,
    amount_twd: e.amount_twd,
    description: e.description,
    payer: e.payer_user_id ? labels.get(e.payer_user_id) || "未命名" : "未命名",
  }));
  return JSON.stringify({
    read: LEDGER_EXPENSE_READ,
    ledgers: [
      {
        name: ledger.name,
        start_date: ledger.start_date,
        count: expenses.length,
        expenses,
        ...(page.data.next_cursor ? { more: true } : {}),
      },
    ],
  });
}
