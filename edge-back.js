/* Back from a detail page, the same way as Videos (videos.js): the page's back button, the system back
 * (Safari's left-edge swipe, Android's back key) and, in a home-screen app, which has no system back swipe,
 * a drawn right swipe from the left edge.
 *
 * Showing the page adds a history entry, so the system back lands here. The page's own back button goes
 * through history too, so entries do not pile up. Whatever the route, the page leaves by its back button's
 * own click handler, so where it returns to (list, Saved…) stays the page's business.
 *
 *   SignalEdgeBack.attach(screen, { name, button, intercept, blocked, active })
 *     name       history marker, unique per page
 *     active     () => true while the page is showing (default: the screen is active); for a sub-page inside a
 *                tab, such as a list under 我的
 *     button     () => the page's back button
 *     intercept  () => true if it handled this back itself (e.g. closed a drawer), so the page stays
 *     blocked    () => true while the edge swipe should not start (e.g. a drawer is open)
 */
(function () {
  const STANDALONE = navigator.standalone === true || matchMedia("(display-mode: standalone)").matches;
  const EDGE_X = 24;

  function attach(screen, { name, button, intercept, blocked, active: isOn }) {
    if (!screen) return;
    const active = () => screen.classList.contains("is-active") && (!isOn || isOn());
    let internal = false;
    const leave = () => { internal = true; try { button()?.click(); } finally { internal = false; } };

    new MutationObserver(() => {
      if (active() && history.state?.signal !== name) history.pushState({ signal: name }, "");
    }).observe(screen, { attributes: true, attributeFilter: ["class"], subtree: !!isOn });

    document.addEventListener("click", e => {  // capture: before the page's own handler
      const b = button();
      if (internal || !b || !b.contains(e.target) || !active()) return;
      if (intercept?.()) { e.preventDefault(); e.stopImmediatePropagation(); return; }
      if (history.state?.signal === name) { e.preventDefault(); e.stopImmediatePropagation(); history.back(); }
    }, true);

    addEventListener("popstate", () => {
      if (!active()) return;
      if (intercept?.()) { history.pushState({ signal: name }, ""); return; }  // stay; the entry is put back
      leave();
    });

    if (!STANDALONE) return;
    const goBack = () => {
      if (intercept?.()) return;
      history.state?.signal === name ? history.back() : leave();
    };
    let sx = null, sy = null, dx = 0, dragging = false;
    screen.addEventListener("touchstart", e => {
      const t = e.touches[0];
      sx = t.clientX <= EDGE_X && active() && !blocked?.() ? t.clientX : null; sy = t.clientY; dx = 0; dragging = false;
    }, { passive: true });
    screen.addEventListener("touchmove", e => {
      if (sx == null) return;
      const t = e.touches[0];
      dx = t.clientX - sx;
      if (!dragging) {
        if (Math.abs(t.clientY - sy) > Math.abs(dx)) { sx = null; return; }  // vertical: leave it to scrolling
        if (dx < 8) return;
        dragging = true;
      }
      e.preventDefault();
      screen.style.transition = "none";
      screen.style.transform = `translateX(${Math.max(0, dx)}px)`;
    }, { passive: false });
    screen.addEventListener("touchend", () => {
      if (sx == null) return;
      sx = null;
      if (!dragging) return;
      screen.style.transition = "transform 0.2s ease";
      if (dx > Math.min(110, innerWidth * 0.3)) {
        screen.style.transform = "translateX(100%)";
        setTimeout(() => { screen.style.transition = ""; screen.style.transform = ""; goBack(); }, 200);
      } else {
        screen.style.transform = "";
        setTimeout(() => { screen.style.transition = ""; }, 200);
      }
    }, { passive: true });
  }

  window.SignalEdgeBack = { attach };
})();
