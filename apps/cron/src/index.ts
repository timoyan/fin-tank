export interface CronEnv {
  PAGES_ORIGIN?: string;
  CRON_SECRET?: string;
}

export interface CronRunResult {
  skipped: boolean;
  reason?: string;
  status?: number;
}

export function isTaipeiFirstDay(ms: number): boolean {
  const ymd = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Taipei",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(ms));
  return ymd.endsWith("-01");
}

export async function runMonthlyNetWorthCron(
  env: CronEnv,
  nowMs: number = Date.now(),
  fetchImpl: typeof fetch = fetch,
): Promise<CronRunResult> {
  if (!isTaipeiFirstDay(nowMs)) {
    return { skipped: true, reason: "not_first_of_taipei_month" };
  }

  const origin = (env.PAGES_ORIGIN || "").trim();
  if (!origin) {
    throw new Error("PAGES_ORIGIN is required");
  }
  const secret = (env.CRON_SECRET || "").trim();
  if (!secret) {
    throw new Error("CRON_SECRET is required");
  }

  const url = `${origin.replace(/\/+$/, "")}/api/internal/cron/net-worth-snapshot`;
  const res = await fetchImpl(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${secret}`,
      "Content-Type": "application/json",
    },
    body: "{}",
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`HTTP ${res.status}: ${text}`);
  }

  return { skipped: false, status: res.status };
}

export default {
  async fetch(_request: Request): Promise<Response> {
    return new Response("fin-tank-cron: scheduled worker", { status: 200 });
  },
  async scheduled(
    controller: ScheduledController,
    env: CronEnv,
    ctx: ExecutionContext,
  ): Promise<void> {
    ctx.waitUntil(runMonthlyNetWorthCron(env, controller.scheduledTime));
  },
} satisfies ExportedHandler<CronEnv>;
