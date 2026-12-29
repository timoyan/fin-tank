/** 瀏覽器／系統 IANA 時區，例如 Asia/Taipei */
export function getBrowserTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}

/** 顯示用：Asia/Taipei（GMT+8） */
export function formatTimeZoneLabel(
  timeZone: string,
  at: Date = new Date(),
): string {
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone,
      timeZoneName: "shortOffset",
    }).formatToParts(at);
    const offset = parts.find((p) => p.type === "timeZoneName")?.value || "UTC";
    return `${timeZone}（${offset}）`;
  } catch {
    return timeZone || "UTC";
  }
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

/** 裝置本地日曆 YYYY-MM-DD */
export function todayLocalYmd(): string {
  const n = new Date();
  return `${n.getFullYear()}-${pad2(n.getMonth() + 1)}-${pad2(n.getDate())}`;
}

/** 在指定時區把 Instant 格式成 YYYY-MM-DD */
export function utcInstantToLocalYmd(
  instant: Date | string | number,
  timeZone: string,
): string {
  const date = instant instanceof Date ? instant : new Date(instant);
  if (Number.isNaN(date.getTime())) return todayLocalYmd();
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(date);
    const y = parts.find((p) => p.type === "year")?.value;
    const m = parts.find((p) => p.type === "month")?.value;
    const d = parts.find((p) => p.type === "day")?.value;
    if (y && m && d) return `${y}-${m}-${d}`;
  } catch {
    /* fall through */
  }
  return date.toISOString().slice(0, 10);
}

/**
 * 將「時區內的日曆日 00:00:00」轉成 UTC ISO（寫入 D1 用）。
 */
export function localDateToUtcIso(ymd: string, timeZone: string): string {
  if (!ymd) return new Date(0).toISOString();
  // 已是 UTC ISO → 原樣（或正規化）
  if (ymd.includes("T")) {
    const d = new Date(ymd);
    return Number.isNaN(d.getTime())
      ? new Date(0).toISOString()
      : d.toISOString();
  }
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd.trim());
  if (!match) return new Date(0).toISOString();
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  // 以 UTC 正午為猜測點，再依時區偏移校正到該日本地 00:00
  let guess = Date.UTC(year, month - 1, day, 12, 0, 0);
  for (let i = 0; i < 4; i++) {
    const asLocal = utcInstantToLocalYmd(guess, timeZone);
    const [ly, lm, ld] = asLocal.split("-").map(Number);
    const localNoonApprox = Date.UTC(ly, lm - 1, ld, 12, 0, 0);
    const targetNoonApprox = Date.UTC(year, month - 1, day, 12, 0, 0);
    const dayDiffMs = targetNoonApprox - localNoonApprox;
    if (dayDiffMs === 0) break;
    guess += dayDiffMs;
  }

  // 再微調到該時區當日 00:00
  const dtf = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });
  for (let i = 0; i < 6; i++) {
    const parts = Object.fromEntries(
      dtf
        .formatToParts(new Date(guess))
        .filter((p) => p.type !== "literal")
        .map((p) => [p.type, p.value]),
    ) as Record<string, string>;
    const h = Number(parts.hour || 0);
    const mi = Number(parts.minute || 0);
    const s = Number(parts.second || 0);
    const delta = ((h * 60 + mi) * 60 + s) * 1000;
    if (delta === 0) break;
    guess -= delta;
  }

  // 確認日曆日；若跨日再補一天
  const check = utcInstantToLocalYmd(guess, timeZone);
  if (check < ymd) guess += 24 * 60 * 60 * 1000;
  if (check > ymd) guess -= 24 * 60 * 60 * 1000;

  return new Date(guess).toISOString();
}

/** 正規化成應用內使用的本地日曆日 YYYY-MM-DD */
export function coerceToLocalYmd(
  raw: string | null | undefined,
  timeZone: string,
): string | null {
  if (raw == null || raw === "") return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
  if (raw.includes("T") || raw.endsWith("Z")) {
    return utcInstantToLocalYmd(raw, timeZone);
  }
  const d = new Date(raw);
  if (!Number.isNaN(d.getTime())) return utcInstantToLocalYmd(d, timeZone);
  return null;
}

/** 寫入 D1 前：排程日期欄位轉 UTC ISO */
export function scheduleDatesToUtcPayload(s: {
  startDate?: string | null;
  endDate?: string | null;
  start_date?: string | null;
  end_date?: string | null;
  timezone?: string | null;
}): { start_date: string; end_date: string | null; timezone: string } {
  const tz = s.timezone || getBrowserTimeZone();
  const startRaw = s.startDate || s.start_date || "1970-01-01";
  const endRaw = s.endDate ?? s.end_date ?? null;
  return {
    timezone: tz,
    start_date: localDateToUtcIso(String(startRaw), tz),
    end_date:
      endRaw == null || endRaw === ""
        ? null
        : localDateToUtcIso(String(endRaw), tz),
  };
}
