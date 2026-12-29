import { formatNumber, i18n } from "@/shared/i18n";
import type {
  CategoryItem,
  FundingLocation,
  Transaction,
} from "@/shared/model/finance/types";

export type PaletteGroup = "navigation" | "action";

export type PaletteCommandKind = "route" | "record" | "chat" | "rates" | "sync";

export type PaletteCommand = {
  id: string;
  group: PaletteGroup;
  title: string;
  subtitle?: string;
  keywords: readonly string[];
  kind: PaletteCommandKind;
  to?: string;
};

export type PaletteTxResult = {
  id: string;
  date: string;
  title: string;
  meta: string;
  amountText: string;
  isOutflow: boolean;
  updatedAt: number | string;
};

export type PaletteOption =
  | { key: string; type: "command"; command: PaletteCommand }
  | { key: string; type: "transaction"; tx: PaletteTxResult };

export const PALETTE_GROUP_LABELS: Record<PaletteGroup, string> = {
  navigation: "導覽",
  action: "動作",
};

export const PALETTE_COMMANDS: readonly PaletteCommand[] = [
  // Navigation (10)
  {
    id: "nav-dashboard",
    group: "navigation",
    title: "總覽",
    subtitle: "/dashboard",
    keywords: ["總覽", "首頁", "dashboard", "home", "overview", "導覽"],
    kind: "route",
    to: "/dashboard",
  },
  {
    id: "nav-personal",
    group: "navigation",
    title: "個人",
    subtitle: "/personal",
    keywords: [
      "個人",
      "流水",
      "交易",
      "資產",
      "貸款",
      "持倉",
      "personal",
      "transactions",
      "導覽",
    ],
    kind: "route",
    to: "/personal",
  },
  {
    id: "nav-share-ledgers",
    group: "navigation",
    title: "共享帳本",
    subtitle: "/share",
    keywords: ["共享", "帳本", "分帳", "share", "ledger", "ledgers", "導覽"],
    kind: "route",
    to: "/share",
  },
  {
    id: "nav-share-portfolio",
    group: "navigation",
    title: "共享投資簿",
    subtitle: "/share?shareTab=portfolio",
    keywords: ["共享", "投資", "投資簿", "portfolio", "share", "books", "導覽"],
    kind: "route",
    to: "/share?shareTab=portfolio",
  },
  {
    id: "nav-schedule",
    group: "navigation",
    title: "排程",
    subtitle: "/schedule",
    keywords: ["排程", "週期", "定期", "schedule", "recurring", "導覽"],
    kind: "route",
    to: "/schedule",
  },
  {
    id: "nav-retirement",
    group: "navigation",
    title: "退休",
    subtitle: "/retirement",
    keywords: ["退休", "FIRE", "年金", "勞保", "勞退", "retirement", "導覽"],
    kind: "route",
    to: "/retirement",
  },
  {
    id: "nav-settings",
    group: "navigation",
    title: "設定",
    subtitle: "/settings",
    keywords: ["設定", "偏好", "settings", "preferences", "導覽"],
    kind: "route",
    to: "/settings",
  },
  {
    id: "nav-settings-tanks",
    group: "navigation",
    title: "帳戶設定",
    subtitle: "/settings?settingsTab=tanks",
    keywords: [
      "帳戶",
      "銀行",
      "水箱",
      "信用卡",
      "tanks",
      "accounts",
      "settings",
      "導覽",
    ],
    kind: "route",
    to: "/settings?settingsTab=tanks",
  },
  {
    id: "nav-settings-categories",
    group: "navigation",
    title: "科目設定",
    subtitle: "/settings?settingsTab=categories",
    keywords: ["科目", "分類", "預算", "categories", "settings", "導覽"],
    kind: "route",
    to: "/settings?settingsTab=categories",
  },
  {
    id: "nav-settings-data",
    group: "navigation",
    title: "資料設定",
    subtitle: "/settings?settingsTab=data",
    keywords: [
      "資料",
      "匯出",
      "匯入",
      "CSV",
      "同步",
      "data",
      "settings",
      "導覽",
    ],
    kind: "route",
    to: "/settings?settingsTab=data",
  },
  // Actions (4)
  {
    id: "act-record",
    group: "action",
    title: "記一筆",
    subtitle: "開啟記帳抽屜",
    keywords: [
      "記帳",
      "新增",
      "記一筆",
      "支出",
      "收入",
      "record",
      "add",
      "動作",
    ],
    kind: "record",
    to: "/dashboard?action=record",
  },
  {
    id: "act-chat",
    group: "action",
    title: "開啟聊聊",
    subtitle: "喚出聊聊助理對話面板",
    keywords: [
      "聊聊",
      "AI",
      "助理",
      "對話",
      "聊天",
      "chat",
      "assistant",
      "動作",
    ],
    kind: "chat",
  },
  {
    id: "act-rates",
    group: "action",
    title: "開啟匯率表",
    subtitle: "檢視或管理外幣匯率",
    keywords: ["匯率", "匯率表", "外幣", "rates", "fx", "currency", "動作"],
    kind: "rates",
  },
  {
    id: "act-sync",
    group: "action",
    title: "立即同步",
    subtitle: "重新與雲端同步全部資料",
    keywords: ["同步", "立即同步", "重新整理", "sync", "refresh", "動作"],
    kind: "sync",
  },
];

