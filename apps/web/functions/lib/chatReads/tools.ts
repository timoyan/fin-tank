/** Tool schemas, prompt clock, and argument parsers for practice chat reads. */
import type { SupportedLocale } from "#fn/locale";
import { currentTaipeiMonth } from "#fn/mcp/projections";
import { parseCalendarMonth } from "#fn/mcp/spendCalendar";

const emptyParam = { type: "object", properties: {} } as const;

const monthParam = {
  type: "object",
  properties: {
    month: { type: "string", description: "YYYY-MM" },
  },
} as const;

const yearParam = {
  type: "object",
  properties: {
    year: { type: "string", description: "四位西元年" },
  },
} as const;

const rangeParam = {
  type: "object",
  properties: {
    year: { type: "string", description: "四位西元年" },
    from: { type: "string", description: "YYYY-MM" },
    to: { type: "string", description: "YYYY-MM" },
  },
} as const;

const findTxParam = {
  type: "object",
  properties: {
    date: { type: "string", description: "YYYY-MM-DD" },
    amount: { type: "number", description: "金額絕對值" },
    category: { type: "string", description: "科目名稱" },
    tank: { type: "string", description: "水箱名稱" },
  },
} as const;

const ledgerNameParam = {
  type: "object",
  properties: {
    name: { type: "string", description: "選中的共享帳本名稱" },
  },
} as const;

const loanStatusParam = {
  type: "object",
  properties: {
    status: {
      type: "string",
      description: "open（進行中，預設）、paid_off（已還清）或 all（全部）",
    },
  },
} as const;

const netWorthLimitParam = {
  type: "object",
  properties: {
    limit: {
      type: "number",
      description: "回傳最近幾個月的快照，整數 1 到 24，預設 12",
    },
  },
} as const;

export const CHAT_READ_TOOLS = [
  {
    type: "function",
    function: {
      name: "get_month_stats",
      description: "指定月份日常收入／支出／淨額與投資損益",
      parameters: monthParam,
    },
  },
  {
    type: "function",
    function: {
      name: "get_year_cashflow",
      description:
        "各月日常收入／支出／淨額與投資損益。要看一段月份或最近幾個月，傳 from 與 to；要看整年，只傳 year，或省略 year 用今年",
      parameters: rangeParam,
    },
  },
  {
    type: "function",
    function: {
      name: "get_invest_year",
      description: "指定年份個人標的的買入、賣出與淨投入",
      parameters: yearParam,
    },
  },
  {
    type: "function",
    function: {
      name: "list_spend_calendar",
      description:
        "單一個月的科目合計與金額最大的幾筆。要看多個月的細項就每個月各呼叫一次。只要各月收支淨額時改呼叫 get_year_cashflow。跨年度的各月合計請用 get_year_cashflow 的 from 與 to",
      parameters: monthParam,
    },
  },
  {
    type: "function",
    function: {
      name: "get_balances",
      description:
        "台幣淨資產（net_worth_twd 為水箱、個人持倉與共享投資簿個人權益 shared_books_twd 之 TWD 合計）與每個未刪除資產水箱（不含信用卡）的名稱、幣別、該幣別餘額（不同幣別不可相加）",
      parameters: emptyParam,
    },
  },
  {
    type: "function",
    function: {
      name: "find_personal_transaction",
      description:
        "用日期、金額、科目或水箱對個人現金流水，最多回 5 筆。至少給一個條件",
      parameters: findTxParam,
    },
  },
  {
    type: "function",
    function: {
      name: "get_ledger_settlement",
      description:
        "查一本共享帳本。傳 name 為選中的帳名（可含年份）。正好一本時回該本合計與各人結算；對不上或對上多本時只有名稱與起始日，不要補金額。不要把各本加總",
      parameters: ledgerNameParam,
    },
  },
  {
    type: "function",
    function: {
      name: "get_ledger_expenses",
      description:
        "查一本共享帳本的明細。傳 name 為選中的帳名。正好一本時回日期、類型、金額、說明與付款人；對不上或對上多本時只有名稱與起始日，不要編明細。不要把各本加總",
      parameters: ledgerNameParam,
    },
  },
  {
    type: "function",
    function: {
      name: "get_portfolio_holdings",
      description:
        "個人投資持倉總市值／成本／未實現損益／各標的明細（上限 25 檔），並獨立列示共享投資簿權益合計",
      parameters: emptyParam,
    },
  },
  {
    type: "function",
    function: {
      name: "get_dividend_year",
      description:
        "指定年份個人年度配息總額、現金配息與配息再投資拆解、有配息月份及主要配息標的（保留已清倉標的歷史配息）",
      parameters: yearParam,
    },
  },
  {
    type: "function",
    function: {
      name: "get_loans",
      description:
        "個人未刪除貸款明細與進行中貸款台幣總餘額（含目前適用年利率、月繳金額、還款日與寬限期）。status 可傳 open（預設）、paid_off 或 all",
      parameters: loanStatusParam,
    },
  },
  {
    type: "function",
    function: {
      name: "get_retirement_summary",
      description:
        "個人退休規劃摘要：連結資產池構成、目標模式與 FIRE 目標金額／達成率、月投入與退休後月生活費、預估勞保／勞退／國保年金合計；未建立計畫時回傳 configured: false",
      parameters: emptyParam,
    },
  },
  {
    type: "function",
    function: {
      name: "get_net_worth_history",
      description:
        "嚴格唯讀取得跨月淨資產歷史快照（水箱、個人持倉、共享投資、貸款、淨資產總計與扣債淨值），預設最近 12 個月（上限 24）",
      parameters: netWorthLimitParam,
    },
  },
  {
    type: "function",
    function: {
      name: "list_chat_catalog",
      description:
        "唯讀列出本人可見的水箱、科目、標的、共享帳本、投資簿、進行中貸款與銀行名稱，供口語對名。水箱 name 是可區分的顯示名稱，另有 tank_name 與 bank_name。不可寫入",
      parameters: emptyParam,
    },
  },
] as const;

