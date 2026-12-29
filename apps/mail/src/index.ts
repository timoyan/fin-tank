import { handleSend, type MailEnv } from "./send";

export default {
  async fetch(request: Request, env: MailEnv): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === "/send") {
      return handleSend(request, env);
    }
    if (url.pathname === "/" && request.method === "GET") {
      return new Response("fin-tank-mail: transactional mail worker", {
        status: 200,
        headers: { "Content-Type": "text/plain; charset=utf-8" },
      });
    }
    return new Response("Not found", { status: 404 });
  },
};
