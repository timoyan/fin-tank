/**
 * iPad / iOS Safari: after the software keyboard dismisses, the document or
 * visualViewport often stays scrolled, leaving the fixed SPA shell off-center.
 * Call once at boot; returns a disposer.
 */
export function installIosKeyboardViewportFix(): () => void {
  if (typeof window === "undefined") return () => {};

  const resetScroll = () => {
    if (window.scrollX !== 0 || window.scrollY !== 0) {
      window.scrollTo(0, 0);
    }
    if (document.documentElement.scrollTop) {
      document.documentElement.scrollTop = 0;
    }
    if (document.body.scrollTop) {
      document.body.scrollTop = 0;
    }
  };

  const onFocusOut = () => {
    // Keyboard close animation is async on iOS; retry a few times.
    window.setTimeout(resetScroll, 0);
    window.setTimeout(resetScroll, 100);
    window.setTimeout(resetScroll, 300);
  };

  const onOrientation = () => {
    window.setTimeout(resetScroll, 100);
  };

  const vv = window.visualViewport;
  const onVisualViewport = () => {
    // While an input is focused, Safari may scroll the visualViewport on purpose.
    const active = document.activeElement;
    const tag = active?.tagName;
    const isEditing =
      tag === "INPUT" ||
      tag === "TEXTAREA" ||
      tag === "SELECT" ||
      (active instanceof HTMLElement && active.isContentEditable);
    if (isEditing) return;
    resetScroll();
  };

  document.addEventListener("focusout", onFocusOut);
  window.addEventListener("orientationchange", onOrientation);
  vv?.addEventListener("resize", onVisualViewport);
  vv?.addEventListener("scroll", onVisualViewport);

  return () => {
    document.removeEventListener("focusout", onFocusOut);
    window.removeEventListener("orientationchange", onOrientation);
    vv?.removeEventListener("resize", onVisualViewport);
    vv?.removeEventListener("scroll", onVisualViewport);
  };
}