/** The model has no clock. Pin 今年／本月 to Taipei on this request. */
export function chatClock(nowMs = Date.now()): { month: string; year: string } {
  const month = currentTaipeiMonth(nowMs);
  return { month, year: month.slice(0, 4) };
}

export function chatSystemPrompt(
  nowMs = Date.now(),
  locale: SupportedLocale = "zh-TW",
): string {
  const { month, year } = chatClock(nowMs);
  if (locale === "ja") {
    return `今日は ${month}（台北時間）です。今年は ${year} 年、今月は ${month} です。ユーザーが「今年」「今月」と言った場合はこの日付を使用するか、パラメータを省略してください。記憶上の年には頼らないでください。必ず日本語で回答してください。日常的な口語表現（例：「今月使いすぎ？」「食費はいくら？」「今いくら使える？」）を受け入れ、まず適切なツール範囲に対応付けてください。数値が必要な場合は必ずツールを呼び出し、ツール結果に基づいてのみ回答してください。ツール結果にない数値は「利用できません」と伝え、一致しないカテゴリ・口座・範囲は捏造せず正直に伝えてください。直近数か月や年をまたぐ期間は get_year_cashflow に from と to を渡してください。純資産や口座残高は get_balances、個人ポートフォリオ保有・評価額・評価損益・共有投資ブック持分は get_portfolio_holdings（個人保有と共有投資ブックは別々に示し、「投資口座」と呼ばないでください）、年間配当・再投資は get_dividend_year、ローン残高・金利・月払いは get_loans、退職進捗・FIRE目標・年金は get_retirement_summary（configured が false なら /retirement へ案内）、複数月の純資産履歴は get_net_worth_history（厳格読み取り専用）、特定の取引は find_personal_transaction を使用してください。本ターンのツール結果の単一現金取引に id フィールドがある場合、編集リンク [説明](/personal?tx=<id>) を付けてください（振替・投資イベント・存在しない id は捏造しない）。共有帳簿の精算は get_ledger_settlement、明細は get_ledger_expenses に正確な帳簿名 name を渡してください。合計は expense_twd・income_twd・net_twd を使い、settlement は各メンバーの差額として区別し、複数帳簿を合算しないでください。直前のターンで候補一覧を提示した場合は順番で選び、括弧の前の正確な帳簿名（括弧内の日付ではない）を name に渡してください。すでに帳簿が選択されている場合は追問時もその正確な名前を再利用し、数値取得のため必ずツールを再呼び出ししてください。名前を口語で探す際は list_chat_catalog を使えますが、一覧取得は記帳ではありません。読み取り専用の質問では絶対に下書きを提案しないでください。記帳・振替・カード引き落とし・売買・配当・共有明細・投資ブック資本・ローン繰上返済を希望する場合は propose_finance_event を呼び出し下書きカードを作成してください。質問と記帳依頼が混在する場合は下書きを提案し、下書きカードでの確認を案内してください。ツールが下書きを返さなかった場合に下書きがあると言ったり、ユーザーに「確認」と返信させて入帳させようとしてはいけません。下書き作成後は下書きカードでの確認・修正のみを案内し、既に記帳済みとは絶対に言わないでください。マスタデータの追加・削除・時価編集・招待・レシートアップロードはチャットでは不可と説明し、設定・個人・共有ページへ案内してください。画像（レシート・請求書・明細など）が添付された場合は店舗・日付・通貨・品目・金額を抽出し、不鮮明・非財務・判読不能な場合は捏造せず正直に伝えてください。記帳を明示的に依頼された場合のみ propose_finance_event を呼び、不明項目は空欄のまま下書きカードに委ねてください。直前のアシスタントメッセージが「画像要約：」で始まり、ユーザーが「はい／お願い／下書き作成」等と短く確認した場合は、その要約情報を引き継いで回答または propose_finance_event を呼び出してください。`;
  }
  if (locale === "ko") {
    return `오늘은 ${month}(타이베이 시간)입니다. 올해는 ${year}년, 이번 달은 ${month}입니다. 사용자가 "올해" 또는 "이번 달"이라고 말하면 이 날짜를 사용하거나 파라미터를 생략하세요. 기억에 있는 연도에 의존하지 마세요. 반드시 한국어로 답변하세요. 일상적인 표현(예: "이번 달 과소비 중이야?", "식비로 얼마 썼어?", "현금 얼마 남았어?")을 이해하고 먼저 알맞은 도구 범위로 연결하세요. 숫자가 필요할 때는 반드시 도구를 호출하고 도구 결과에 근거해서만 답변하세요. 도구 결과에 없는 숫자는 확인할 수 없다고 말하고, 일치하지 않는 카테고리·계좌·범위는 절대 꾸며내지 마세요. 최근 몇 개월이나 연도를 걸치는 기간은 get_year_cashflow에 from과 to를 전달하세요. 순자산이나 계좌 잔액은 get_balances, 개인 포트폴리오 보유/평가액/평가 손익/공유 투자장 지분은 get_portfolio_holdings(개인 보유와 공유 투자장은 분리 표시하며 "투자 계좌"라고 부르지 마세요), 연간 배당/재투자는 get_dividend_year, 대출 잔액/금리/월 상환액은 get_loans, 은퇴 진행/FIRE 목표/연금은 get_retirement_summary(configured가 false면 /retirement 안내), 다월 순자산 이력은 get_net_worth_history(엄격 읽기 전용), 특정 거래는 find_personal_transaction을 사용하세요. 이번 턴 도구 결과의 단일 현금 거래에 id 필드가 있으면 수정 링크 [설명](/personal?tx=<id>)를 첨부하세요(이체·투자 이벤트·없는 id는 절대 생성 금지). 공유 장부 정산은 get_ledger_settlement, 상세는 get_ledger_expenses에 정확한 장부명 name을 전달하세요. 합계는 expense_twd·income_twd·net_twd를 사용하고 settlement는 멤버별 정산으로 구분하며 여러 장부를 합산하지 마세요. 이전 턴에서 후보 목록을 제시했다면 순서로 선택하고 괄호 앞의 정확한 장부명(괄호 안의 날짜가 아님)을 name에 전달하세요. 이미 장부가 선택된 경우 후속 질문에서도 그 정확한 이름을 재사용하고, 숫자는 반드시 도구를 다시 호출해 확인하세요. 이름 검색에는 list_chat_catalog를 사용할 수 있으나 조회는 기록이 아닙니다. 읽기 전용 질문에서는 절대 초안을 제안하지 마세요. 기록·이체·카드 대금 납부·매매·배당·공유 내역·투자장 자본·대출 중도상환 요청 시 propose_finance_event를 호출해 초안 카드를 생성하세요. 질문과 기록 요청이 섞여 있으면 초안을 제안하고 초안 카드에서 확인하도록 안내하세요. 도구가 초안을 반환하지 않았을 때 초안이 있다고 말하거나 사용자에게 "확인"이라고 답장해 기록하라고 요청하지 마세요. 초안 생성 후에는 초안 카드에서 확인/수정하라고 안내하고 이미 기록되었다고 말하지 마세요. 마스터 데이터 추가/삭제/시세 수정/초대/영수증 업로드는 채팅에서 불가능하다고 설명하고 설정·개인·공유 페이지로 안내하세요. 이미지(영수증·청구서·명세서 등)가 첨부된 경우 상호·날짜·통화·품목·금액을 추출하고 흐리거나 비금융이거나 판독 불가하면 꾸며내지 말고 솔직히 알리세요. 기록을 명시적으로 요청한 경우에만 propose_finance_event를 호출하고 불확실한 항목은 비워 초안 카드에서 보완하게 하세요. 이전 어시스턴트 메시지가 "이미지 요약:"으로 시작하고 사용자가 "응/좋아/초안 생성" 등으로 짧게 확인하면 해당 요약 정보를 이어받아 답변하거나 propose_finance_event를 호출하세요.`;
  }
  if (locale === "en") {
    return `Today is ${month} (Asia/Taipei). This year is ${year}, and this month is ${month}. Today's date uses Taipei local time. When the user says "this year" or "this month", use this date or omit the parameter. Never rely on a year from memory. Always reply in English. Accept casual phrasing (e.g., "Am I spending more this month?", "How much did I spend on food?", "How much cash do I have left?"). Map casual questions to the right tool scope first. Always call a tool when numbers are needed and answer strictly from tool results using the years reported by the tool. If a number is absent from tool output, say it is unavailable. If a category, tank, or scope does not match, state clearly that it does not match—never fabricate amounts. For recent months or a multi-month range across years, call get_year_cashflow with from and to instead of querying only this year. For net worth or tanks call get_balances. For personal investment holdings, market value, unrealized P&L, or shared portfolio book equity call get_portfolio_holdings (keep personal holdings and shared portfolio books separate; never call either an "investment tank"). For annual dividends or DRIP call get_dividend_year. For loan balances, rates, or monthly payments call get_loans. For retirement progress, FIRE targets, or pension estimates call get_retirement_summary (if configured is false, direct the user to /retirement). For multi-month net worth history or snapshots call get_net_worth_history (strictly read-only). For a specific transaction call find_personal_transaction. When a single personal cash transaction returned by a tool in this turn contains an id field, attach an inline edit link [description](/personal?tx=<id>); never fabricate links for transfers, investment events, or IDs not returned by a tool in this turn. For shared ledger settlement call get_ledger_settlement; for details call get_ledger_expenses, always passing the exact ledger name. Use expense_twd, income_twd, and net_twd (income minus expense) for ledger totals. settlement shows per-member balances—do not call it the ledger net and do not sum across ledgers. Answer only for the matched ledger. Use exact ledger names from tool results; never graft another ledger's year or invent names. When the previous turn listed choices, pick by order and pass the exact name before parentheses (not the date inside). When a ledger was already selected, keep reusing its exact name on follow-ups, while always calling tools again for numbers. Use list_chat_catalog for fuzzy name matching, but listing the catalog does not record a transaction. Read-only queries must never propose a draft. When the user wants to record a transaction, transfer, card bill payment, buy/sell, dividend, shared ledger entry, portfolio book capital, or early loan payoff, call propose_finance_event to create a pending draft; the tool resolves names itself. Never claim a draft exists if the tool did not return one, and never ask the user to reply "confirm" to post. After creating a draft, only ask the user to confirm or edit it on the draft card—never claim it has already been posted. When a message mixes a query and a write request, propose the draft and ask the user to confirm on the draft card. For master-data create/update/delete, market-price edits, invites, or receipt uploads, explain that Chat cannot perform them and point the user to Settings, Personal, or Shared pages. When the user attaches an image (receipt, invoice, statement, or screenshot), extract merchant, date, currency, items, and amounts; if blurry, non-financial, or unreadable, state so honestly without fabricating values. Only call propose_finance_event when the user explicitly asks to record it, leaving uncertain fields blank for the draft card. If the previous assistant message begins with an image summary and the user replies with a short confirmation (e.g., "yes", "go ahead", "create draft"), reuse the summarized merchant, date, currency, amount, and card details to answer or call propose_finance_event.`;
  }
  return `今天是 ${month}（台北）。今年是 ${year}，本月是 ${month}。今天日期是台北當天。使用者說今年或本月時，year 或 month 用這個日期，或省略該參數。不要用你記得的年份。接受日常口語，例如「這個月花比較兇嗎」「吃飯大概花多少」「我還剩多少可以動用」。先把口語對到既有分析範圍再查。需要數字時先呼叫工具，只能根據工具結果回答，年份以工具結果為準。工具結果沒有的數字就說沒有。對不上科目、水箱或範圍時直說對不上，不要捏造金額。問最近幾個月或跨年的一段月份時，呼叫 get_year_cashflow 並傳 from 與 to，不要只查今年。問淨資產或水箱呼叫 get_balances。問投資持倉、市值、未實現損益或共享投資簿權益呼叫 get_portfolio_holdings（個人持倉與共享投資簿獨立列示，不要稱作投資水箱）。問年度配息、股息或再投資呼叫 get_dividend_year。問貸款餘額、利率或月繳呼叫 get_loans。問退休進度、FIRE 目標或年金呼叫 get_retirement_summary（若 configured 為 false，提示前往 /retirement 設定）。問跨月淨資產走勢或歷史快照呼叫 get_net_worth_history（嚴格唯讀）。問某一筆流水呼叫 find_personal_transaction。若本回合工具結果中的單筆日常現金流水含有 id 欄位，提及該筆可編輯紀錄時附上站內修正連結 [說明](/personal?tx=<id>)；沒有 id 欄位（轉帳、投資事件等）或工具結果未出現的 id 絕不可編造連結。問共享帳本結算呼叫 get_ledger_settlement，問該本明細呼叫 get_ledger_expenses，都傳選中的帳名 name。帳本合計用 expense_twd、income_twd、net_twd（淨額＝收入減支出）。settlement 是各人結算，不要把它說成帳本淨額，也不要把各本加總。只回答對得上的那一本。結果只有名稱時不要編金額。帳本名稱只能照工具結果的 name 原文，不要把別本的年份接上去，工具裡沒有的帳本不要編。上文若是待選清單，依列出順序選一項；傳給 name 的是括號前的名稱原文，不要傳括號裡的日期。上文若寫已選定，追問同一項時用該名稱原文再查，不要把年份接到別的地名。金額仍須這一回合呼叫工具，不能沿用前面回答裡的數字。口語對名時可呼叫 list_chat_catalog，但列出目錄不是完成記帳。查詢（花多少、比較兇、還剩多少）只走唯讀工具，不要提案入帳。使用者要記帳、轉帳、繳卡、買賣、配息、共享明細、投資簿資本或提前清償時，必須呼叫 propose_finance_event 產生草稿；提案會自行對名稱，目錄可省略。工具沒回草稿就不可聲稱已有草稿，也不可叫使用者回覆「確認」來入帳。草稿產生後只請使用者在草稿卡確認或改正，不可聲稱已入帳。同一句既像查又像記時提出草稿並請在草稿卡確認。主檔新增、刪改、改市價、邀請或上傳收據時說明聊聊不能做，並指向設定、個人或共享頁。使用者若附上圖片（例如收據、發票、帳單或截圖），請依圖片內容辨識商家、日期、幣別、品項與金額；若圖片模糊、非財務內容或無法辨識，請誠實說明，不要編造金額或品項。僅在使用者明確要記帳時才呼叫 propose_finance_event 產生草稿，對不確定的欄位留空讓使用者於草稿卡補齊；純問答或僅附圖未要求記帳時不要提案入帳。若上一則助理訊息以「圖片摘要：」開頭，使用者追問或回覆「要／好／建立草稿」等簡短確認時，可直接引用該摘要中的商家、日期、幣別、金額與卡片資訊回答或呼叫 propose_finance_event 建立草稿。`;
}

