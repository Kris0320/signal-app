/* Signal · left swipe on list cards (owner's call, 2026-12-02), like WeChat's chat list.
 *
 * Swiping a card left reveals its actions (收藏 / 不感兴趣); a tap elsewhere or a swipe back closes it.
 * Only left swipes: from the left edge iOS goes "back". Vertical scrolling stays with the browser
 * (cards use touch-action: pan-y), so a mostly vertical drag never turns into a swipe.
 *
 *   SignalSwipe.attach(container, { selector, actions(card) -> [{id, label, cls}], onAction(card, id) })
 */
window.SignalSwipe = (() => {
  "use strict";
  const W = 148;  // width of the revealed actions
  let open = null;

  // The actions sit outside the card; they are only visible while the card is being dragged or is open, and are
  // removed once it has slid back, so no sliver can show in the list's side padding.
  function close(card) {
    if (!card) return;
    card.style.transform = "";
    card.classList.remove("is-swiped", "is-dragging");
    if (open === card) open = null;
    setTimeout(() => { if (!card.classList.contains("is-swiped") && !card.classList.contains("is-dragging")) card.querySelector(":scope > .swipe-actions")?.remove(); }, 250);
  }

  function attach(container, { selector, actions, onAction }) {
    let card = null, start = null, dx = 0, horiz = null;

    const ensureActions = c => {
      c.querySelector(":scope > .swipe-actions")?.remove();  // labels may have changed (收藏 / 取消收藏)
      const box = document.createElement("div");
      box.className = "swipe-actions";
      box.innerHTML = actions(c).map(a => `<button type="button" class="swipe-actions__btn ${a.cls || ""}" data-act="${a.id}">${a.label}</button>`).join("");
      c.appendChild(box);
    };

    container.addEventListener("pointerdown", e => {
      const c = e.target.closest(selector);
      if (!c || e.target.closest(".swipe-actions") || e.button > 0) return;
      if (open && open !== c) close(open);
      card = c;
      start = { x: e.clientX, y: e.clientY, base: c === open ? -W : 0 };
      dx = start.base;
      horiz = null;
    });
    container.addEventListener("pointermove", e => {
      if (!card) return;
      const mx = e.clientX - start.x, my = e.clientY - start.y;
      if (horiz === null) {
        if (Math.abs(mx) < 8 && Math.abs(my) < 8) return;
        horiz = Math.abs(mx) > Math.abs(my) * 1.2;
        if (!horiz) { card = null; return; }
        ensureActions(card);
        card.classList.add("is-dragging");
      }
      dx = Math.max(-W - 24, Math.min(0, start.base + mx));
      card.style.transition = "none";
      card.style.transform = `translateX(${dx}px)`;
    });
    const end = () => {
      if (!card) return;
      const c = card;
      card = null;
      c.style.transition = "";
      c.classList.remove("is-dragging");
      if (!horiz) return;
      c.dataset.justSwiped = "1";
      setTimeout(() => { delete c.dataset.justSwiped; }, 350);
      if (dx < -W / 2) { c.style.transform = `translateX(${-W}px)`; c.classList.add("is-swiped"); open = c; }
      else close(c);
    };
    container.addEventListener("pointerup", end);
    container.addEventListener("pointercancel", end);

    // A tap on an action runs it; a tap on an open (or just-swiped) card only closes it, it does not open the item.
    // Listening on document in the capture phase runs before any page handler (articles.js listens on its screen).
    document.addEventListener("click", e => {
      if (!container.contains(e.target)) return;
      const btn = e.target.closest(".swipe-actions__btn");
      if (btn) {
        e.stopPropagation(); e.preventDefault();
        const c = btn.closest(selector);
        close(c);
        onAction(c, btn.dataset.act);
        return;
      }
      const c = e.target.closest(selector);
      if (c && (c.dataset.justSwiped || c === open)) { e.stopPropagation(); e.preventDefault(); close(c); }
    }, true);
  }

  document.addEventListener("pointerdown", e => { if (open && !open.contains(e.target)) close(open); }, true);
  return { attach, close: () => close(open) };
})();
