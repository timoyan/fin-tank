/**
 * A0 harness: local D1 via wrangler getPlatformProxy + call PagesFunction handlers.
 * Vitest must run these files in node (see auth.api.test.ts pragma).
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  getPlatformProxy,
  type PlatformProxy,
  unstable_splitSqlQuery,
} from "wrangler";

export type WorkersTestEnv = {
  DB: D1Database;
  RECEIPTS?: R2Bucket;
  IS_TEST?: string;
};

type PagesHandler<E = WorkersTestEnv> = (
  context: EventContext<E, string, Record<string, unknown>>,
) => Response | Promise<Response>;

const webRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);
const repoRoot = path.resolve(webRoot, "../..");
const configPath = path.join(webRoot, "wrangler.workers-test.toml");
const schemaSql = fs.readFileSync(
  path.join(repoRoot, "sql/schema.sql"),
  "utf8",
);
const resetSql = fs.readFileSync(
  path.join(repoRoot, "sql/schema_reset.sql"),
  "utf8",
);

let proxy: PlatformProxy<WorkersTestEnv> | null = null;

async function runStatements(db: D1Database, sqlFile: string) {
  for (const sql of unstable_splitSqlQuery(sqlFile)) {
    await db.prepare(sql).run();
  }
}

/** Start (or reuse) local platform proxy with D1 only. */
export async function startWorkersTestPlatform(): Promise<WorkersTestEnv> {
  if (!proxy) {
    proxy = await getPlatformProxy<WorkersTestEnv>({
      configPath,
      persist: false,
      remoteBindings: false,
    });
  }
  return { ...proxy.env, IS_TEST: "1" } as unknown as WorkersTestEnv;
}

export async function disposeWorkersTestPlatform(): Promise<void> {
  if (proxy) {
    await proxy.dispose();
    proxy = null;
  }
}

/** Drop + recreate canonical tables (isolates tests sharing one proxy). */
export async function resetWorkersTestDb(env: WorkersTestEnv): Promise<void> {
  await runStatements(env.DB, resetSql);
  await runStatements(env.DB, schemaSql);
}

export function cookieFromSetCookie(
  setCookie: string | null,
): string | undefined {
  if (!setCookie) return undefined;
  const first = setCookie.split(";")[0]?.trim();
  return first || undefined;
}

export function jsonRequest(
  url: string,
  method: string,
  body?: unknown,
  cookie?: string,
): Request {
  const headers = new Headers({ "Content-Type": "application/json" });
  if (cookie) headers.set("Cookie", cookie);
  return new Request(url, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

export function bareRequest(
  url: string,
  method = "GET",
  cookie?: string,
): Request {
  const headers = new Headers();
  if (cookie) headers.set("Cookie", cookie);
  return new Request(url, { method, headers });
}

/** Invoke a Pages Function `onRequest*` with a minimal EventContext. */
export async function callOnRequest<E extends WorkersTestEnv>(
  handler: PagesHandler<E>,
  request: Request,
  env: E,
  params: Record<string, string> = {},
): Promise<Response> {
  const context = {
    request,
    env,
    params,
    data: {},
    waitUntil() {},
    passThroughOnException() {},
    next: async () => new Response("not found", { status: 404 }),
    functionPath: new URL(request.url).pathname,
  } as unknown as EventContext<E, string, Record<string, unknown>>;
  return handler(context);
}

export async function readJson<T>(res: Response): Promise<T> {
  return (await res.json()) as T;
}