export function filterCommands(
  commands: readonly PaletteCommand[],
  rawQuery: string,
  translate?: (key: string, opts?: Record<string, unknown>) => string,
): PaletteCommand[] {
  const query = rawQuery.trim().toLowerCase();
  if (!query) return [...commands];
  const tr = (key: string, opts?: Record<string, unknown>) =>
    translate ? translate(key, opts) : i18n.t(key, { ns: "tools", ...opts });
  return commands.filter((cmd) => {
    const groupLabelZh = PALETTE_GROUP_LABELS[cmd.group].toLowerCase();
    const groupLabelEn = i18n
      .t(`commandPalette.groups.${cmd.group}`, { ns: "tools", lng: "en" })
      .toLowerCase();
    const localTitle = tr(`commandPalette.commands.${cmd.id}.title`, {
      defaultValue: cmd.title,
    }).toLowerCase();
    const enTitle = i18n
      .t(`commandPalette.commands.${cmd.id}.title`, {
        ns: "tools",
        lng: "en",
        defaultValue: cmd.title,
      })
      .toLowerCase();
    const localSubtitle = cmd.subtitle
      ? tr(`commandPalette.commands.${cmd.id}.subtitle`, {
          defaultValue: cmd.subtitle,
        }).toLowerCase()
      : "";
    const enSubtitle = cmd.subtitle
      ? i18n
          .t(`commandPalette.commands.${cmd.id}.subtitle`, {
            ns: "tools",
            lng: "en",
            defaultValue: cmd.subtitle,
          })
          .toLowerCase()
      : "";
    if (cmd.title.toLowerCase().includes(query)) return true;
    if (localTitle.includes(query) || enTitle.includes(query)) return true;
    if (cmd.subtitle?.toLowerCase().includes(query)) return true;
    if (localSubtitle.includes(query) || enSubtitle.includes(query)) {
      return true;
    }
    if (groupLabelZh.includes(query) || groupLabelEn.includes(query)) {
      return true;
    }
    return cmd.keywords.some((kw) => kw.toLowerCase().includes(query));
  });
}

function formatTxAmount(amount: number, currency: string): string {
  const absFormatted = formatNumber(Math.abs(amount));
  const sign = amount < 0 ? "-" : "";
  const ccy = currency ? ` ${currency}` : "";
  return `${sign}${absFormatted}${ccy}`;
}

export function searchTransactions(
  transactions: readonly Transaction[],
  categories: readonly CategoryItem[],
  fundingLocations: readonly FundingLocation[],
  rawQuery: string,
  limit = 8,
  unnamedTxLabel?: string,
): PaletteTxResult[] {
  const query = rawQuery.trim().toLowerCase();
  if (!query || limit <= 0) return [];

  const categoryNames = new Map<string, string>();
  for (const cat of categories) {
    categoryNames.set(cat.id, cat.name);
  }

  const tankNames = new Map<string, string>();
  for (const loc of fundingLocations) {
    tankNames.set(loc.id, loc.name);
  }

  const matches: Array<{ tx: Transaction; result: PaletteTxResult }> = [];

  for (const tx of transactions) {
    if (tx.is_deleted === 1) continue;

    const description = (tx.description ?? "").trim();
    const categoryName = categoryNames.get(tx.category_id) ?? "";
    const tankName = tankNames.get(tx.source_funding_id) ?? "";
    const date = tx.date ?? "";
    const amount = Number.isFinite(tx.amount) ? tx.amount : 0;
    const currency = tx.currency || "TWD";
    const amountText = formatTxAmount(amount, currency);
    const amountRaw = String(amount);
    const amountAbs = String(Math.abs(amount));

    const matched =
      description.toLowerCase().includes(query) ||
      categoryName.toLowerCase().includes(query) ||
      tankName.toLowerCase().includes(query) ||
      date.toLowerCase().includes(query) ||
      amountRaw.includes(query) ||
      amountAbs.includes(query) ||
      amountText.toLowerCase().includes(query);

    if (!matched) continue;

    const metaParts = [categoryName, tankName].filter(Boolean);
    matches.push({
      tx,
      result: {
        id: tx.id,
        date,
        title:
          description ||
          categoryName ||
          unnamedTxLabel ||
          i18n.t("commandPalette.unnamedTx", { ns: "tools" }),
        meta: metaParts.join(" · "),
        amountText,
        isOutflow: amount < 0,
        updatedAt: tx.updated_at ?? 0,
      },
    });
  }

  matches.sort((a, b) => {
    const dateCmp = (b.tx.date ?? "").localeCompare(a.tx.date ?? "");
    if (dateCmp !== 0) return dateCmp;
    return Number(b.tx.updated_at ?? 0) - Number(a.tx.updated_at ?? 0);
  });

  return matches.slice(0, limit).map((m) => m.result);
}
