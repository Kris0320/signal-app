/*
 * Term explanations (名词解释, owner, 2026-12-11), shared by the article page and the video cards.
 * - A card may list terms a reader may not know, each with one or two plain sentences written by AI. mark()
 *   underlines each term where the card first uses it; tapping it opens a small panel next to the word.
 * - Any word (owner, 2026-12-11): selecting a word or short phrase on a card shows 解释 under it; tapping that asks
 *   /api/explain, which explains it in the sentence around it.
 * Both are marked as AI background, not from the source, so they never mix with the evidence.
 */
(() => {
  const reEsc = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const SKIP = "a, button, .term, h3, .vsrc, .vts, blockquote, input, textarea";
  const NOTE = "AI 补充的背景知识，不来自原文";
  const readKey = () => { try { return localStorage.getItem("signal.readkey.v1") || ""; } catch { return ""; } };

  // Underline the first use of each term inside the given roots (in order: the first root gets first pick).
  // The roots also become places where any word can be selected and explained.
  function mark(roots, terms) {
    roots = [].concat(roots).filter(Boolean);
    roots.forEach(r => { r.dataset.explainable = "1"; });
    const list = (terms || []).filter(t => t && t.term && t.explain).sort((x, y) => y.term.length - x.term.length);
    if (!list.length) return;
    const left = new Map(list.map(t => [t.term.toLowerCase(), t]));
    // Latin terms must stand as whole words; Chinese ones match anywhere.
    const re = new RegExp(list.map(t => (/^\w/.test(t.term) ? `(?<![\\w])${reEsc(t.term)}(?![\\w])` : reEsc(t.term))).join("|"), "i");
    for (const root of roots) {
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

  const cache = new Map();   // "term|context" -> explanation, for this visit only

  // One panel per screen. `host` is the positioned screen element; scrolling anything inside it closes the panel.
  function bind(host) {
    if (!host || host.dataset.terms) return;
    host.dataset.terms = "1";
    host.insertAdjacentHTML("beforeend", `<div class="term-pop hidden" role="dialog" aria-live="polite"><div class="term-pop__head"><b></b><button type="button" class="term-pop__x" aria-label="关闭">×</button></div><p class="term-pop__text"></p><p class="term-pop__note">${NOTE}</p></div><button type="button" class="term-ask hidden">解释</button>`);
    const pop = host.querySelector(".term-pop"), ask = host.querySelector(".term-ask");
    let asking = 0;
    const hide = () => {
      pop.classList.add("hidden");
      host.querySelectorAll(".term.is-on").forEach(x => x.classList.remove("is-on"));
    };
    // Next to the word: below it, or above when there is no room before the bottom of the screen or the listening bar.
    const place = (el, w0) => {
      const page = host.getBoundingClientRect();
      const bar = document.querySelector(".pmini:not(.hidden)")?.getBoundingClientRect();
      const floor = Math.min(page.bottom, bar && bar.height && bar.top < page.bottom ? bar.top : page.bottom) - 8;
      const width = el === pop ? Math.min(page.width - 24, 360) : el.offsetWidth;
      const mid = w0.left + w0.width / 2;
      const left = Math.max(page.left + 12, Math.min(mid - width / 2, page.right - 12 - width));
      if (el === pop) pop.style.width = `${width}px`;
      el.style.left = `${Math.round(left - page.left)}px`;
      el.style.setProperty("--arrow", `${Math.round(Math.max(18, Math.min(width - 18, mid - left)))}px`);
      const h = el.offsetHeight, below = w0.bottom + 10;
      const above = below + h > floor && w0.top - 10 - h > page.top + 8;
      el.classList.toggle("is-above", above);
      el.style.top = `${Math.round((above ? w0.top - 10 - h : below) - page.top)}px`;
    };
    const fill = (title, text, waiting) => {
      pop.querySelector("b").textContent = title;
      const p = pop.querySelector(".term-pop__text");
      p.textContent = text;
      p.classList.toggle("is-waiting", !!waiting);
      pop.classList.remove("hidden");
    };
    const show = btn => {
      fill(btn.dataset.term, btn.dataset.explain);
      place(pop, btn.getClientRects()[0] || btn.getBoundingClientRect());
      host.querySelectorAll(".term.is-on").forEach(x => x.classList.remove("is-on"));
      btn.classList.add("is-on");
    };

    // Any word: the selection inside an explainable part of this screen, 1 to 40 characters on one line.
    const picked = () => {
      const sel = getSelection();
      if (!sel || sel.isCollapsed || !sel.rangeCount) return null;
      const range = sel.getRangeAt(0);
      const node = range.commonAncestorContainer.nodeType === 1 ? range.commonAncestorContainer : range.commonAncestorContainer.parentElement;
      if (!node || !host.contains(node) || !node.closest("[data-explainable]") || node.closest(".term-pop")) return null;
      const term = sel.toString().replace(/\s+/g, " ").trim();
      if (!term || term.length > 40 || /\n/.test(sel.toString().trim())) return null;
      const block = node.closest("li, p, .vlede") || node.closest("[data-explainable]");
      const whole = (block.textContent || "").replace(/\s+/g, " ");
      const at = Math.max(0, whole.indexOf(term));
      const context = whole.slice(Math.max(0, at - 180), at + term.length + 180).trim();
      const rects = range.getClientRects();
      return { term, context, rect: rects[rects.length - 1] || range.getBoundingClientRect() };
    };
    let selTimer = 0, sel = null;
    document.addEventListener("selectionchange", () => {
      clearTimeout(selTimer);
      selTimer = setTimeout(() => {
        sel = host.offsetParent ? picked() : null;   // only while this screen is showing
        if (!sel) { ask.classList.add("hidden"); return; }
        ask.classList.remove("hidden");
        place(ask, sel.rect);
      }, 220);
    });
    // pointerdown, so the selection is still there when the button is pressed.
    ask.addEventListener("pointerdown", async e => {
      e.preventDefault();
      if (!sel) return;
      const { term, context, rect } = sel, key = `${term}|${context}`, n = ++asking;
      ask.classList.add("hidden");
      getSelection()?.removeAllRanges();
      host.querySelectorAll(".term.is-on").forEach(x => x.classList.remove("is-on"));
      if (cache.has(key)) { fill(term, cache.get(key)); place(pop, rect); return; }
      fill(term, "正在解释…", true);
      place(pop, rect);
      let text;
      try {
        const r = await fetch("/api/explain", {
          method: "POST",
          headers: { "Content-Type": "application/json", ...(readKey() ? { "X-Signal-Key": readKey() } : {}) },
          body: JSON.stringify({ term, context }),
        });
        const j = await r.json().catch(() => ({}));
        text = r.ok && j.explain ? j.explain : (j.error || "暂时解释不了，请稍后再试");
        if (r.ok && j.explain) cache.set(key, j.explain);
      } catch { text = "网络不通，暂时解释不了"; }
      if (n !== asking || pop.classList.contains("hidden")) return;   // closed, or another word asked since
      fill(term, text);
      place(pop, rect);
    });

    host.addEventListener("click", e => {
      if (e.target.closest(".term-ask")) return;
      const btn = e.target.closest(".term");
      if (btn) { e.preventDefault(); e.stopPropagation(); btn.classList.contains("is-on") ? hide() : show(btn); return; }
      if (!e.target.closest(".term-pop") || e.target.closest(".term-pop__x")) hide();
    }, true);
    host.addEventListener("scroll", () => { hide(); ask.classList.add("hidden"); }, { capture: true, passive: true });
    return hide;
  }

  window.SignalTerms = {
    mark, bind,
    hide: host => { host?.querySelector(".term-pop")?.classList.add("hidden"); host?.querySelector(".term-ask")?.classList.add("hidden"); },
  };
})();
