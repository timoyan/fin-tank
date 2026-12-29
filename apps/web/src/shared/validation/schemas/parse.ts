import * as v from "valibot";

export type ParseFail = { ok: false; message: string };
export type ParseOk<T> = { ok: true; data: T };
export type ParseResult<T> = ParseOk<T> | ParseFail;

/** Mirror of `functions/lib/schemas/parse` (SPA cannot import `#fn/*`). */
export function safeParseSchema<
  TSchema extends v.BaseSchema<unknown, unknown, v.BaseIssue<unknown>>,
>(
  schema: TSchema,
  input: unknown,
  fallbackMessage = "Invalid body",
): ParseResult<v.InferOutput<TSchema>> {
  const result = v.safeParse(schema, input);
  if (result.success) {
    return { ok: true, data: result.output };
  }
  return { ok: false, message: fallbackMessage };
}
