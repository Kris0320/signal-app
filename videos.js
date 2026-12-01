/* Signal · Videos tab (PRD §6.3, docs/plan-videos-tab.md).
 *
 * One video per screen, like a short-video feed: title and meta, the video, a segmented timeline built from the
 * evidence card's timestamps, and the evidence itself under it (guide summary first), scrolling on its own.
 * Articles (PRD §6.4) have their own tab, a plain list: people read articles in the original, so each entry leads
 * with "读原文" and keeps the evidence one tap away; each fact links to its sentence ({a:phrase} → text fragment).
 * Kept apart from script.js so the events app is untouched: script.js already switches any section.screen by its
 * data-screen and any .nav-btn by its data-nav. Data format: docs/plan-videos-tab.md §5.
 */
(() => {
  "use strict";

  const screen = document.querySelector(".screen--videos");
  if (!screen) return;

  const $ = sel => screen.querySelector(sel);
  const $$ = sel => [...screen.querySelectorAll(sel)];
  const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const feed = $("#videos-feed");

  // iOS never autoplays Bilibili's embed and a page cannot tap inside another site's player, so on iOS there is no
  // shield over the video: the viewer's one tap lands on the player's own play button (swipes work on the text).
  const IOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const LAND = matchMedia("(orientation: landscape) and (max-height: 520px)");

  // ----------------------------------------------------------
  // Data: the git-ignored local export on a developer's machine, else the public sample.
  // ----------------------------------------------------------
  let data = null;
  async function load() {
    const local = /^(localhost|127\.|192\.168\.|10\.|\[::1\])/.test(location.hostname);
    for (const url of [...(local ? ["data/videos.local.json"] : []), "data/videos.sample.json"]) {
      try {
        const res = await fetch(url, { cache: "no-cache" });
        if (res.ok) return await res.json();
      } catch { /* try the next one */ }
    }
    return { sample: true, videos: [] };
  }

  // ----------------------------------------------------------
  // Formatting
  // ----------------------------------------------------------
  const mmss = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  function monthsAgo(iso, today = new Date()) {  // PRD §6.2: whole months, counted on the display day
    const [y, m, d] = iso.split("-").map(Number);
    let months = (today.getFullYear() - y) * 12 + (today.getMonth() + 1 - m);
    if (today.getDate() < d) months -= 1;
    return months;
  }
  const agoText = n => (n < 1 ? "不到 1 个月前" : `${n} 个月前`);
  const viewsText = v => (v == null ? "" : v >= 10000 ? `${+(v / 10000).toFixed(1)}万播放` : `${v}播放`);
  const OLD_NOTICE = "发布已超过 12 个月，里面的数据和产品情况可能已经变化。";

  // Inline marks in card text: {t:seconds} → tappable time, {a:phrase} → link to that sentence in the original
  // article, [term] → corrected word (kept as is), **bold**. A link that cannot find the sentence (some sites, and
  // WeChat articles opened inside WeChat) still opens the article; the "§section" next to it says where to look.
  const fragment = (url, phrase) => `${url}#:~:text=${encodeURIComponent(phrase).replace(/-/g, "%2D")}`;
  const rich = (s, v) => String(s ?? "").split(/(\{a:[^}]*\})/).map(part => {
    const a = part.match(/^\{a:([^}]*)\}$/);
    if (a) return v?.url ? `<a class="vsrc" href="${esc(fragment(v.url, a[1]))}" target="_blank" rel="noopener">原文↗</a>` : "";
    return esc(part)
      .replace(/\*\*(.+?)\*\*/g, "<b>$1</b>")
      .replace(/\{t:(\d+)\}/g, (_, t) => `<button class="vts" data-t="${t}">${mmss(+t)}</button>`);
  }).join("");
  // Plain label for the timeline tip: no time marks, no empty brackets left behind.
  const plain = s => s.replace(/（约?\s*(\{t:\d+\}[–、\s]*)+）/g, "").replace(/约?\s*\{t:\d+\}[–、\s]*/g, "").replace(/\*\*/g, "").trim();

  // ----------------------------------------------------------
  // Timeline: every timestamp on the card starts a segment, coloured by the field it comes from.
  // ----------------------------------------------------------
  const PRIORITY = ["promo", "source", "quote", "content"];
  function markers(v) {
    const out = [];
    const add = (text, cat) => {
      const label = plain(text);
      for (const m of text.matchAll(/\{t:(\d+)\}/g)) out.push({ t: +m[1], cat, label: label.length > 46 ? label.slice(0, 46) + "…" : label });
    };
    (v.content || []).forEach(e => add(typeof e === "string" ? e : e.p, "content"));
    (v.quotes || []).forEach(q => add(q, "quote"));
    (v.promotion || []).forEach(p => add(p.text, p.kind === "promo" ? "promo" : "quote"));  // a "no ads" claim is a quote
    (v.provenance?.detail || []).forEach(d => add(d, "source"));
    return out;
  }
  function clusters(v) {  // starts closer than 5% of the bar merge, so every segment stays tappable on a phone
    const out = [];
    for (const m of markers(v).sort((a, b) => a.t - b.t)) {
      const last = out[out.length - 1];
      if (last && (m.t - last.t) / v.duration_s < 0.05) {
        if (!last.labels.includes(m.label)) last.labels.push(m.label);
        if (PRIORITY.indexOf(m.cat) < PRIORITY.indexOf(last.cat)) last.cat = m.cat;
      } else out.push({ t: m.t, cat: m.cat, labels: [m.label] });
    }
    return out;
  }

  // ----------------------------------------------------------
  // Render one screen per video
  // ----------------------------------------------------------
  function item(v, i) {
    const cl = (v._cl = v.duration_s ? clusters(v) : []);
    const pct = x => Math.min(100, (x / v.duration_s) * 100).toFixed(2);
    const segs = (cl.length && cl[0].t > 0 ? [`<span class="vseg vseg--empty" style="left:0;width:calc(${pct(cl[0].t)}% - 2px)"></span>`] : [])
      .concat(cl.map((c, k) => {
        const end = k + 1 < cl.length ? cl[k + 1].t : v.duration_s;
        return `<button class="vseg${c.cat === "promo" ? " vseg--promo" : ""}" data-k="${k}" style="left:${pct(c.t)}%;width:calc(${pct(end - c.t)}% - 2px)" aria-label="${esc(mmss(c.t))} ${esc(c.labels.join(" / "))}"></button>`;
      }));
    const promo = (v.promotion || []).filter(p => p.kind === "promo").length;
    const noAds = (v.promotion || []).some(p => p.kind === "no_ads");
    const chip = promo ? `<button class="vchip" data-to-promo>推广 ${promo}</button>`
      : noAds ? `<button class="vchip vchip--quiet" data-to-promo>UP 主说无广</button>` : "";
    const months = v.published ? monthsAgo(v.published) : null;
    const video = v.bvid
      ? `<div class="vvideo" data-play><div class="vplay">▶</div><span>点击播放视频</span></div>${IOS ? "" : `<div class="vshield"></div>`}`
      : `<div class="vvideo"><span>示例条目，没有视频</span></div>`;
    return `<article class="vitem" data-i="${i}">
      <div class="vhead">
        ${i === 0 && data.sample ? `<p class="vsample">示例数据，只用来展示界面</p>` : ""}
        <h2 class="vtitle">${esc(v.title)}</h2>
        <div class="vmeta"><span class="vmeta__who">${esc(v.publisher)}</span><span class="vmeta__rest">· ${v.duration_s ? mmss(v.duration_s) : ""} · ${esc(viewsText(v.views))}${months != null ? ` · ${agoText(months)}` : ""}</span>${chip}</div>
        ${months != null && months > 12 ? `<div class="vold">${OLD_NOTICE}</div>` : ""}
      </div>
      <div class="vwrap">${video}<div class="vtip hidden"></div></div>
      <div class="vtl"><div class="vtl__in">${segs.join("")}</div></div>
      <div class="vpanel">${evidenceHtml(v, i === data.videos.length - 1)}</div>
    </article>`;
  }

  function render() {
    renderArticles();
    const vids = data.videos || [];
    if (!vids.length) {
      feed.innerHTML = `<p class="vempty">这周还没有精选视频。</p>`;
      return;
    }
    feed.innerHTML = vids.map(item).join("");
    bind();
    current = -1;
    settle();
  }

  // ----------------------------------------------------------
  // Playback. Another site's player cannot be told to seek, so a jump loads a new player at that time.
  // ----------------------------------------------------------
  const itemEl = i => feed.children[i];
  const videoOf = i => data.videos[i];
  function stopAll(except = -1) {
    $$(".vitem").forEach((el, i) => {
      if (i === except) return;
      const box = el.querySelector("[data-play]");
      if (box && box.querySelector("iframe")) box.innerHTML = `<div class="vplay">▶</div><span>点击播放视频</span>`;
    });
  }
  function playAt(i, t = 0) {
    const v = videoOf(i);
    const box = itemEl(i).querySelector("[data-play]");
    if (!v.bvid || !box) return;
    stopAll(i);
    box.innerHTML = `<iframe allow="autoplay; fullscreen" allowfullscreen src="https://player.bilibili.com/player.html?bvid=${encodeURIComponent(v.bvid)}&t=${t}&autoplay=1&danmaku=0"></iframe>`;
    if (+t > 0) {  // cover the player's loading screen with where we are going
      const note = document.createElement("div");
      note.className = "vjump";
      note.textContent = `正在跳到 ${mmss(+t)}…`;
      box.appendChild(note);
      box.querySelector("iframe").onload = () => setTimeout(() => note.remove(), 900);
    }
  }

  // ----------------------------------------------------------
  // Which screen is on: settle after scrolling stops, then autoplay it.
  // ----------------------------------------------------------
  let current = -1, settleTimer;
  function settle() {
    if (tab !== "feed" || LAND.matches || !screen.classList.contains("is-active") || !data?.videos?.length) return;
    const i = Math.max(0, Math.min(data.videos.length - 1, Math.round(feed.scrollTop / feed.clientHeight)));
    $("#videos-count").textContent = `${i + 1}/${data.videos.length}`;
    if (i === current) return;
    current = i;
    $$(".vitem").forEach((el, k) => el.classList.toggle("is-current", k === i));
    $$(".vshield").forEach(s => s.classList.remove("hidden"));
    stopAll(i);
    if (!itemEl(i).querySelector("iframe")) playAt(i, 0);
  }
  feed.addEventListener("scroll", () => { clearTimeout(settleTimer); settleTimer = setTimeout(settle, 140); });
  LAND.addEventListener("change", () => {
    if (!LAND.matches && current >= 0) requestAnimationFrame(() => { feed.scrollTop = current * feed.clientHeight; });
  });

  // Desktop: one wheel gesture or arrow key = one video (a trackpad flick sends a burst; page once per burst).
  const go = d => {
    const i = Math.max(0, Math.min(data.videos.length - 1, current + d));
    feed.scrollTo({ top: i * feed.clientHeight, behavior: "smooth" });
  };
  let lastWheel = 0;
  feed.addEventListener("wheel", e => {
    if (!data?.videos?.length) return;
    const panel = e.target.closest?.(".vpanel");
    if (panel) {  // read the evidence first; page only once it cannot scroll further that way
      const room = e.deltaY > 0 ? panel.scrollHeight - panel.clientHeight - panel.scrollTop : panel.scrollTop;
      if (room > 1) { lastWheel = Date.now(); return; }
    }
    e.preventDefault();
    const t = Date.now(), fresh = t - lastWheel > 250;
    lastWheel = t;
    if (fresh && Math.abs(e.deltaY) >= 4) go(e.deltaY > 0 ? 1 : -1);
  }, { passive: false });
  document.addEventListener("keydown", e => {
    if (!screen.classList.contains("is-active") || !data?.videos?.length) return;
    if (e.key === "ArrowDown") { e.preventDefault(); go(1); }
    if (e.key === "ArrowUp") { e.preventDefault(); go(-1); }
  });

  // ----------------------------------------------------------
  // Evidence, shown under the timeline without a tap (PRD §6.3). The guide summary comes first, then the fields
  // that decide whether a video is worth the time. The panel scrolls on its own. iOS does not hand a finished inner
  // scroll on to the snapping feed, so paging from the panel is done here: a swipe that starts with the panel at
  // its end (or start) turns to the next (or previous) video. Native chaining is off (overscroll-behavior) so the
  // two never add up.
  // ----------------------------------------------------------
  function evidenceHtml(v, last, noEnd = false) {
    const list = (title, items, ordered) => {
      if (!items?.length) return `<h3>${title}</h3><p class="vp__none">没有提到。</p>`;
      const rows = items.filter(e => typeof e === "string").map(e => `<li>${rich(e, v)}</li>`);
      const paras = items.filter(e => typeof e !== "string").map(e => `<p>${rich(e.p, v)}</p>`);
      const tag = ordered ? "ol" : "ul";
      return `<h3>${title}</h3>${rows.length ? `<${tag}>${rows.join("")}</${tag}>` : ""}${paras.join("")}`;
    };
    const months = v.published ? monthsAgo(v.published) : null;
    const promos = v.promotion || [];
    const art = v.kind === "article";
    return `<div class="vp__type">${esc(v.type || "")}<span>AI 建议的类型</span></div>
      <div class="vp__summary">${(v.summary || []).map(s => esc(s.text)).join("")}</div>
      <h3 data-anchor="promo">推广信息</h3>${promos.length ? `<ul>${promos.map(p => `<li>${rich(p.text, v)}</li>`).join("")}</ul>` : `<p class="vp__none">${art ? "原文里没有推广信息。" : "文字稿和简介里没有推广信息。"}</p>`}
      ${list("具体内容", v.content, true)}
      ${list("关键原话", v.quotes, false)}
      <h3>出处 <span class="vp__ai">AI 判断</span></h3><p><b>${esc(v.provenance?.value || "")}</b>${(v.provenance?.detail || []).map(d => `。${rich(d, v)}`).join("")}</p>
      <h3>适合谁 <span class="vp__ai">AI 建议</span></h3><p>${(v.audience || []).map(a => rich(a, v)).join("")}</p>
      ${list("提到的工具", v.tools, false)}
      <div class="vp__foot">
        ${(v.notes || []).map(n => `<p>${rich(n, v)}</p>`).join("")}
        <p>${esc(v.publisher)}${art ? ` · ${esc(v.platform || "")}` : ""} · ${esc(v.published)}${months != null ? `（${agoText(months)}）` : ""}${v.bvid ? ` · <a href="https://www.bilibili.com/video/${encodeURIComponent(v.bvid)}" target="_blank" rel="noopener">原视频 ↗</a>` : ""}${art && v.url ? ` · <a href="${esc(v.url)}" target="_blank" rel="noopener">原文 ↗</a>` : ""}</p>
        <p>${art
          ? "点「原文↗」会打开原文，并尽量停在那一句。有的网站做不到，在微信里打开公众号文章时也会停在开头，这时按 § 后面的小节名找。"
          : "方括号 [ ] 里的词是按读音校对过的转写。时间轴上每一段从这里的一条内容开始，橙色是推广。"}</p>
      </div>
      ${noEnd ? "" : last ? `<div class="vp__end">已经是本周最后一条</div>` : `<button class="vp__end" data-next>继续上滑看下一条 ↑</button>`}`;
  }

  // ----------------------------------------------------------
  // Per-screen interactions
  // ----------------------------------------------------------
  function bind() {
    $$(".vitem").forEach((el, i) => {
      const v = videoOf(i);
      el.querySelector("[data-play]")?.addEventListener("click", e => {
        if (!e.currentTarget.querySelector("iframe")) playAt(i, 0);
      });
      el.querySelector(".vshield")?.addEventListener("click", e => e.currentTarget.classList.add("hidden"));
      el.querySelector(".vtitle").addEventListener("click", e => e.currentTarget.classList.toggle("is-open"));
      const panel = el.querySelector(".vpanel");
      el.querySelector("[data-to-promo]")?.addEventListener("click", () => {
        const h = panel.querySelector('[data-anchor="promo"]');
        if (h) panel.scrollTo({ top: h.offsetTop - panel.offsetTop - 8, behavior: "smooth" });
      });
      panel.querySelector("[data-next]")?.addEventListener("click", () => go(1));
      let startY = null, atEnd = false, atStart = false;
      panel.addEventListener("touchstart", e => {
        startY = e.touches[0].clientY;
        atEnd = panel.scrollTop + panel.clientHeight >= panel.scrollHeight - 2;
        atStart = panel.scrollTop <= 0;
      }, { passive: true });
      panel.addEventListener("touchend", e => {
        if (startY == null) return;
        const dy = startY - e.changedTouches[0].clientY;  // > 0: finger moved up
        startY = null;
        if (atEnd && dy > 50) go(1);
        else if (atStart && dy < -50) go(-1);
      }, { passive: true });
      panel.querySelectorAll(".vts").forEach(b => b.addEventListener("click", () => {
        panel.querySelectorAll(".vts.is-on").forEach(x => x.classList.remove("is-on"));
        b.classList.add("is-on");
        playAt(i, b.dataset.t);
      }));
      const tip = el.querySelector(".vtip");
      const show = seg => {
        const k = +seg.dataset.k, c = v._cl[k];
        const end = k + 1 < v._cl.length ? v._cl[k + 1].t : v.duration_s;
        el.querySelectorAll(".vseg").forEach(x => x.classList.toggle("is-active", x === seg));
        tip.innerHTML = `<button class="vtip__x" aria-label="关闭">✕</button><b>${mmss(c.t)}–${mmss(end)}</b><br>${c.labels.map(esc).join("<br>")}`;
        tip.classList.remove("hidden");
        tip.querySelector(".vtip__x").addEventListener("click", e => { e.stopPropagation(); tip.classList.add("hidden"); });
        return c.t;
      };
      el.querySelectorAll(".vseg[data-k]").forEach(seg => {
        seg.addEventListener("click", () => playAt(i, show(seg)));
        if (matchMedia("(hover: hover)").matches) seg.addEventListener("mouseenter", () => show(seg));  // desktop preview
      });
    });
  }

  // ----------------------------------------------------------
  // Articles tab: a list. "读原文" opens the original in a new tab, so this list is still where it was on return.
  // ----------------------------------------------------------
  const alist = $("#videos-articles");
  function renderArticles() {
    const arts = data.articles || [];
    $("#articles-count").textContent = arts.length || "";
    if (!arts.length) { alist.innerHTML = `<p class="vempty">这周还没有精选文章。</p>`; return; }
    alist.innerHTML = (data.sample ? `<p class="vsample">示例数据，只用来展示界面</p>` : "") + arts.map((v, i) => {
      const promo = (v.promotion || []).filter(p => p.kind === "promo").length;
      const months = v.published ? monthsAgo(v.published) : null;
      return `<article class="aitem">
        <h2 class="aitem__title">${esc(v.title)}</h2>
        <div class="aitem__meta">${esc(v.publisher)} · ${esc(v.platform || "")}${v.length ? ` · ${esc(v.length.split("，")[0])}` : ""}${months != null ? ` · ${agoText(months)}` : ""}${promo ? `<span class="vchip">推广 ${promo}</span>` : ""}</div>
        ${months != null && months > 12 ? `<div class="vold">${OLD_NOTICE}</div>` : ""}
        <p class="aitem__sum">${(v.summary || []).map(x => esc(x.text)).join("")}</p>
        <div class="aitem__act">
          ${v.url ? `<a class="aitem__read" href="${esc(v.url)}" target="_blank" rel="noopener">读原文 ↗</a>` : `<span class="aitem__read is-off">示例条目，没有原文</span>`}
          <button class="aitem__ev" data-ev="${i}" aria-expanded="false">看证据</button>
        </div>
        <div class="vpanel vpanel--inline hidden"></div>
      </article>`;
    }).join("");
    alist.querySelectorAll("[data-ev]").forEach(b => b.addEventListener("click", () => {
      const box = b.closest(".aitem").querySelector(".vpanel");
      if (!box.innerHTML) box.innerHTML = evidenceHtml(data.articles[+b.dataset.ev], false, true);  // built on first open
      const open = !box.classList.toggle("hidden");
      b.textContent = open ? "收起证据" : "看证据";
      b.setAttribute("aria-expanded", open);
    }));
  }

  let tab = "feed";
  $$("[data-vtab]").forEach(b => b.addEventListener("click", () => {
    if (b.dataset.vtab === tab) return;
    tab = b.dataset.vtab;
    $$("[data-vtab]").forEach(x => {
      x.classList.toggle("is-on", x === b);
      x.toggleAttribute("aria-current", x === b);
    });
    feed.classList.toggle("hidden", tab !== "feed");
    alist.classList.toggle("hidden", tab !== "articles");
    screen.classList.toggle("is-articles", tab === "articles");  // landscape full-screen video is for the feed only
    if (tab === "articles") stopAll();
    else {  // back to the same video, playing again
      const back = Math.max(0, current);
      requestAnimationFrame(() => { feed.scrollTop = back * feed.clientHeight; current = -1; settle(); });
    }
  }));

  // ----------------------------------------------------------
  // Header
  // ----------------------------------------------------------
  $("[data-videos-back]").addEventListener("click", () => {
    document.querySelector('.nav-btn[data-nav="feed"]')?.click();  // script.js handles the switch
  });
  const toast = $("#videos-toast");
  $$("[data-soon]").forEach(b => b.addEventListener("click", () => {
    toast.textContent = `「${b.dataset.soon}」还没开放`;
    toast.classList.remove("hidden");
    clearTimeout(toast._t);
    toast._t = setTimeout(() => toast.classList.add("hidden"), 1600);
  }));

  // Entering Videos loads data once and resumes; leaving stops the video.
  new MutationObserver(async () => {
    if (screen.classList.contains("is-active")) {
      if (!data) {
        data = await load();
        data.articles = (data.videos || []).filter(v => v.kind === "article");  // one exported list, two tabs
        data.videos = (data.videos || []).filter(v => v.kind !== "article");
        render();
        return;
      }
      if (tab === "articles") return;
      // Showing a snapping scroller again lets the browser re-snap it (it drifted one item); put it back exactly.
      const back = Math.max(0, current);
      requestAnimationFrame(() => { feed.scrollTop = back * feed.clientHeight; current = -1; settle(); });
    } else {
      if (data) stopAll();
    }
  }).observe(screen, { attributes: true, attributeFilter: ["class"] });
})();
