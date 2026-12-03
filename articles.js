/* Signal · Articles tab (PRD §6.4).
 *
 * Laid out like Discover: a list of cards, a filter row, and a detail page with one main button. People read
 * articles in the original, so the detail page leads with "读原文" and the evidence card sits under the summary.
 * No images from the articles: the thumbnail is a tile, like an event without a picture.
 * The top of the detail page depends on the format (PRD §6.4): a post shows the post itself (X's official embed),
 * a blog or article shows nothing there, and a podcast shows an audio player with a segmented timeline whose
 * segments, like the times in the evidence, start playback at that point.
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
  const FORMAT_TILES = { post: { short: "帖子", cls: "src-art-post" }, blog: { short: "长文", cls: "src-art-blog" }  /* not 博客: it reads and sounds like 播客 */, podcast: { short: "播客", cls: "src-art-pod" } };
  const tile = a => FORMAT_TILES[a.format] || platform(a.platform);
  const FILTERS = [["all", "全部"], ["post", "帖子"], ["blog", "长文"], ["podcast", "播客"], ["article", "中文文章"]];
  const OPEN_LABEL = { post: "在 X 上看原帖", podcast: "去节目页", blog: "读原文", article: "读原文" };
  const mmss = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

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
  let data = null, filter = "all", current = null, returnTo = null;
  async function load() {
    const local = /^(localhost|127\.|192\.168\.|10\.|\[::1\])/.test(location.hostname);
    for (const url of [...(local ? ["data/videos.local.json"] : []), "data/videos.published.json", "data/videos.sample.json"]) {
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

  const idOf = a => window.SignalIds.article(a);
  const isSaved = a => !!window.SignalStore?.has("articles", idOf(a));
  const BOOKMARK = saved => `<svg viewBox="0 0 24 24" width="22" height="22" fill="${saved ? "currentColor" : "none"}" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3h12v18l-6-3-6 3V3z"/></svg>`;

  // The Articles list: one guide card per item (owner's choice, 2026-12-01). The Chinese guide summary is the
  // point: a Chinese reader sees what it is about without first reading an English title. No images (rule).
  // Two card types, after WeChat's subscription feed (owner's call, 2026-12-02):
  // - an item with a cover gets the big card: cover, meta, title, the start of the Chinese guide;
  // - an item without one gets a compact row: title and meta on the left, a square thumbnail on the right.
  //   An English title also gets one line of the Chinese guide, so the reader knows what it is about.
  const readTime = a => {
    if (a.format === "podcast" && a.duration_s) return `${Math.round(a.duration_s / 60)} 分钟`;
    const w = String(a.length || "").match(/([\d,]+)\s*词/), z = String(a.length || "").match(/([\d,]+)\s*字/);
    if (w) return `约 ${Math.max(1, Math.round(+w[1].replace(/,/g, "") / 220))} 分钟读完`;
    if (z) return `约 ${Math.max(1, Math.round(+z[1].replace(/,/g, "") / 400))} 分钟读完`;
    return "";
  };
  const hasChinese = t => /[一-鿿]/.test(t || "");
  // Some hosts refuse images requested with a foreign referrer (WeChat), others refuse an empty one (少数派).
  const refPolicy = src => (/qpic\.cn|qlogo\.cn|twimg\.com/.test(src) ? "no-referrer" : "strict-origin-when-cross-origin");
  const img = (cls, src) => `<img class="${cls}" src="${esc(src)}" alt="" loading="lazy" referrerpolicy="${refPolicy(src)}" onerror="this.remove()">`;
  // Platform icons, each site's own (linked), for the third step of the image ladder.
  const LOGOS = {
    "微信公众号": "https://res.wx.qq.com/a/wx_fed/assets/res/NTI4MWU5.ico",
    "掘金": "https://lf-web-assets.juejin.cn/obj/juejin-web/xitu_juejin_web/static/favicons/apple-touch-icon.png",
    "少数派": "https://cdn-static.sspai.com/favicon/sspai.ico",
    "X": "https://abs.twimg.com/responsive-web/client-web/icon-ios.77d25eba.png",
  };

  function feedCard(a, i) {
    const p = tile(a);
    const promo = promoCount(a);
    const saved = isSaved(a);
    const meta = [a.publisher, readTime(a), a.published ? agoText(monthsAgo(a.published)) : ""].filter(Boolean).map(esc).join(" · ");
    // Saving is a swipe action now (owner's call, 2026-12-02); the card only shows whether it is saved.
    const savedMark = saved ? ` <span class="saved-tag"><svg viewBox="0 0 24 24" width="11" height="11" fill="currentColor" aria-hidden="true"><path d="M6 3h12v18l-6-3-6 3V3z"/></svg>已收藏</span>` : "";  // status text, not a button
    const promoTag = promo ? `<span class="art-promo">推广 ${promo}</span>` : "";
    // Daily items (content/daily) carry their issue date; today's get a small 今天 mark.
    const today = new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);  // Beijing date
    const newTag = a.issue === today ? `<span class="art-new">今天</span>` : "";
    const guide = esc((a.summary || []).map(s => s.text).join(""));

    if (a.cover) {  // big card; the cover is the page's own share image, linked, never copied (PRD 6.4)
      return `<article class="art-fcard" data-art="${i}">
        ${img("art-fcard__cover", a.cover)}
        <div class="art-fcard__top">
          ${newTag}<span class="art-fcard__fmt ${p.cls}">${esc(p.short)}</span>
          ${a.avatar ? img("art-fcard__avatar", a.avatar) : ""}
          <span class="art-fcard__src">${meta}</span>
          ${promoTag}${savedMark}
        </div>
        <h3 class="art-fcard__title">${esc(a.title)}</h3>
        <p class="art-fcard__sum">${guide}</p>
      </article>`;
    }
    // Image ladder (owner's call, 2026-12-02): a content image gets the big card above; otherwise a small square of
    // 1) the author's or account's own picture, then 2) the platform's own icon, then 3) nothing (no home-made tile).
    const logo = LOGOS[a.platform];
    const logoHtml = logo ? `<span class="art-row__thumb art-row__thumb--logo"><img src="${esc(logo)}" alt="" loading="lazy" referrerpolicy="${refPolicy(logo)}" onerror="this.parentElement.remove()"></span>` : "";
    const thumb = a.avatar
      ? `<img class="art-row__thumb" src="${esc(a.avatar)}" alt="" loading="lazy" referrerpolicy="${refPolicy(a.avatar)}" onerror="this.outerHTML=this.dataset.next" data-next="${esc(logoHtml)}">`
      : logoHtml;
    // The platform is named once, as text at the start of the meta line (no separate tag).
    const rowMeta = [a.format === "post" ? a.platform : (a.platform || p.short).replace("微信", ""), a.publisher, readTime(a), a.published ? agoText(monthsAgo(a.published)) : ""]
      .filter(Boolean).map(esc).join(" · ");
    return `<article class="art-row" data-art="${i}">
      <div class="art-row__main">
        <h3 class="art-row__title">${esc(a.title)}</h3>
        ${hasChinese(a.title) ? "" : `<p class="art-row__sum">${guide}</p>`}
        <div class="art-row__meta">${newTag}<span class="art-row__src">${rowMeta}</span>${promoTag}${savedMark}</div>
      </div>
      <div class="art-row__side">${thumb}</div>
    </article>`;
  }

  // Saved page row: the list's thumbnail ladder (cover, author or account picture, platform icon, nothing),
  // title, meta, and a filled bookmark that un-saves (the Saved page is where saves are managed).
  function savedRow(a, id) {
    const pic = [a.cover, a.avatar].filter(Boolean);
    const logo = LOGOS[a.platform];
    const logoHtml = logo ? `<span class="art-row__thumb art-row__thumb--logo"><img src="${esc(logo)}" alt="" loading="lazy" referrerpolicy="${refPolicy(logo)}" onerror="this.parentElement.remove()"></span>` : "";
    const thumb = pic.length
      ? `<img class="art-row__thumb" src="${esc(pic[0])}" alt="" loading="lazy" referrerpolicy="${refPolicy(pic[0])}" data-next="${esc(pic[1] || "")}" data-logo="${esc(logoHtml)}" onerror="if(this.dataset.next){const n=this.dataset.next;this.dataset.next='';this.src=n;}else{this.outerHTML=this.dataset.logo;}">`
      : logoHtml;
    const plat = (a.platform || "").replace("微信", "");
    const meta = [plat.includes(a.publisher) ? "" : plat, a.publisher, readTime(a)].filter(Boolean).map(esc).join(" · ");
    return `<article class="art-row art-row--saved" data-saved-art="${id}">
      <div class="art-row__main">
        <h3 class="art-row__title">${esc(a.title)}</h3>
        <div class="art-row__meta"><span class="art-row__src">${meta}</span></div>
      </div>
      <div class="art-row__side">${thumb}<button class="art-fcard__save is-saved" data-art-save="${esc(idOf(a))}" aria-label="取消收藏" aria-pressed="true">${BOOKMARK(true)}</button></div>
    </article>`;
  }

  // The compact row used on the Saved page (same layout as before; only the picture follows the image ladder:
  // cover, author or account picture, platform icon, and the old tile only if none of them loads).
  function card(a, i, attr = "data-art") {
    const p = tile(a);
    const promo = promoCount(a);
    const saved = isSaved(a);
    const pics = [a.cover, a.avatar, LOGOS[a.platform]].filter(Boolean);
    const tileInner = esc(p.short);
    const thumb = pics.length
      ? `<span class="event-card__thumb event-card__thumb--img${pics[0] === LOGOS[a.platform] ? " art-thumb--logo" : ""}"><img src="${esc(pics[0])}" alt="" loading="lazy" referrerpolicy="${refPolicy(pics[0])}" data-next="${esc(pics.slice(1).join(" "))}" data-logo="${esc(LOGOS[a.platform] || "")}" data-tile="${tileInner}" data-cls="${p.cls}" onerror="const n=this.dataset.next.split(' ').filter(Boolean);const t=this.parentElement;if(n.length){this.dataset.next=n.slice(1).join(' ');this.referrerPolicy=/qpic|qlogo|twimg/.test(n[0])?'no-referrer':'strict-origin-when-cross-origin';t.classList.toggle('art-thumb--logo',n[0]===this.dataset.logo);this.src=n[0];}else{t.className='event-card__thumb '+this.dataset.cls;t.textContent=this.dataset.tile;}"></span>`
      : `<span class="event-card__thumb ${p.cls}">${tileInner}</span>`;
    return `<article class="event-card art-card" ${attr}="${i}">
      ${thumb}
      <div class="event-card__body">
        <h3 class="event-card__title">${esc(a.title)}</h3>
        <div class="event-card__meta">
          <span>${esc(a.publisher)}</span>
          ${a.format && a.format !== "article" && a.platform ? `<span class="dot"></span><span>${esc(a.platform)}</span>` : ""}
          ${a.published ? `<span class="dot"></span><span>${agoText(monthsAgo(a.published))}</span>` : ""}
          ${a.length ? `<span class="dot"></span><span>${esc(a.length.split("，")[0])}</span>` : ""}
          ${promo ? `<span class="dot"></span><span class="art-promo">推广 ${promo}</span>` : ""}
        </div>
      </div>
      <button class="event-card__save${saved ? " is-saved" : ""}" data-art-save="${esc(idOf(a))}" aria-label="${saved ? "取消收藏" : "收藏"}" aria-pressed="${saved}">${BOOKMARK(saved)}</button>
    </article>`;
  }

  function renderList() {
    const arts = data.articles;
    const fmt = a => a.format || "article";
    $("#articles-chips").innerHTML = FILTERS.filter(([id]) => id === "all" || arts.some(a => fmt(a) === id))
      .map(([id, label]) => chip(id, label, filter === id)).join("");
    const hiddenId = a => "article:" + idOf(a);
    const hidden = arts.filter(a => window.SignalStore.has("hidden", hiddenId(a)));
    const shown = arts.map((a, i) => [a, i]).filter(([a]) => (filter === "all" || fmt(a) === filter) && !hidden.includes(a));
    $("#articles-list").innerHTML = shown.map(([a, i]) => feedCard(a, i)).join("")
      + (hidden.length ? `<button class="list-hidden" data-art-unhide>已隐藏 ${hidden.length} 条不感兴趣的内容 · 恢复</button>` : "");
    $("#articles-empty").classList.toggle("hidden", shown.length > 0);
    $("#articles-sample").classList.toggle("hidden", !data.sample);
    markCurrent();
  }
  // Wide screens (iPad): the list and the open article side by side (styles.css "Wide screens").
  const WIDE = matchMedia("(min-width: 768px)");
  const device = document.querySelector(".device");
  function markCurrent() {
    document.querySelectorAll("#articles-list [data-art]").forEach(c => c.classList.toggle("is-current", !!current && data.articles[+c.dataset.art] === current));
  }

  // ----------------------------------------------------------
  // Detail, laid out like an event's detail page
  // ----------------------------------------------------------
  function openArticle(i) {
    const a = data.articles[i];
    if (!a) return;
    const p = tile(a);
    current = a;
    stopAudio();
    stopSpeaking();
    renderTop(a);
    $("#article-title").textContent = a.title;
    const promo = promoCount(a);
    $("#article-tags").innerHTML = [
      a.format && a.format !== "article" ? `<span class="tag tag--source ${p.cls}">${esc(p.short)}</span>` : "",  // say what it is
      `<span class="tag${a.format && a.format !== "article" ? "" : ` tag--source ${p.cls}`}">${esc(a.platform || "文章")}</span>`,
      promo ? `<button class="tag art-tag--promo" data-art-promo aria-expanded="false">推广 ${promo}<svg class="tag__caret" viewBox="0 0 10 10" aria-hidden="true"><path d="M2 3.5l3 3 3-3" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg></button>` : "",
    ].join("");
    // Promotion is a fact field (PRD §6) but rarely matters to a reader: it opens from the tag instead of a section.
    const promoBox = $("#article-promo");
    promoBox.classList.add("hidden");
    promoBox.innerHTML = promo ? `<p class="art-promo-list__title">原文里的推广信息</p><ul>${(a.promotion || []).filter(p => p.kind === "promo")
      .map(p => `<li>${window.SignalEvidence ? window.SignalEvidence.rich(p.text, a) : esc(p.text)}</li>`).join("")}</ul>` : "";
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
    closeReader(true);
    if (a.url) {
      open.href = a.url;
      open.classList.remove("is-off");
      open.dataset.reader = canRead(a) ? "1" : "";
      open.querySelector("span").textContent = canRead(a) && readKey() ? "读全文" : (OPEN_LABEL[a.format] || "读原文");
    } else {
      open.removeAttribute("href");
      open.classList.add("is-off");
      open.querySelector("span").textContent = "示例条目，没有原文";
    }
    updateDetailSave();
    markCurrent();
    $("#article-scroll").scrollTop = 0;
    showScreen("article");
  }

  // ----------------------------------------------------------
  // Top of the detail page, by format
  // ----------------------------------------------------------
  const media = $("#article-media");
  function renderTop(a) {
    media.className = "art-top";
    media.innerHTML = "";
    if (a.format === "post" && a.embed) {
      // X's official embed shows the post itself; if X's script is blocked, the link stays usable.
      media.classList.add("art-top--post");
      media.innerHTML = `<blockquote class="twitter-tweet" data-dnt="true" data-conversation="none"><a href="${esc(a.embed.replace("//x.com/", "//twitter.com/"))}">在 X 上看原帖</a></blockquote>`;
      loadX().then(tw => tw?.widgets?.load(media)).catch(() => {});
      if (a.translation?.length) showTranslationWhenEmbedded(a);
    } else if (a.format === "podcast" && a.audio) {
      media.classList.add("art-top--pod");
      const coverImg = a.cover ? `<img class="art-top__cover" src="${esc(a.cover)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">` : "";
      const segs = segments(a);
      const pct = x => Math.min(100, (x / a.duration_s) * 100).toFixed(2);
      media.innerHTML = `${coverImg}<audio controls preload="metadata" src="${esc(a.audio)}"></audio>
        <div class="art-tl">${segs.map((g, k) => {
          const end = k + 1 < segs.length ? segs[k + 1].t : a.duration_s;
          return `<button class="art-seg${g.promo ? " art-seg--promo" : ""}" data-t="${g.t}" style="left:${pct(g.t)}%;width:calc(${pct(end - g.t)}% - 2px)" aria-label="${mmss(g.t)}"></button>`;
        }).join("")}</div>
        <p class="art-tip" aria-live="polite">点一段或证据里的时间，从那里开始播。橙色是推广。</p>`;
    } else if (a.cover) {  // a blog with a share image: show it where an event shows its poster
      media.classList.add("art-top--cover");
      media.innerHTML = `<img class="art-top__cover" src="${esc(a.cover)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">`;
    } else {  // nothing real to show: no placeholder tile on the article page (owner's feedback, 2026-12-01/02)
      media.classList.add("hidden");
    }
  }

  // A short post's full translation appears only once the original is on the page (PRD 6.4): if X's embed never
  // renders, the translation stays hidden.
  function showTranslationWhenEmbedded(a) {
    const shownFor = a;
    let tries = 0;
    const tick = () => {
      if (current !== shownFor) return;  // the reader moved on
      const frame = media.querySelector("iframe");
      if (frame && frame.offsetHeight > 50) {
        const box = document.createElement("div");
        box.className = "art-trans";
        box.innerHTML = `<div class="art-trans__label">全文翻译 · AI 翻译</div>${a.translation.map(p => `<p>${esc(p)}</p>`).join("")}`;
        media.appendChild(box);
      } else if (++tries < 40) setTimeout(tick, 500);
    };
    tick();
  }

  // Segments for the podcast timeline: every timestamp on the card starts one; starts closer than 2% merge.
  function segments(a) {
    const out = [];
    const add = (s, promo) => { for (const m of String(s).matchAll(/\{t:(\d+)\}/g)) out.push({ t: +m[1], promo }); };
    (a.content || []).forEach(e => add(typeof e === "string" ? e : e.p, false));
    (a.quotes || []).forEach(q => add(q, false));
    (a.promotion || []).forEach(p => add(p.text, p.kind === "promo"));
    (a.provenance?.detail || []).forEach(d => add(d, false));
    const merged = [];
    for (const g of out.sort((x, y) => x.t - y.t)) {
      const last = merged[merged.length - 1];
      if (last && (g.t - last.t) / a.duration_s < 0.02) last.promo = last.promo || g.promo;
      else merged.push({ ...g });
    }
    return merged;
  }

  let xScript = null;
  const loadX = () => xScript || (xScript = new Promise((ok, fail) => {
    const s = document.createElement("script");
    s.src = "https://platform.twitter.com/widgets.js";
    s.async = true;
    s.onload = () => ok(window.twttr);
    s.onerror = fail;
    document.head.appendChild(s);
  }));

  const audioEl = () => media.querySelector("audio");
  function playFrom(t) {
    const au = audioEl();
    if (!au) return;
    au.currentTime = +t;
    au.play().catch(() => {});  // a phone may still want its own tap on the player
    media.querySelectorAll(".art-seg").forEach(b => b.classList.toggle("is-on", +b.dataset.t === +t));
    const tip = media.querySelector(".art-tip");
    if (tip) tip.textContent = `从 ${mmss(+t)} 开始播`;
  }
  function stopAudio() { audioEl()?.pause(); }
  detail.addEventListener("click", e => {
    const tag = e.target.closest("[data-art-promo]");
    if (!tag) return;
    const box = $("#article-promo");
    box.classList.toggle("hidden");
    tag.setAttribute("aria-expanded", String(!box.classList.contains("hidden")));
  });
  detail.addEventListener("click", e => {
    const seg = e.target.closest(".art-seg, .vts");
    if (!seg || !audioEl()) return;
    playFrom(seg.dataset.t);
    if (seg.classList.contains("vts")) media.scrollIntoView({ behavior: "smooth", block: "start" });
  });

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
  // Long press on a card: 收藏 / 不感兴趣 (press-menu.js).
  window.SignalPress?.attach($("#articles-list"), {
    selector: ".art-fcard, .art-row",
    actions: c => {
      const a = data.articles[+c.dataset.art];
      return [{ id: "save", label: isSaved(a) ? "取消收藏" : "收藏", icon: isSaved(a) ? "saved" : "save" }, { id: "hide", label: "不感兴趣", icon: "hide" }];
    },
    onAction: (c, act) => {
      const a = data.articles[+c.dataset.art];
      if (act === "save") toast(window.SignalStore.toggle("articles", idOf(a)) ? "已收藏" : "已取消收藏");
      if (act === "hide") { window.SignalStore.toggle("hidden", "article:" + idOf(a)); toast("已隐藏，可在列表底部恢复"); }
    },
  });

  list.addEventListener("click", e => {
    if (e.target.closest("[data-art-unhide]")) {
      e.stopPropagation();
      data.articles.forEach(a => { if (window.SignalStore.has("hidden", "article:" + idOf(a))) window.SignalStore.toggle("hidden", "article:" + idOf(a)); });
      return;
    }
    const sv = e.target.closest("[data-art-save]");
    if (sv) { e.stopPropagation(); window.SignalStore.toggle("articles", sv.dataset.artSave); return; }
    const c = e.target.closest("[data-art-chip]");
    if (c) { e.stopPropagation(); filter = c.dataset.artChip; renderList(); return; }
    const a = e.target.closest("[data-art]");
    if (a) { e.stopPropagation(); listTop = $("#articles-scroll").scrollTop; openArticle(+a.dataset.art); return; }
    if (e.target.closest("[data-art-soon]")) toast("搜索还没开放");
  }, true);
  detail.querySelector("[data-art-save-detail]").addEventListener("click", () => {
    if (current) window.SignalStore.toggle("articles", idOf(current));
  });
  function updateDetailSave() {
    const b = detail.querySelector("[data-art-save-detail]");
    const on = !!current && isSaved(current);
    b.querySelector("path").setAttribute("fill", on ? "currentColor" : "none");
    b.classList.toggle("is-active", on);
    b.setAttribute("aria-pressed", String(on));
    b.setAttribute("aria-label", on ? "取消收藏" : "收藏");
  }
  window.SignalStore?.subscribe(() => {  // saved here or elsewhere: refresh what is on screen
    if (data) renderList();
    updateDetailSave();
  });

  // ----------------------------------------------------------
  // Reading drawer (owner's decision, 2026-12-02)
  // ----------------------------------------------------------
  // A blog post or article opens in a bottom drawer instead of leaving Signal. The body is fetched live by
  // api/fulltext.js and never stored. Visitors get the opening (about 500 words) and a link to continue on the
  // original site; a key (the owner's, or a guest key with an end date for interviewers) gets the whole text.
  // A key is saved once per device by opening the site with #readkey=<key>; #readkey=off removes it.
  const KEY_STORE = "signal.readkey.v1";
  const readKey = () => { try { return localStorage.getItem(KEY_STORE) || ""; } catch { return ""; } };
  {
    const m = location.hash.match(/^#readkey=(.+)$/);
    if (m) {
      try { m[1] === "off" ? localStorage.removeItem(KEY_STORE) : localStorage.setItem(KEY_STORE, decodeURIComponent(m[1])); } catch {}
      history.replaceState(history.state, "", location.pathname + location.search);  // keep the key out of the address bar
      setTimeout(() => toast(m[1] === "off" ? "已关闭全文阅读" : "已开启全文阅读"), 600);
    }
  }
  // A home-screen app keeps its own storage, apart from Safari, and has no address bar: there, tapping the
  // 精选文章 title five times asks for the key.
  {
    let taps = 0, last = 0;
    list.querySelector(".page-title")?.addEventListener("click", () => {
      const now = Date.now();
      taps = now - last < 600 ? taps + 1 : 1;
      last = now;
      if (taps < 5) return;
      taps = 0;
      const k = prompt(readKey() ? "全文阅读已开启。留空并确定可关闭：" : "输入阅读钥匙：");
      if (k == null) return;
      try { k.trim() ? localStorage.setItem(KEY_STORE, k.trim()) : localStorage.removeItem(KEY_STORE); } catch {}
      toast(k.trim() ? "已开启全文阅读" : "已关闭全文阅读");
    });
  }
  // Everyone reads in the drawer: visitors get the opening (about 500 words), a key gets the whole text.
  function canRead(a) { return !!a.url && (a.format === "blog" || a.format === "article"); }

  const fetched = new Map();  // url → body, for this visit only
  let reader = null;
  function readerEl() {
    if (reader) return reader;
    detail.insertAdjacentHTML("beforeend", `
      <div class="drawer-backdrop hidden" data-reader-backdrop></div>
      <div class="drawer reader hidden" data-reader-sheet role="dialog" aria-label="全文">
        <div class="reader__grab">
          <div class="drawer__handle"></div>
          <div class="reader__head">
            <span class="reader__site"></span>
            <button class="icon-btn reader__speak" data-reader-speak aria-label="朗读原文"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9.5h3.2L12 5.5v13l-4.8-4H4z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/></svg></button>
            <a class="reader__orig" target="_blank" rel="noopener">原网站打开</a>
            <button class="icon-btn" data-reader-close aria-label="关闭">
              <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>
            </button>
          </div>
        </div>
        <div class="reader__body">
          <div class="reader__state"></div>
          <div class="reader__doc hidden"></div>
        </div>
      </div>`);
    reader = {
      box: detail.querySelector("[data-reader-sheet]"),
      back: detail.querySelector("[data-reader-backdrop]"),
      site: detail.querySelector(".reader__site"),
      orig: detail.querySelector(".reader__orig"),
      state: detail.querySelector(".reader__state"),
      doc: detail.querySelector(".reader__doc"),
      scroll: detail.querySelector(".reader__body"),
    };
    reader.root = reader.doc.attachShadow({ mode: "open" });  // the article's text, styled apart from the app
    reader.back.addEventListener("click", () => closeReader());
    detail.querySelector("[data-reader-close]").addEventListener("click", () => closeReader());
    // Drag the top bar down to close, like a native sheet.
    const grab = detail.querySelector(".reader__grab");
    let y0 = null, dy = 0;
    grab.addEventListener("pointerdown", e => {
      if (e.target.closest("a, button")) return;
      y0 = e.clientY; dy = 0; grab.setPointerCapture(e.pointerId);
      reader.box.style.transition = "none";
    });
    grab.addEventListener("pointermove", e => {
      if (y0 == null) return;
      dy = Math.max(0, e.clientY - y0);
      reader.box.style.transform = `translateY(${dy}px)`;
    });
    const end = () => {
      if (y0 == null) return;
      y0 = null;
      reader.box.style.transition = "";
      reader.box.style.transform = "";
      if (dy > 110) closeReader();
    };
    grab.addEventListener("pointerup", end);
    grab.addEventListener("pointercancel", end);
    return reader;
  }

  function closeReader(now) {
    if (!reader) return;
    if (CAN_SPEAK && Speaker.lang === "en" && (Speaker.playing || Speaker.queue.length)) stopSpeaking();
    reader.box.classList.add("hidden");
    reader.back.classList.add("hidden");
    if (now) { reader.root.innerHTML = ""; reader.shown = null; }
  }

  // The extracted body comes from another site: rebuild it from an allowlist of tags and attributes (no scripts,
  // no styles, no event handlers, only http(s) links), so it can sit in the page instead of a sealed frame.
  const KEEP = new Set("P H1 H2 H3 H4 H5 H6 UL OL LI BLOCKQUOTE PRE CODE EM I STRONG B A IMG FIGURE FIGCAPTION TABLE THEAD TBODY TR TD TH BR HR SUP SUB".split(" "));
  const DROP = new Set("SCRIPT STYLE IFRAME OBJECT EMBED FORM INPUT BUTTON SELECT TEXTAREA SVG NOSCRIPT TEMPLATE LINK META VIDEO AUDIO CANVAS".split(" "));
  const ATTRS = { A: ["href", "title"], IMG: ["src", "alt", "width", "height"], TD: ["colspan", "rowspan"], TH: ["colspan", "rowspan"] };
  function cleanNode(n, base) {
    if (n.nodeType === 3) return document.createTextNode(n.data);
    if (n.nodeType !== 1 || DROP.has(n.tagName)) return null;
    const kids = [...n.childNodes].map(c => cleanNode(c, base)).filter(Boolean);
    if (!KEEP.has(n.tagName)) { const f = document.createDocumentFragment(); f.append(...kids); return f; }
    const el = document.createElement(n.tagName.toLowerCase());
    for (const name of ATTRS[n.tagName] || []) {
      let v = n.getAttribute(name);
      if (v == null) continue;
      if (name === "href" || name === "src") {
        try { v = new URL(v, base).href; } catch { continue; }
        if (!/^https?:/.test(v)) continue;
      }
      el.setAttribute(name, v);
    }
    if (n.tagName === "A") { el.target = "_blank"; el.rel = "noopener noreferrer"; }
    if (n.tagName === "IMG") { el.referrerPolicy = "no-referrer"; el.loading = "lazy"; }
    el.append(...kids);
    return el;
  }
  const READER_CSS = `
    :host { display: block; }
    .doc { max-width: 720px; margin: 0 auto; padding: 16px 20px 48px; font: 17px/1.75 -apple-system, "PingFang SC", "Helvetica Neue", sans-serif;
           color: #1B1B21; overflow-wrap: break-word; }
    .note { font-size: 12px; color: #76767F; margin: 0 0 12px; }
    h1 { font-size: 24px; line-height: 1.35; margin: 0 0 6px; }
    .by { font-size: 14px; color: #46464F; margin: 0 0 20px; }
    h2, h3, h4 { line-height: 1.4; margin: 1.6em 0 0.5em; }
    img, figure { max-width: 100%; height: auto; }
    figure { margin: 1.2em 0; } figcaption { font-size: 13px; color: #76767F; }
    a { color: #6A3DFF; }
    pre { overflow-x: auto; background: #EFEDF1; padding: 12px; border-radius: 8px; font-size: 13px; line-height: 1.5; }
    code { font-size: 0.9em; } blockquote { margin: 1em 0; padding-left: 14px; border-left: 3px solid #C7C5D0; color: #46464F; }
    table { display: block; overflow-x: auto; border-collapse: collapse; font-size: 14px; }
    td, th { border: 1px solid #E3E1E6; padding: 6px 8px; }
    .is-reading { background: #EDE7FF; border-radius: 6px; box-shadow: 0 0 0 6px #EDE7FF; transition: background 0.3s ease; }
    .hit { background: #FFF1B8; border-radius: 6px; box-shadow: 0 0 0 6px #FFF1B8; transition: background 1.2s ease, box-shadow 1.2s ease; }
    .hit.fade { background: #FFF8DB; box-shadow: 0 0 0 6px #FFF8DB; }
    .miss { margin: 0 0 16px; padding: 12px 14px; border-radius: 12px; background: #EFEDF1; font-size: 14px; line-height: 1.6; color: #46464F; }
    .more { margin: 28px 0 0; padding: 20px 0 0; border-top: 1px solid #E3E1E6; text-align: center; }
    .more p { margin: 0 0 12px; font-size: 14px; color: #76767F; }
    .more__btn { display: inline-block; padding: 12px 22px; border-radius: 24px; background: #6A3DFF; color: #fff; text-decoration: none; font-size: 15px; font-weight: 600; }`;

  function renderDoc(a, body) {
    const r = reader;
    const src = new DOMParser().parseFromString(body.html, "text/html").body;  // inert: nothing loads or runs
    const doc = document.createElement("div");
    doc.className = "doc";
    doc.innerHTML = `<p class="note">${body.access === "full" ? "全文" : "节选"}由 Signal 打开时临时获取，以原网站为准。</p>
      <div class="miss" hidden></div>
      <h1>${esc(body.title || a.title)}</h1>${body.byline ? `<p class="by">${esc(body.byline)}</p>` : ""}`;
    doc.append(cleanNode(src, a.url));
    if (body.access !== "full") doc.insertAdjacentHTML("beforeend", `<div class="more"><p>以上是开头部分。</p><a class="more__btn" href="${esc(a.url)}" target="_blank" rel="noopener">继续在原网站阅读<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="vertical-align:-2px;margin-left:4px"><path d="M7 17L17 7M9 7h8v8"/></svg></a></div>`);
    r.root.innerHTML = `<style>${READER_CSS}</style>`;
    r.root.append(doc);
    r.shown = { a, access: body.access };
  }

  // Scroll to the passage an anchor phrase points at and mark it. Matching ignores case, spacing and curly quotes,
  // as check-card.mjs does.
  const normText = s => s.replace(/[’‘]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, " ").trim().toLowerCase();
  function showPassage(phrase) {
    const r = reader;
    const doc = r.root.querySelector(".doc");
    const miss = r.root.querySelector(".miss");
    r.root.querySelectorAll(".hit").forEach(el => el.classList.remove("hit", "fade"));
    miss.hidden = true;
    if (!phrase) { r.scroll.scrollTop = 0; return; }
    const want = normText(phrase);
    const hits = [...doc.querySelectorAll("p, li, h2, h3, h4, blockquote, figcaption, td, pre")]
      .filter(el => !el.closest(".note, .miss, .more") && normText(el.textContent).includes(want));
    const el = hits.sort((x, y) => x.textContent.length - y.textContent.length)[0];  // the tightest block
    if (el) {
      el.classList.add("hit");
      requestAnimationFrame(() => el.scrollIntoView({ block: "center" }));
      setTimeout(() => el.classList.add("fade"), 1600);
      return;
    }
    const link = `${r.shown.a.url}#:~:text=${encodeURIComponent(phrase).replace(/-/g, "%2D")}`;
    miss.innerHTML = `${r.shown.access === "full" ? "没能在正文里找到这一句。" : "这一句在后面，开头部分里没有。"}<a href="${esc(link)}" target="_blank" rel="noopener">去原网站看这一句<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="vertical-align:-2px;margin-left:4px"><path d="M7 17L17 7M9 7h8v8"/></svg></a>`;
    miss.hidden = false;
    r.scroll.scrollTop = 0;
  }

  async function openReader(a, phrase) {
    const r = readerEl();
    if (r.shown?.a === a && !r.box.classList.contains("hidden")) { showPassage(phrase); return; }
    r.site.textContent = a.publisher || a.platform || "";
    r.orig.href = a.url;
    r.doc.classList.add("hidden");
    r.state.classList.remove("hidden");
    r.state.textContent = "正在获取原文…";
    r.back.classList.remove("hidden");
    requestAnimationFrame(() => r.box.classList.remove("hidden"));
    const key = readKey();
    let body = fetched.get(key + " " + a.url);
    if (!body) {
      try {
        const res = await fetch(`/api/fulltext?url=${encodeURIComponent(a.url)}`, { headers: key ? { "X-Signal-Key": key } : {} });
        const json = await res.json().catch(() => ({}));
        if (key && (json.key === "bad" || json.key === "expired")) {  // a wrong or run-out key: drop it, show the excerpt
          try { localStorage.removeItem(KEY_STORE); } catch {}
          toast(json.key === "expired" ? "阅读链接已过期，现在显示开头部分" : "阅读钥匙不对，已清除");
        }
        if (!res.ok) {
          const why = { "source unreachable": "原网站连不上", "no readable body": "页面里没有能读的正文", "not a published article": "这篇不在卡片里", "not configured": "服务器还没设置阅读钥匙" }[json.error]
            || (/^source answered (\d+)/.test(json.error || "") ? `原网站返回 ${json.error.match(/\d+/)[0]}` : `错误 ${res.status}`);
          r.state.textContent = `没能取到原文（${why}）。可以点右上角去原网站看。`;
          return;
        }
        body = json;
        fetched.set(key + " " + a.url, body);
      } catch {
        r.state.textContent = "网络出错，没能取到原文。可以点右上角去原网站看。";
        return;
      }
    }
    if (current !== a) return;  // the reader moved on while this loaded
    renderDoc(a, body);
    r.state.classList.add("hidden");
    r.doc.classList.remove("hidden");
    showPassage(phrase);
  }

  // ----------------------------------------------------------
  // Read aloud (owner's request, 2026-12-03), with the device's own voices (Web Speech API): nothing is generated
  // or stored. On the article page it reads our Chinese guide (summary, then each section's guide); in the reading
  // drawer it reads the English text shown there (the excerpt, or the whole text with a key). When the Chinese
  // guide ends it offers to go on with the original. The passage being read is highlighted and kept in view.
  // ----------------------------------------------------------
  const CAN_SPEAK = "speechSynthesis" in window && "SpeechSynthesisUtterance" in window;
  const RATES = [1, 1.25, 1.5, 0.8];
  function pickVoice(lang) {
    const vs = speechSynthesis.getVoices();
    const want = lang === "zh" ? /^(zh[-_]CN|cmn)/i : /^en[-_](US|GB)/i;
    const pool = vs.filter(v => want.test(v.lang)).concat(vs.filter(v => v.lang.toLowerCase().startsWith(lang)));
    return pool.find(v => /premium|enhanced|natural/i.test(v.name)) || pool[0] || null;
  }
  // Short pieces: some browsers cut long utterances, and a piece is also what pause and speed restart from.
  function pieces(text) {
    const out = [];
    let buf = "";
    for (const s of text.split(/(?<=[。！？；.!?;])\s*/)) {
      if (buf && (buf + s).length > 220) { out.push(buf); buf = ""; }
      buf += (buf && !/[㐀-鿿]$/.test(buf) ? " " : "") + s;
    }
    if (buf.trim()) out.push(buf);
    return out;
  }
  const Speaker = {
    queue: [], i: 0, lang: "zh", rate: 1, playing: false, token: 0, onStep: null, onDone: null,
    start(chunks, { lang, from = 0, onStep, onDone }) {
      this.stop();
      this.queue = chunks.flatMap(c => pieces(c.text).map(text => ({ text, el: c.el })));
      this.i = this.queue.findIndex(q => q.el === chunks[from]?.el);
      if (this.i < 0) this.i = 0;
      Object.assign(this, { lang, onStep, onDone, playing: true });
      this.next();
    },
    next() {
      const my = ++this.token;
      if (this.i >= this.queue.length) { this.playing = false; this.onStep?.(null); this.onDone?.(); return; }
      const q = this.queue[this.i];
      this.onStep?.(q.el);
      const u = new SpeechSynthesisUtterance(q.text);
      u.lang = this.lang === "zh" ? "zh-CN" : "en-US";
      const v = pickVoice(this.lang);
      if (v) u.voice = v;
      u.rate = this.rate;
      u.onend = u.onerror = () => { if (my !== this.token) return; this.i++; this.next(); };
      speechSynthesis.speak(u);
    },
    pause() { this.token++; this.playing = false; speechSynthesis.cancel(); },   // cancel, not pause: more reliable on iOS
    resume() { this.playing = true; this.next(); },
    stop() { this.token++; this.playing = false; this.queue = []; speechSynthesis.cancel(); this.onStep?.(null); this.onStep = this.onDone = null; },
    setRate(r) { this.rate = r; if (this.playing) { this.token++; speechSynthesis.cancel(); this.next(); } },
    // Previous / next passage (a paragraph or a section's guide, not a sentence piece). Back from inside a passage
    // returns to its start; at its start it goes to the one before.
    skip(d) {
      const q = this.queue;
      if (!q.length) return;
      let i = Math.min(this.i, q.length - 1);
      const startOf = k => { while (k > 0 && q[k - 1].el === q[k].el) k--; return k; };
      if (d > 0) { const el = q[i].el; while (i < q.length && q[i].el === el) i++; if (i >= q.length) return; }
      else { const s = startOf(i); i = this.i - s > 0 || s === 0 ? s : startOf(s - 1); }
      this.i = i;
      this.token++; speechSynthesis.cancel();
      if (this.playing) this.next(); else this.onStep?.(q[i].el, true);
    },
  };
  if (CAN_SPEAK) speechSynthesis.getVoices();  // some browsers load the list lazily

  // A small player bar: play/pause, where we are, speed, stop. One for the page, one inside the drawer.
  function speakBar(host) {
    host.insertAdjacentHTML("beforeend", `<div class="speak-bar hidden" role="group" aria-label="朗读">
      <button type="button" class="speak-bar__btn speak-bar__skip" data-sp="prev" aria-label="上一段"><svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><rect x="5" y="5" width="2.2" height="14" rx="1"/><path d="M19 6.2v11.6a.8.8 0 0 1-1.2.7L9.4 12.7a.8.8 0 0 1 0-1.4l8.4-5.8a.8.8 0 0 1 1.2.7z"/></svg></button>
      <button type="button" class="speak-bar__btn speak-bar__play" data-sp="toggle" aria-label="暂停"></button>
      <button type="button" class="speak-bar__btn speak-bar__skip" data-sp="next" aria-label="下一段"><svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><rect x="16.8" y="5" width="2.2" height="14" rx="1"/><path d="M5 6.2v11.6a.8.8 0 0 0 1.2.7l8.4-5.8a.8.8 0 0 0 0-1.4L6.2 5.5A.8.8 0 0 0 5 6.2z"/></svg></button>
      <span class="speak-bar__label"></span>
      <button type="button" class="speak-bar__btn speak-bar__go hidden" data-sp="go">读原文</button>
      <button type="button" class="speak-bar__btn speak-bar__rate" data-sp="rate">1x</button>
      <button type="button" class="speak-bar__btn" data-sp="stop" aria-label="停止朗读">✕</button>
    </div>`);
    return host.lastElementChild;
  }
  const PAUSE = '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>';
  const PLAY = '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M8 5.5v13a.8.8 0 0 0 1.2.7l10.4-6.5a.8.8 0 0 0 0-1.4L9.2 4.8A.8.8 0 0 0 8 5.5z"/></svg>';
  let pageBar = null, drawerBar = null, lit = null;
  const barFor = lang => (lang === "zh" ? pageBar : drawerBar);
  function showBar(bar, { label, playing, offer = false }) {
    if (!bar) return;
    bar.classList.remove("hidden");
    bar.querySelector(".speak-bar__label").textContent = label;
    const t = bar.querySelector('[data-sp="toggle"]');
    t.innerHTML = playing ? PAUSE : PLAY;
    t.setAttribute("aria-label", playing ? "暂停" : "继续");
    t.classList.toggle("hidden", offer);
    bar.querySelectorAll(".speak-bar__skip").forEach(b => b.classList.toggle("hidden", offer));
    bar.querySelector('[data-sp="rate"]').classList.toggle("hidden", offer);
    bar.querySelector('[data-sp="rate"]').textContent = `${Speaker.rate}x`;
    bar.querySelector('[data-sp="go"]').classList.toggle("hidden", !offer);
  }
  function hideBars() { [pageBar, drawerBar].forEach(b => b?.classList.add("hidden")); }
  function light(el, scroller) {
    lit?.classList.remove("is-reading");
    lit = el;
    if (!el) return;
    el.classList.add("is-reading");
    const r = el.getBoundingClientRect(), s = scroller.getBoundingClientRect();
    if (r.top < s.top + 40 || r.bottom > s.bottom - 120) el.scrollIntoView({ block: "center", behavior: "smooth" });
  }
  function stopSpeaking() { if (!CAN_SPEAK) return; Speaker.stop(); light(null); hideBars(); }
  const textOf = el => { const c = el.cloneNode(true); c.querySelectorAll(".vsrc, .vts, b").forEach(x => x.remove()); return c.textContent.replace(/\s+/g, " ").trim(); };

  // Chinese: the guide on the page.
  function chineseChunks() {
    const out = [];
    const sum = $("#article-summary");
    if (sum.textContent.trim()) out.push({ text: sum.textContent.trim(), el: sum });
    const secs = [...$("#article-evidence").querySelectorAll(".vp__sections > li")];
    if (secs.length) {
      secs.forEach((li, k) => {
        const p = li.querySelector(":scope > p");
        const h = li.querySelector(":scope > b")?.textContent.trim() || "";
        if (p) out.push({ text: `${/[㐀-鿿]/.test(h) ? h : `第 ${k + 1} 节`}：${textOf(p)}`, el: p });
      });
    } else {
      [...$("#article-evidence").querySelectorAll("ol > li")].forEach(li => out.push({ text: textOf(li), el: li }));
    }
    return out.filter(c => c.text);
  }
  function startChinese() {
    if (!current) return;
    const a = current;
    const chunks = chineseChunks();
    const total = chunks.length;
    Speaker.start(chunks, {
      lang: "zh",
      onStep: (el, paused) => {
        light(el, $("#article-scroll"));
        const k = chunks.findIndex(c => c.el === el);
        if (el) showBar(pageBar, { label: `导读 ${k + 1}/${total}`, playing: !paused });
      },
      onDone: () => {
        if (current !== a) return;
        if (canRead(a)) showBar(pageBar, { label: "导读读完了，接着读英文原文？", playing: false, offer: true });
        else hideBars();
      },
    });
  }

  // English: the text in the drawer, from the passage shown if the drawer was opened at one.
  function englishChunks() {
    const doc = reader?.root.querySelector(".doc");
    if (!doc) return [];
    return [...doc.querySelectorAll("h1, h2, h3, h4, p, li:not(:has(p)), blockquote:not(:has(p)), figcaption")]
      .filter(el => !el.closest(".note, .miss, .more") && !el.classList.contains("by"))
      .map(el => ({ text: el.textContent.replace(/\s+/g, " ").trim(), el })).filter(c => c.text);
  }
  function startEnglish() {
    const chunks = englishChunks();
    if (!chunks.length) return;
    const hit = reader.root.querySelector(".hit");
    const from = hit ? Math.max(0, chunks.findIndex(c => c.el === hit || c.el.contains(hit) || hit.contains(c.el))) : 0;
    const total = chunks.length;
    const part = reader.shown?.access === "full" ? "全文" : "开头部分";
    Speaker.start(chunks, {
      lang: "en", from,
      onStep: (el, paused) => {
        light(el, reader.scroll);
        const k = chunks.findIndex(c => c.el === el);
        if (el) showBar(drawerBar, { label: `原文${part === "全文" ? "" : "开头"} ${k + 1}/${total}`, playing: !paused });
      },
      onDone: () => showBar(drawerBar, { label: reader.shown?.access === "full" ? "读完了" : "开头部分读完了", playing: false }),
    });
  }

  function wireBar(bar, start) {
    bar.addEventListener("click", e => {
      const b = e.target.closest("[data-sp]");
      if (!b) return;
      const act = b.dataset.sp;
      if (act === "stop") return stopSpeaking();
      if (act === "prev" || act === "next") return Speaker.skip(act === "next" ? 1 : -1);
      if (act === "rate") { Speaker.setRate(RATES[(RATES.indexOf(Speaker.rate) + 1) % RATES.length]); b.textContent = `${Speaker.rate}x`; return; }
      if (act === "toggle") {
        if (Speaker.playing) { Speaker.pause(); showBar(bar, { label: bar.querySelector(".speak-bar__label").textContent, playing: false }); }
        else if (Speaker.queue.length && Speaker.i < Speaker.queue.length) Speaker.resume();
        else start();
        return;
      }
      if (act === "go") {  // the hand-off: open the original and read it
        hideBars();
        openReader(current).then(() => {
          if (!drawerBar) { drawerBar = speakBar(reader.box); wireBar(drawerBar, startEnglish); }
          if (readerOpen()) startEnglish();
        });
      }
    });
  }

  if (CAN_SPEAK) {
    const cta = detail.querySelector(".detail-cta");
    detail.querySelector("[data-art-save-detail]").insertAdjacentHTML("afterend",
      `<button class="icon-btn icon-btn--surface" data-art-speak aria-label="朗读导读"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9.5h3.2L12 5.5v13l-4.8-4H4z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/></svg></button>`);
    pageBar = speakBar(detail);
    pageBar.classList.add("speak-bar--page");
    wireBar(pageBar, startChinese);
    detail.querySelector("[data-art-speak]").addEventListener("click", () => {
      if (Speaker.playing && Speaker.lang === "zh") { Speaker.pause(); showBar(pageBar, { label: pageBar.querySelector(".speak-bar__label").textContent, playing: false }); }
      else startChinese();
    });
    // The drawer's button and bar exist once the drawer is first built.
    detail.addEventListener("click", e => {
      if (!e.target.closest("[data-reader-speak]")) return;
      if (!drawerBar) { drawerBar = speakBar(reader.box); wireBar(drawerBar, startEnglish); }
      if (Speaker.playing && Speaker.lang === "en") { Speaker.pause(); showBar(drawerBar, { label: drawerBar.querySelector(".speak-bar__label").textContent, playing: false }); }
      else { hideBars(); startEnglish(); }
    });
    // iOS stops speaking when the app goes to the background; show it as paused when it comes back.
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible" && Speaker.playing && !speechSynthesis.speaking) {
        Speaker.pause();
        const bar = barFor(Speaker.lang);
        if (bar && !bar.classList.contains("hidden")) showBar(bar, { label: bar.querySelector(".speak-bar__label").textContent, playing: false });
      }
    });
  }

  $("#article-open").addEventListener("click", e => {
    if (e.currentTarget.dataset.reader !== "1" || !current) return;
    e.preventDefault();
    openReader(current);
  });
  // "原文↗" next to a guide line, a fact or a quote: open the drawer at that passage instead of leaving Signal.
  detail.addEventListener("click", e => {
    const link = e.target.closest("a.vsrc");
    if (!link || !current || !canRead(current)) return;
    const m = (link.getAttribute("href") || "").match(/#:~:text=(.+)$/);
    if (!m) return;
    e.preventDefault();
    openReader(current, decodeURIComponent(m[1]));
  });

  // Back: the button, the system back and, in a home-screen app, a left-edge swipe (edge-back.js).
  // With the reading drawer open, a back closes the drawer first.
  const readerOpen = () => !!reader && !reader.box.classList.contains("hidden");
  window.SignalEdgeBack?.attach(detail, {
    name: "article",
    button: () => detail.querySelector("[data-art-back]"),
    intercept: () => (readerOpen() ? (closeReader(), true) : false),
    blocked: readerOpen,
  });

  detail.querySelector("[data-art-back]").addEventListener("click", () => {
    stopSpeaking();
    closeReader(true);
    stopAudio();
    if (returnTo === "saved") { returnTo = null; document.querySelector('.nav-btn[data-nav="saved"]')?.click(); return; }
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

  // For the Saved page (saved.js): the same card, and opening an article by id. Back returns to Saved.
  window.SignalArticles = {
    async all() { if (!data) data = await load(); return data.articles; },
    cardHtml: (a, i) => card(a, i, "data-saved-art"),
    async open(id) {
      const arts = await this.all();
      const i = arts.findIndex(a => idOf(a) === id);
      if (i < 0) return false;
      returnTo = "saved";
      openArticle(i);
      return true;
    },
  };

  // Entering the tab loads the data once.
  // Articles is the landing tab, so it may already be showing when this script runs.
  const enter = async () => {
    if (list.classList.contains("is-active")) {
      if (!data) data = await load();
      returnTo = null;
      renderList();
      // Side by side, the right pane should not start empty: open the first article.
      if (WIDE.matches && !current) {
        const first = document.querySelector("#articles-list [data-art]");
        if (first) openArticle(+first.dataset.art);
      }
      // Once per device: the long press is not visible, so say it.
      try {
        if (localStorage.getItem("signal.pressHint.v1") !== "1" && data.articles.length) {
          localStorage.setItem("signal.pressHint.v1", "1");
          setTimeout(() => toast("长按卡片可以收藏，或标为不感兴趣"), 900);
        }
      } catch {}
    }
  };
  new MutationObserver(enter).observe(list, { attributes: true, attributeFilter: ["class"] });
  // While either the list or an article is showing, the wide layout shows both.
  const syncSplit = () => {
    const on = list.classList.contains("is-active") || detail.classList.contains("is-active");
    device?.classList.toggle("art-mode", on);
    if (!on || (!detail.classList.contains("is-active") && !WIDE.matches)) stopSpeaking();  // left the article
  };
  [list, detail].forEach(el => new MutationObserver(syncSplit).observe(el, { attributes: true, attributeFilter: ["class"] }));
  // Wide screens: the article can widen over the list (like a player page pushing a list aside) and back.
  const expandBtn = detail.querySelector("[data-art-expand]");
  const setFocus = on => {
    device?.classList.toggle("art-focus", on);
    expandBtn?.setAttribute("aria-pressed", String(on));
    expandBtn?.setAttribute("aria-label", on ? "显示文章列表" : "放大阅读区");
    try { localStorage.setItem("signal.artFocus.v1", on ? "1" : "0"); } catch {}
  };
  expandBtn?.addEventListener("click", () => setFocus(!device.classList.contains("art-focus")));
  try { if (localStorage.getItem("signal.artFocus.v1") === "1") device?.classList.add("art-focus"); } catch {}
  syncSplit();
  enter();
})();
