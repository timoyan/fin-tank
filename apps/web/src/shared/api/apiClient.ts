import ky from "ky";
import {
  notifySessionExpired,
  shouldTriggerSessionExpired,
} from "@/shared/auth/sessionEvents";
import { getActiveLocale } from "@/shared/i18n";

export const api = ky.create({
  prefix: "/api",
  timeout: 10000,
  credentials: "include",
  hooks: {
    beforeRequest: [
      ({ request }) => {
        if (!request.headers.has("Accept-Language")) {
          request.headers.set("Accept-Language", getActiveLocale());
        }
      },
    ],
    afterResponse: [
      ({ request, response }) => {
        if (
          response.status === 401 &&
          shouldTriggerSessionExpired(request.url)
        ) {
          notifySessionExpired();
        }
      },
    ],
  },
});
