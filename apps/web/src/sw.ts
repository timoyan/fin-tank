/// <reference lib="webworker" />
/**
 * Custom SW: navigations use NetworkFirst so post-deploy HTML is fresh
 * (avoids precached index.html pointing at deleted hashed assets → blank page).
 */
import { clientsClaim } from "workbox-core";
import { cleanupOutdatedCaches, precacheAndRoute } from "workbox-precaching";
import { NavigationRoute, registerRoute } from "workbox-routing";
import { NetworkFirst, NetworkOnly } from "workbox-strategies";

declare let self: ServiceWorkerGlobalScope;

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    void self.skipWaiting();
  }
});
clientsClaim();

precacheAndRoute(self.__WB_MANIFEST);
cleanupOutdatedCaches();

registerRoute(
  ({ url }) => url.pathname.startsWith("/api/"),
  new NetworkOnly(),
  "GET",
);

const htmlNetworkFirst = new NetworkFirst({
  cacheName: "ft-html-navigation",
  networkTimeoutSeconds: 4,
  plugins: [
    {
      handlerDidError: async () => {
        const cached = await caches.match("/index.html", {
          ignoreSearch: true,
        });
        return cached ?? Response.error();
      },
    },
  ],
});

registerRoute(
  new NavigationRoute(htmlNetworkFirst, {
    denylist: [/^\/api\//],
  }),
);