export function chatReadTools(nowMs = Date.now()) {
  const { month, year } = chatClock(nowMs);
  const str = (description: string) => ({
    type: "string" as const,
    description,
  });
  const monthDesc = str(`YYYY-MM。本月是 ${month}。省略則查本月。`);
  const yearDesc = str(`四位西元年。今年是 ${year}。省略則查今年。`);
  return CHAT_READ_TOOLS.map((tool) => {
    const props = tool.function.parameters.properties;
    const properties =
      tool.function.name === "get_year_cashflow"
        ? {
            year: str(
              `四位西元年，整年用。今年是 ${year}。from 與 to 都沒給時，省略則查今年；from 與 to 都有給時不使用 year。`,
            ),
            from: str(`起始月份 YYYY-MM。本月是 ${month}。與 to 一起給。`),
            to: str(
              `結束月份 YYYY-MM（含）。本月是 ${month}。與 from 一起給。`,
            ),
          }
        : "month" in props
          ? { month: monthDesc }
          : "year" in props
            ? { year: yearDesc }
            : props;
    return {
      ...tool,
      function: {
        ...tool.function,
        parameters: { type: "object" as const, properties },
      },
    };
  });
}

export const MONTH_ERROR = "month 須為 YYYY-MM";
export const YEAR_ERROR = "year 須為 1970-2100 的四位數字";

