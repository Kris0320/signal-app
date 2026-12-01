/* Signal · Articles tab (PRD §6.4).
 *
 * Laid out like Discover: a list of cards, a filter row, and a detail page with one main button. People read
 * articles in the original, so the detail page leads with "读原文" and the evidence card sits under the summary.
 * No images from the articles: the thumbnail is a platform tile, like an event without a picture.
 * Data: the same file as Videos (items with kind: "article"); the evidence layout comes from videos.js.
 * script.js switches screens by data-screen / data-nav, so this file only renders and handles its own clicks.
 */
(() => {
  "use strict";

  const list = document.querySelector(".screen--articles");
  const detail = document.querySelector(".screen--article");
  if (!list || !detail) return;

  const $ = sel => document.querySelector(sel);
  const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  // Platform tiles reuse the source palette of the event cards.
  const PLATFORMS = {
    "微信公众号": { short: "公众号", cls: "src-art-wx" },
    "掘金": { short: "掘金", cls: "src-art-jj" },
    "少数派": { short: "少数派", cls: "src-art-sp" },
  };
  const platform = name => PLATFORMS[name] || { short: (name || "文章").slice(0, 3), cls: "src-art-other" };

  function monthsAgo(iso, today = new Date()) {  // PRD §6.2: whole months, counted on the display day
    const [y, m, d] = iso.split("-").map(Number);
    let months = (today.getFullYear() - y) * 12 + (today.getMonth() + 1 - m);
    if (today.getDate() < d) months -= 1;
    return months;
  }
  const agoText = n => (n < 1 ? "不到 1 个月前" : `${n} 个月前`);
  const OLD_NOTICE = "发布已超过 12 个月，里面的数据和产品情况可能已经变化。";
  const promoCount = a => (a.promotion || []).filter(p => p.kind === "promo").length;

  // Same data file as Videos: the git-ignored local export on a developer's machine, else the public sample.
  let data = null, filter = "all";
  async function load() {
    const local = /^(localhost|127\.|192\.168\.|10\.|\[::1\])/.test(location.hostname);
    for (const url of [...(local ? ["data/videos.local.json"] : []), "data/videos.sample.json"]) {
      try {
        const res = await fetch(url, { cache: "no-cache" });
        if (res.ok) {
          const json = await res.json();
          return { sample: json.sample, articles: (json.videos || []).filter(v => v.kind === "article") };
        }
      } catch { /* try the next one */ }
    }
    return { sample: true, articles: [] };
  }

  // ----------------------------------------------------------
  // List
  // ----------------------------------------------------------
  function chip(id, label, on) {
    return `<button class="chip${on ? " is-selected" : ""}" data-art-chip="${esc(id)}" role="tab" aria-selected="${on}">
      <span class="chip__check" aria-hidden="true"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12l5 5L20 7"/></svg></span>
      <span class="chip__label">${esc(label)}</span>
    </button>`;
  }

  function card(a, i) {
    const p = platform(a.platform);
    const promo = promoCount(a);
    return `<article class="event-card art-card" data-art="${i}">
      <span class="event-card__thumb ${p.cls}">${esc(p.short)}</span>
      <div class="event-card__body">
        <h3 class="event-card__title">${esc(a.title)}</h3>
        <div class="event-card__meta">
          <span>${esc(a.publisher)}</span>
          ${a.published ? `<span class="dot"></span><span>${agoText(monthsAgo(a.published))}</span>` : ""}
          ${a.length ? `<span class="dot"></span><span>${esc(a.length.split("，")[0])}</span>` : ""}
          ${promo ? `<span class="dot"></span><span class="art-promo">推广 ${promo}</span>` : ""}
        </div>
      </div>
    </article>`;
  }

  function renderList() {
    const arts = data.articles;
    const names = [...new Set(arts.map(a => a.platform).filter(Boolean))];
    $("#articles-chips").innerHTML = chip("all", "全部", filter === "all") + names.map(n => chip(n, platform(n).short, filter === n)).join("");
    const shown = arts.map((a, i) => [a, i]).filter(([a]) => filter === "all" || a.platform === filter);
    $("#articles-list").innerHTML = shown.map(([a, i]) => card(a, i)).join("");
    $("#articles-empty").classList.toggle("hidden", shown.length > 0);
    $("#articles-sample").classList.toggle("hidden", !data.sample);
  }

  // ----------------------------------------------------------
  // Detail, laid out like an event's detail page
  // ----------------------------------------------------------
  function openArticle(i) {
    const a = data.articles[i];
    if (!a) return;
    const p = platform(a.platform);
    const media = $("#article-media");
    media.className = `detail-media detail-media--source ${p.cls}`;
    media.textContent = p.short;
    $("#article-title").textContent = a.title;
    const promo = promoCount(a);
    $("#article-tags").innerHTML = [
      `<span class="tag tag--source ${p.cls}">${esc(a.platform || "文章")}</span>`,
      promo ? `<span class="tag art-tag--promo">推广 ${promo}</span>` : "",
    ].join("");
    $("#article-who").textContent = a.publisher || "";
    $("#article-platform").textContent = a.platform || "";
    const months = a.published ? monthsAgo(a.published) : null;
    $("#article-date").textContent = a.published ? `${a.published} 发布` : "";
    $("#article-length").textContent = [months != null ? agoText(months) : "", a.length || ""].filter(Boolean).join(" · ");
    const old = $("#article-old");
    old.textContent = OLD_NOTICE;
    old.classList.toggle("hidden", !(months > 12));
    $("#article-summary").textContent = (a.summary || []).map(s => s.text).join("");
    $("#article-evidence").innerHTML = window.SignalEvidence ? window.SignalEvidence.evidenceHtml(a) : "";
    const open = $("#article-open");
    if (a.url) {
      open.href = a.url;
      open.classList.remove("is-off");
      open.querySelector("span").textContent = "读原文";
    } else {
      open.removeAttribute("href");
      open.classList.add("is-off");
      open.querySelector("span").textContent = "示例条目，没有原文";
    }
    $("#article-scroll").scrollTop = 0;
    showScreen("article");
  }

  // script.js owns screen switching; a nav button click is the public way in.
  const showScreen = name => {
    if (name === "articles") document.querySelector('.nav-btn[data-nav="articles"]')?.click();
    else {
      document.querySelectorAll(".screen").forEach(el => el.classList.toggle("is-active", el.dataset.screen === name));
      document.getElementById("bottom-nav").style.display = "none";
    }
  };

  // ----------------------------------------------------------
  // Clicks
  // ----------------------------------------------------------
  let listTop = 0;  // where the list was, so coming back from an article lands on the same card
  list.addEventListener("click", e => {
    const c = e.target.closest("[data-art-chip]");
    if (c) { e.stopPropagation(); filter = c.dataset.artChip; renderList(); return; }
    const a = e.target.closest("[data-art]");
    if (a) { e.stopPropagation(); listTop = $("#articles-scroll").scrollTop; openArticle(+a.dataset.art); return; }
    if (e.target.closest("[data-art-soon]")) toast("搜索还没开放");
  }, true);
  detail.querySelector("[data-art-back]").addEventListener("click", () => {
    showScreen("articles");
    requestAnimationFrame(() => { $("#articles-scroll").scrollTop = listTop; });
  });

  function toast(text) {  // same behaviour as script.js's showToast
    const t = document.getElementById("toast");
    if (!t) return;
    t.textContent = text;
    t.classList.remove("hidden");
    requestAnimationFrame(() => t.classList.add("is-visible"));
    clearTimeout(t._art);
    t._art = setTimeout(() => {
      t.classList.remove("is-visible");
      setTimeout(() => t.classList.add("hidden"), 220);
    }, 1800);
  }

  // Entering the tab loads the data once.
  new MutationObserver(async () => {
    if (list.classList.contains("is-active") && !data) {
      data = await load();
      renderList();
    }
  }).observe(list, { attributes: true, attributeFilter: ["class"] });
})();
