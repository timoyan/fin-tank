import { type AuthEnv, requireStepUp } from "#fn/authn";
import { requireSessionCapability } from "#fn/authz";
import { exportPersonalCsv, parseExportCsvParams } from "#fn/csvExport";

/**
 * GET /api/export/csv — personal CSV detail export (UTF-8 BOM, CRLF, RFC 4180).
 * Query: dataset=transactions|investments|dividends, period=month|year, year=YYYY, month=1..12
 * Requires fresh step-up verification (10-minute window).
 */
export const onRequestGet: PagesFunction<AuthEnv> = async (context) => {
  const principal = await requireSessionCapability(
    context.request,
    context.env,
    "account.export",
  );
  if (principal instanceof Response) return principal;

  const stepUpRes = requireStepUp(principal);
  if (stepUpRes) return stepUpRes;

  const url = new URL(context.request.url);
  const parsed = parseExportCsvParams(url);
  if (!parsed.ok) {
    return new Response(JSON.stringify({ error: parsed.error }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const { csv, filename, rowCount } = await exportPersonalCsv(
    context.env.DB,
    principal.userId,
    parsed.value,
  );

  return new Response(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
      "X-Export-Row-Count": String(rowCount),
    },
  });
};