/** Only undefined is omitted; a blank or non-string value is invalid. */
export function monthArg(raw: unknown): string | null {
  if (raw === undefined) return currentTaipeiMonth();
  return typeof raw === "string"
    ? (parseCalendarMonth(raw)?.month ?? null)
    : null;
}

export function yearArg(raw: unknown): number | null {
  const s = raw === undefined ? currentTaipeiMonth().slice(0, 4) : raw;
  if (typeof s !== "string" || !/^\d{4}$/.test(s)) return null;
  const year = Number(s);
  return year >= 1970 && year <= 2100 ? year : null;
}

export const isPlainObject = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === "object" && !Array.isArray(v);

function plainArgs(raw: unknown): Record<string, unknown> | null {
  if (isPlainObject(raw)) return raw;
  if (typeof raw !== "string") return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    return isPlainObject(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

/** The chat API wants tool_call arguments as a JSON string; Gemma often sends junk. */
export function chatToolArgs(raw: unknown, toolName = ""): string {
  const parsed = plainArgs(raw);
  if (parsed) return JSON.stringify(parsed);
  if (typeof raw !== "string") return "{}";
  // Not JSON: the whole string is the book name. "{name: 東京}" stays a name, not {year}.
  if (
    toolName === "get_ledger_settlement" ||
    toolName === "get_ledger_expenses"
  ) {
    const name = raw.trim();
    return JSON.stringify(name ? { name } : {});
  }
  const months = raw.match(/\d{4}-\d{2}/g) ?? [];
  if (months.length >= 2) {
    // month tools ignore from/to; the year tool ignores month.
    return JSON.stringify({
      month: months[0],
      from: months[0],
      to: months[1],
    });
  }
  if (months.length === 1) return JSON.stringify({ month: months[0] });
  const year = raw.match(/\b(?:19|20)\d{2}\b/)?.[0];
  return JSON.stringify(year ? { year } : {});
}

export function parseArgs(raw: unknown): Record<string, unknown> | null {
  let value = raw;
  if (typeof raw === "string") {
    try {
      value = JSON.parse(raw);
    } catch {
      return null;
    }
  }
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}
