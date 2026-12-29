/**
 * Optional API entry that forwards to SPA consent page with query intact.
 * Primary authorize URL is `/oauth/authorize` (SPA).
 */
interface Env {
  DB: D1Database;
}

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const url = new URL(context.request.url);
  const target = new URL("/oauth/authorize", url.origin);
  target.search = url.search;
  return Response.redirect(target.toString(), 302);
};
