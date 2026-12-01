/* Signal · Saved page: events, articles and videos in one place.
 *
 * script.js still renders saved events (calendar, clash card, grouping). This file adds the switch at the top
 * (Events · Articles · Videos, with counts) and, for articles and videos, a list newest-saved first, using the
 * same cards as their own tabs. Tapping one opens it in its own tab; back returns here.
 * Saved items live on this device (saved-store.js).
 */
(() => {
  "use strict";

  const screen = document.querySelector(".screen--saved");
  const kinds = document.getElementById("saved-kinds");
  const host = document.getElementById("saved-media");
  if (!screen || !kinds || !host || !window.SignalStore) return;

  const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const KINDS = [["events", "Events"], ["articles", "Articles"], ["videos", "Videos"]];
  let kind = "events";

  const count = k => window.SignalStore.list(k).length;
  function renderKinds() {
    kinds.innerHTML = KINDS.map(([id, label]) => `<button class="chip${kind === id ? " is-selected" : ""}" data-saved-kind="${id}" role="tab" aria-selected="${kind === id}">
      <span class="chip__check" aria-hidden="true"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12l5 5L20 7"/></svg></span>
      <span class="chip__label">${label} · ${count(id)}</span></button>`).join("");
  }

  const mmss = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  const BOOKMARK = `<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3h12v18l-6-3-6 3V3z"/></svg>`;
  function videoCard(v, id) {
    const src = v.youtube ? ["YouTube", "src-vid-yt"] : v.bvid ? ["B 站", "src-vid-bili"] : ["视频", "src-art-other"];
    return `<article class="event-card art-card" data-saved-video="${esc(id)}">
      <span class="event-card__thumb ${src[1]}">${src[0]}</span>
      <div class="event-card__body">
        <h3 class="event-card__title">${esc(v.title)}</h3>
        <div class="event-card__meta"><span>${esc(v.publisher)}</span>${v.duration_s ? `<span class="dot"></span><span>${mmss(v.duration_s)}</span>` : ""}</div>
      </div>
      <button class="event-card__save is-saved" data-saved-unsave="${esc(id)}" aria-label="取消收藏" aria-pressed="true">${BOOKMARK}</button>
    </article>`;
  }

  async function renderMedia() {
    if (kind === "events") { host.innerHTML = ""; return; }
    const saved = window.SignalStore.list(kind);
    if (!saved.length) {
      host.innerHTML = `<div class="empty"><p>${kind === "articles" ? "还没有收藏文章。在文章列表或文章页点书签收藏。" : "还没有收藏视频。在视频标题下面那一行点书签收藏。"}</p></div>`;
      return;
    }
    if (kind === "articles") {
      const all = await window.SignalArticles.all();
      const byId = new Map(all.map(a => [window.SignalIds.article(a), a]));
      host.innerHTML = saved.map(s => byId.get(s.id)).filter(Boolean)
        .map(a => window.SignalArticles.cardHtml(a, esc(window.SignalIds.article(a)))).join("")
        || `<div class="empty"><p>收藏的文章已经不在本周的内容里了。</p></div>`;
    } else {
      const all = await window.SignalVideos.all();
      const byId = new Map(all.map(v => [window.SignalIds.video(v), v]));
      host.innerHTML = saved.filter(s => byId.has(s.id)).map(s => videoCard(byId.get(s.id), s.id)).join("")
        || `<div class="empty"><p>收藏的视频已经不在本周的内容里了。</p></div>`;
    }
  }

  function render() {
    screen.classList.toggle("is-media", kind !== "events");
    renderKinds();
    renderMedia();
  }

  screen.addEventListener("click", e => {
    const k = e.target.closest("[data-saved-kind]");
    if (k) { kind = k.dataset.savedKind; render(); return; }
    const un = e.target.closest("[data-art-save], [data-saved-unsave]");
    if (un && host.contains(un)) {
      e.stopPropagation();
      window.SignalStore.toggle(kind, un.dataset.artSave || un.dataset.savedUnsave);
      return;
    }
    const art = e.target.closest("[data-saved-art]");
    if (art) { e.stopPropagation(); window.SignalArticles.open(art.dataset.savedArt); return; }
    const vid = e.target.closest("[data-saved-video]");
    if (vid) { e.stopPropagation(); window.SignalVideos.open(vid.dataset.savedVideo); }
  }, true);

  window.SignalStore.subscribe(() => { if (screen.classList.contains("is-active")) render(); else renderKinds(); });
  new MutationObserver(() => { if (screen.classList.contains("is-active")) render(); })
    .observe(screen, { attributes: true, attributeFilter: ["class"] });
  renderKinds();
})();
