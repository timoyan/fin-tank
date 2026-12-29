# packages/

Reserved for shared libraries (domain engines, API client, validation).

**Not extracted yet:** do not put `apps/web/functions/lib` here. Pages Functions still import via package-local `#fn/` inside `@fin-tank/web`. The Expo app lives in `apps/mobile` (`@fin-tank/mobile`, `yarn mobile`) — native sign-in only, not a shared UI package.

When extracting, add a real `package.json` (`@fin-tank/<name>`) so Yarn workspaces (`packages/*`) pick it up.
