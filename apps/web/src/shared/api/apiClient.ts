import ky from "ky";
import {
  notifySessionExpired,
  shouldTriggerSessionExpired,
} from "@/shared/auth/sessionEvents";

export const api = ky.create({
  prefix: "/api",
  timeout: 10000,
  credentials: "include",
  hooks: {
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
