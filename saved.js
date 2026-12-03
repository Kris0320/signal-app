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
  // 分析 (owner, 2026-12-03): articles the reader had Signal analyse (paste a link), kept on this device.
  const KINDS = [["articles", "文章"], ["videos", "视频"], ["events", "活动"], ["analyses", "分析"]];
  let kind = "articles";

  const count = k => (k === "analyses" ? (window.SignalArticles?.recent?.() || []).length : window.SignalStore.list(k).length);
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
    // Same row layout as before; only the picture is real now.
    const pic = v.youtube ? `https://i.ytimg.com/vi/${esc(v.youtube)}/mqdefault.jpg` : v.bvid ? VIDEO_LOGO.bili : "";
    const label = v.youtube ? "YouTube" : v.bvid ? "B 站" : "视频";
    const thumbHtml = pic
      ? `<span class="event-card__thumb event-card__thumb--img${v.bvid ? " art-thumb--logo" : ""}"><img src="${pic}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="const t=this.parentElement;t.className='event-card__thumb src-art-other';t.textContent='${label}'"></span>`
      : `<span class="event-card__thumb src-art-other">${label}</span>`;
    return `<article class="event-card art-card" data-saved-video="${esc(id)}">
      ${thumbHtml}
      <div class="event-card__body">
        <h3 class="event-card__title">${esc(v.title)}</h3>
        <div class="event-card__meta"><span>${esc(v.publisher)}</span>${v.duration_s ? `<span class="dot"></span><span>${mmss(v.duration_s)}</span>` : ""}</div>
      </div>
      <button class="event-card__save is-saved" data-saved-unsave="${esc(id)}" aria-label="取消收藏" aria-pressed="true">${BOOKMARK}</button>
    </article>`;
  }

  function analysisRow(c) {
    const when = c.made ? new Date(c.made).toLocaleDateString("zh-CN", { month: "long", day: "numeric" }) : "";
    return `<article class="event-card art-card saved-analysis" data-saved-analysis="${esc(c.url)}">
      <span class="event-card__thumb saved-analysis__mark">AI</span>
      <div class="event-card__body">
        <h3 class="event-card__title">${esc(c.title)}</h3>
        <div class="event-card__meta"><span>${esc(c.platform || "")}</span>${when ? `<span class="dot"></span><span>${esc(when)}分析</span>` : ""}</div>
      </div>
      <button class="event-card__save" data-analysis-drop="${esc(c.url)}" aria-label="删除这篇分析"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
    </article>`;
  }

  async function renderMedia() {
    if (kind === "events") { host.innerHTML = ""; return; }
    if (kind === "analyses") {
      const l = window.SignalArticles?.recent?.() || [];
      host.innerHTML = l.length ? l.map(analysisRow).join("")
        : `<div class="empty"><p>还没有分析过文章。在文章页顶部点链接图标，粘贴任意一篇文章的链接试试。</p></div>`;
      return;
    }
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
    const drop = e.target.closest("[data-analysis-drop]");
    if (drop) { e.stopPropagation(); window.SignalArticles.dropRecent(drop.dataset.analysisDrop); return; }
    const an = e.target.closest("[data-saved-analysis]");
    if (an) { e.stopPropagation(); window.SignalArticles.openRecent(an.dataset.savedAnalysis); return; }
    const art = e.target.closest("[data-saved-art]");
    if (art) { e.stopPropagation(); window.SignalArticles.open(art.dataset.savedArt); return; }
    const vid = e.target.closest("[data-saved-video]");
    if (vid) { e.stopPropagation(); window.SignalVideos.open(vid.dataset.savedVideo); }
  }, true);

  window.SignalStore.subscribe(() => { if (screen.classList.contains("is-active")) render(); else renderKinds(); });
  addEventListener("signal:adhoc", () => { if (screen.classList.contains("is-active")) render(); else renderKinds(); });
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
