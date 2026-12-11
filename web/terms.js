/*
 * Term explanations (名词解释, owner, 2026-12-11), shared by the article page and the video cards.
 * A card may list terms a reader may not know, each with one or two plain sentences written by AI. mark() underlines
 * each term where the card first uses it; tapping it opens a small panel next to the word, marked as AI background,
 * not from the source, so it never mixes with the evidence. The explanation rides on the button itself, so one page
 * can hold several cards (the video feed).
 */
(() => {
  const reEsc = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const SKIP = "a, button, .term, h3, .vsrc, .vts, blockquote, input, textarea";

  // Underline the first use of each term inside the given roots (in order: the first root gets first pick).
  function mark(roots, terms) {
    const list = (terms || []).filter(t => t && t.term && t.explain).sort((x, y) => y.term.length - x.term.length);
    if (!list.length) return;
    const left = new Map(list.map(t => [t.term.toLowerCase(), t]));
    // Latin terms must stand as whole words; Chinese ones match anywhere.
    const re = new RegExp(list.map(t => (/^\w/.test(t.term) ? `(?<![\\w])${reEsc(t.term)}(?![\\w])` : reEsc(t.term))).join("|"), "i");
    for (const root of [].concat(roots).filter(Boolean)) {
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
        acceptNode: n => (n.parentElement.closest(SKIP) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
      });
      const nodes = [];
      while (walker.nextNode()) nodes.push(walker.currentNode);
      for (let node of nodes) {
        let m;
        while (left.size && node && (m = node.data.match(re))) {
          const t = left.get(m[0].toLowerCase());
          if (!t) { node = node.splitText(m.index + m[0].length); continue; }   // already marked once
          left.delete(m[0].toLowerCase());
          const word = node.splitText(m.index);
          node = word.splitText(m[0].length);
          const b = document.createElement("button");
          b.type = "button";
          b.className = "term";
          b.dataset.term = t.term;
          b.dataset.explain = t.explain;
          b.textContent = word.data;
          word.replaceWith(b);
        }
      }
    }
  }

  // One panel per screen. `host` is the positioned screen element; scrolling anything inside it closes the panel.
  function bind(host) {
    if (!host || host.dataset.terms) return;
    host.dataset.terms = "1";
    host.insertAdjacentHTML("beforeend", `<div class="term-pop hidden" role="dialog" aria-live="polite"><div class="term-pop__head"><b></b><button type="button" class="term-pop__x" aria-label="关闭">×</button></div><p class="term-pop__text"></p><p class="term-pop__note">AI 补充的背景知识，不来自原文</p></div>`);
    const pop = host.lastElementChild;
    const hide = () => {
      pop.classList.add("hidden");
      host.querySelectorAll(".term.is-on").forEach(x => x.classList.remove("is-on"));
    };
    const show = btn => {
      pop.querySelector("b").textContent = btn.dataset.term;
      pop.querySelector(".term-pop__text").textContent = btn.dataset.explain;
      pop.classList.remove("hidden");
      // Next to the word: below it, or above when there is no room before the bottom of the screen or the listening bar.
      const page = host.getBoundingClientRect(), w0 = btn.getClientRects()[0] || btn.getBoundingClientRect();
      const bar = document.querySelector(".pmini:not(.hidden)")?.getBoundingClientRect();
      const floor = Math.min(page.bottom, bar && bar.height && bar.top < page.bottom ? bar.top : page.bottom) - 8;
      const width = Math.min(page.width - 24, 360);
      const mid = w0.left + w0.width / 2;
      const left = Math.max(page.left + 12, Math.min(mid - width / 2, page.right - 12 - width));
      pop.style.width = `${width}px`;
      pop.style.left = `${Math.round(left - page.left)}px`;
      pop.style.setProperty("--arrow", `${Math.round(Math.max(18, Math.min(width - 18, mid - left)))}px`);
      const h = pop.offsetHeight, below = w0.bottom + 10;
      const above = below + h > floor && w0.top - 10 - h > page.top + 8;
      pop.classList.toggle("is-above", above);
      pop.style.top = `${Math.round((above ? w0.top - 10 - h : below) - page.top)}px`;
      host.querySelectorAll(".term.is-on").forEach(x => x.classList.remove("is-on"));
      btn.classList.add("is-on");
    };
    host.addEventListener("click", e => {
      const btn = e.target.closest(".term");
      if (btn) { e.preventDefault(); e.stopPropagation(); btn.classList.contains("is-on") ? hide() : show(btn); return; }
      if (!e.target.closest(".term-pop") || e.target.closest(".term-pop__x")) hide();
    }, true);
    host.addEventListener("scroll", hide, { capture: true, passive: true });
    return hide;
  }

  window.SignalTerms = { mark, bind, hide: host => host?.querySelector(".term-pop")?.classList.add("hidden") };
})();
