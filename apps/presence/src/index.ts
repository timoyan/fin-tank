/**
 * Separate Worker that owns the UserPresence Durable Object class.
 * Pages cannot define DO classes; bind via script_name = fin-tank-presence.
 */
export { UserPresence } from "../../web/functions/durable-objects/UserPresence";

export default {
  async fetch(): Promise<Response> {
    return new Response("fin-tank-presence: UserPresence DO worker", {
      status: 200,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  },
};
