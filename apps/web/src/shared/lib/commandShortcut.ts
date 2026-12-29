type NavigatorLike = {
  platform?: string;
  userAgent?: string;
};

export function isMacPlatform(nav?: NavigatorLike): boolean {
  const target =
    nav ?? (typeof navigator !== "undefined" ? navigator : undefined);
  if (!target) return false;
  const platform = target.platform ?? "";
  const userAgent = target.userAgent ?? "";
  return /mac|iphone|ipad|ipod/i.test(platform || userAgent);
}

export function getCommandShortcutLabel(nav?: NavigatorLike): string {
  return isMacPlatform(nav) ? "⌘K" : "Ctrl K";
}
