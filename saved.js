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
  const KINDS = [["articles", "文章"], ["videos", "视频"], ["events", "活动"]];  // same order as the bottom nav
  let kind = "articles";

  const count = k => window.SignalStore.list(k).length;
  function renderKinds() {
    // A tab bar, not chips: it switches what the page is about. The event grouping below stays chips-as-options.
    kinds.innerHTML = KINDS.map(([id, label]) => `<button class="saved-tab${kind === id ? " is-on" : ""}" data-saved-kind="${id}" role="tab" aria-selected="${kind === id}">
      ${label}<span class="saved-tab__n">${count(id)}</span></button>`).join("");
  }

  const mmss = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  const BOOKMARK = `<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3h12v18l-6-3-6 3V3z"/></svg>`;
  // Video rows follow the same image order: the video's own thumbnail (YouTube publishes one per video), then the
  // platform's icon (B 站 thumbnails need its API, which refuses scripted requests), then nothing.
  const VIDEO_LOGO = { bili: "https://www.bilibili.com/favicon.ico" };
  function videoCard(v, id) {
    const logo = v.bvid ? `<span class="art-row__thumb art-row__thumb--logo"><img src="${VIDEO_LOGO.bili}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.parentElement.remove()"></span>` : "";
    const thumb = v.youtube
      ? `<img class="art-row__thumb art-row__thumb--video" src="https://i.ytimg.com/vi/${esc(v.youtube)}/mqdefault.jpg" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">`
      : logo;
    const meta = [v.youtube ? "YouTube" : v.bvid ? "B 站" : "", v.publisher, v.duration_s ? mmss(v.duration_s) : ""].filter(Boolean).map(esc).join(" · ");
    return `<article class="art-row art-row--saved" data-saved-video="${esc(id)}">
      <div class="art-row__main">
        <h3 class="art-row__title">${esc(v.title)}</h3>
        <div class="art-row__meta"><span class="art-row__src">${meta}</span></div>
      </div>
      <div class="art-row__side">${thumb}<button class="art-fcard__save is-saved" data-saved-unsave="${esc(id)}" aria-label="取消收藏" aria-pressed="true">${BOOKMARK}</button></div>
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
    screen.classList.toggle("is-empty-events", count("events") === 0);  // no grouping or clash card for nothing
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
  // Entering Saved: if the current kind is empty but another has items, start on the first one that has some.
  let wasActive = false;
  new MutationObserver(() => {
    const active = screen.classList.contains("is-active");
    if (active && !wasActive && count(kind) === 0) kind = (KINDS.find(([id]) => count(id) > 0) || [kind])[0];
    wasActive = active;
    if (active) render();
  })
    .observe(screen, { attributes: true, attributeFilter: ["class"] });
  renderKinds();
})();
