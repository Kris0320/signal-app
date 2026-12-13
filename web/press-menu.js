/* Signal · long press on a list card opens a small menu of its actions (owner's call, 2026-12-03), like a
 * long press on a WeChat message or an iOS context menu. It replaces the left swipe, whose action strip was as
 * tall as the card and looked heavy on big article cards. Right-click does the same on a computer.
 *
 * Moving the finger before the press fires (scrolling) cancels it; the click that ends a long press does not open
 * the card. Cards carry -webkit-touch-callout: none so iOS shows no link preview or text selection instead.
 *
 *   SignalPress.attach(container, { selector, actions(card) -> [{id, label, icon}], onAction(card, id) })
 */
window.SignalPress = (() => {
  "use strict";
  const HOLD = 420;   // ms
  const SLOP = 8;     // px of movement that still counts as holding still
  const ICONS = {
    save: '<path d="M7 3.5h10A1.5 1.5 0 0 1 18.5 5v15.1a.6.6 0 0 1-.93.5L12 16.9l-5.57 3.7a.6.6 0 0 1-.93-.5V5A1.5 1.5 0 0 1 7 3.5z"/>',
    saved: '<path fill="currentColor" d="M7 3.5h10A1.5 1.5 0 0 1 18.5 5v15.1a.6.6 0 0 1-.93.5L12 16.9l-5.57 3.7a.6.6 0 0 1-.93-.5V5A1.5 1.5 0 0 1 7 3.5z"/>',
    remove: '<path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13M10 11v5.5M14 11v5.5"/>',
    ask: '<path d="M20 11.5a7.5 7.5 0 0 1-7.5 7.5H5l1.6-2.6A7.5 7.5 0 1 1 20 11.5z"/><path d="M9.5 10h6M9.5 13h4"/>',
    hide: '<path d="M3 12s3.5-6.5 9-6.5S21 12 21 12s-3.5 6.5-9 6.5S3 12 3 12z"/><circle cx="12" cy="12" r="2.6"/><path d="M4 4l16 16"/>',
  };
  let menu = null, back = null, lifted = null, holding = false, suppressUntil = 0;

  function close() {
    menu?.remove(); back?.remove(); menu = back = null;
    lifted?.classList.remove("is-pressed"); lifted = null;
  }

  function open(card, x, y, { actions, onAction }) {
    close();
    lifted = card;
    card.classList.add("is-pressed");
    back = document.createElement("div");
    back.className = "press-back";
    back.addEventListener("click", e => { e.stopPropagation(); e.preventDefault(); close(); });  // a tap here never reaches the card
    menu = document.createElement("div");
    menu.className = "press-menu";
    menu.setAttribute("role", "menu");
    menu.innerHTML = actions(card).map(a => `<button type="button" role="menuitem" class="press-menu__item" data-act="${a.id}">
      <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[a.icon] || ""}</svg>
      <span>${a.label}</span></button>`).join("");
    menu.addEventListener("click", e => {
      const b = e.target.closest("[data-act]");
      if (!b) return;
      e.stopPropagation();
      const c = lifted;
      close();
      onAction(c, b.dataset.act);
    });
    document.body.append(back, menu);
    // Always attached to the card's top right corner, right edges aligned (owner's request, 2026-12-03): above the
    // card, where the holding hand does not cover it; below it only when the card sits too near the top.
    window.getSelection?.()?.removeAllRanges();
    const r = card.getBoundingClientRect(), m = { width: menu.offsetWidth, height: menu.offsetHeight };   // unscaled size (it opens from 94%)
    const vw = window.innerWidth, pad = 12, gap = 8;
    const head = document.querySelector(".screen.is-active .topbar, .screen.is-active header")?.getBoundingClientRect().bottom || 0;
    const above = r.top - gap - m.height >= Math.max(pad, head);
    const top = above ? r.top - gap - m.height : Math.min(r.bottom + gap, window.innerHeight - m.height - pad);   // a long section may end off screen
    const left = Math.max(pad, Math.min(vw - m.width - pad, r.right - m.width));
    menu.style.transformOrigin = above ? "bottom right" : "top right";
    menu.style.top = `${top}px`;
    menu.style.left = `${left}px`;
    requestAnimationFrame(() => menu?.classList.add("is-open"));
  }

  function attach(container, opts) {
    let timer = null, start = null, card = null;
    const cancel = () => { clearTimeout(timer); timer = null; card = null; };
    container.addEventListener("pointerdown", e => {
      const c = e.target.closest(opts.selector);
      if (!c || e.button > 0) return;
      card = c; start = { x: e.clientX, y: e.clientY };
      timer = setTimeout(() => {
        timer = null;
        holding = true;
        navigator.vibrate?.(10);
        open(c, start.x, start.y, opts);
      }, HOLD);
    });
    container.addEventListener("pointermove", e => {
      if (timer && (Math.abs(e.clientX - start.x) > SLOP || Math.abs(e.clientY - start.y) > SLOP)) cancel();
    });
    container.addEventListener("pointerup", cancel);
    container.addEventListener("pointercancel", cancel);
    container.addEventListener("scroll", close, { passive: true });
    container.addEventListener("contextmenu", e => {  // right-click on a computer; also stops any native menu
      const c = e.target.closest(opts.selector);
      if (!c) return;
      e.preventDefault();
      if (!menu) open(c, e.clientX, e.clientY, opts);
    });
  }

  // The click that ends a long press (however long the finger stays down) must neither open the card nor hit the
  // backdrop that has just appeared under the finger.
  addEventListener("pointerup", () => { if (holding) { holding = false; suppressUntil = Date.now() + 400; } }, true);
  document.addEventListener("click", e => {
    if (!holding && Date.now() > suppressUntil) return;
    if (!e.target.closest(".press-menu")) { e.stopPropagation(); e.preventDefault(); }
  }, true);
  document.addEventListener("keydown", e => { if (e.key === "Escape") close(); });
  addEventListener("scroll", close, { passive: true, capture: true });
  return { attach, close };
})();
