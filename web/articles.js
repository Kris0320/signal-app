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
  const FORMAT_TILES = { post: { short: "帖子", cls: "src-art-post" }, blog: { short: "长文", cls: "src-art-blog" }  /* not 博客: it reads and sounds like 播客 */, podcast: { short: "播客", cls: "src-art-pod" }, topic: { short: "综述", cls: "src-art-topic" } };
  const tile = a => FORMAT_TILES[a.format] || platform(a.platform);
  const DOMAINS = ["模型研究", "AI 编程与智能体", "产品与设计", "硬件与算力", "机器人", "商业与行业", "政策与安全"];   // same list as the cards
  // Formats (帖子 / 长文 / 播客) are no longer filters (owner, 2026-12-11: almost everything is 长文, and readers pick
  // by subject); each card still shows its format. Domains follow 综述 with short, everyday names.
  const FILTERS = [["all", "全部"], ["topic", "综述"]];
  const DOMAIN_SHORT = { "模型研究": "模型", "AI 编程与智能体": "AI 编程", "产品与设计": "产品设计", "硬件与算力": "硬件", "机器人": "机器人", "商业与行业": "商业", "政策与安全": "安全" };   // 中文文章 dropped with the Chinese articles (owner, 2026-12-06)
  const OPEN_LABEL = { post: "在 X 上看原帖", podcast: "去节目页", blog: "读原文", article: "读原文" };
  const mmss = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

  function monthsAgo(iso, today = new Date()) {  // PRD §6.2: whole months, counted on the display day
    const [y, m, d] = iso.split("-").map(Number);
    let months = (today.getFullYear() - y) * 12 + (today.getMonth() + 1 - m);
    if (today.getDate() < d) months -= 1;
    return months;
  }
  // How long ago (owner, 2026-12-03): whole months from a month on (PRD §6.2); under a month, days or weeks, so a
  // fresh list does not read "不到 1 个月前" on every card. Counted on the display day.
  function ago(iso, today = new Date()) {
    const m = monthsAgo(iso, today);
    if (m >= 1) return `${m} 个月前`;
    const [y, mo, d] = iso.split("-").map(Number);
    const days = Math.round((Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()) - Date.UTC(y, mo - 1, d)) / 864e5);
    if (days <= 0) return "今天";
    if (days === 1) return "昨天";
    if (days < 7) return `${days} 天前`;
    return `${Math.floor(days / 7)} 周前`;
  }
  // On list cards, where a purple "今天" can sit next to it (added to Signal today), the age says what it counts: the
  // author's publishing (owner, 2026-12-03). Next to a date that already says 发布, the plain form is used.
  const agoPub = iso => `${ago(iso)}发布`;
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
          const articles = (json.videos || []).filter(v => v.kind === "article");
          await useStoredThumbs(articles);
          return { sample: json.sample, articles: withTopics(articles, await loadTopics()) };
        }
      } catch { /* try the next one */ }
    }
    return { sample: true, articles: [] };
  }

  // Topic cards (热点综述, owner, 2026-12-06): one topic, several first-hand sources (data/topics.published.json). In the
  // list they are articles of format "topic", placed by date; the detail page draws their own evidence (topicHtml).
  async function loadTopics() {
    try {
      const res = await fetch("data/topics.published.json", { cache: "no-cache" });
      return res.ok ? (await res.json()).topics || [] : [];
    } catch { return []; }
  }
  function topicItem(t) {
    const dates = (t.sources || []).map(s => s.published).filter(Boolean).sort();
    return {
      kind: "article", format: "topic", topic: t, id: t.id, title: t.title,
      publisher: `${(t.sources || []).length} 个来源`, platform: "热点综述",
      published: dates[dates.length - 1] || t.made, issue: t.made,
      summary: [{ text: t.summary }],
      // What 听导读 reads after the summary: one passage per group, the same order as on the page ([data-say]).
      content: (t.groups || []).map(g => `${g.title.replace(/（.*）/, "")}：${(g.facts || []).map(f => f.text).join("")}`),
      promotion: (t.promotion || []).map(p => ({ kind: "promo", text: p.text })),
    };
  }
  function withTopics(articles, topics) {
    const out = [...articles];
    for (const t of topics.map(topicItem)) {
      const at = out.findIndex(a => (a.issue || a.published || "") < t.issue);
      out.splice(at < 0 ? out.length : at, 0, t);
    }
    return out;
  }

  // Stored thumbnails (owner's decision, 2026-12-04; scripts/thumbs/build.mjs): small copies, on Signal's own site, of
  // the pictures published cards show, because some networks (mainland China) wait 10+ seconds for the sites' own
  // image hosts. The card keeps the original address (cover_src, avatar_src) for the relay and the abstract-cover
  // rule; the picture shown is the stored copy when there is one.
  const thumbOrig = new Map();   // stored copy -> original address
  let thumbs = null;
  async function useStoredThumbs(articles) {
    if (!thumbs) {
      try { thumbs = await fetch("data/thumbs.json", { cache: "no-cache" }).then(r => (r.ok ? r.json() : {})); } catch { thumbs = {}; }
      for (const [u, f] of Object.entries(thumbs)) thumbOrig.set(f, u);
      for (const k of Object.keys(LOGOS)) LOGOS[k] = thumbs[LOGOS[k]] || LOGOS[k];
      for (const k of Object.keys(BRAND_MARKS)) BRAND_MARKS[k] = thumbs[BRAND_MARKS[k]] || BRAND_MARKS[k];
    }
    for (const a of articles) for (const f of ["cover", "avatar", "brand_mark"]) {
      if (!a[f] || a[`${f}_src`]) continue;
      a[`${f}_src`] = a[f];
      if (thumbs[a[f]]) a[f] = thumbs[a[f]];
    }
  }
  const origOf = src => thumbOrig.get(src) || src;
  window.SignalThumb = u => (thumbs && thumbs[u]) || "";   // a stored copy's address, or "" (saved.js)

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

  // ----------------------------------------------------------
  // Pictures (design review, 2026-12-03). Never a careless crop:
  // - A share image with content is shown whole. Once loaded, its edges are read: if they are one flat colour (a
  //   designed cover on a plain background), the empty space is filled with that colour, so the picture looks
  //   designed for the frame; if the shape is close to the frame's, it fills the frame; otherwise it sits on a soft
  //   blur of itself. (All cover hosts allow reading the pixels; if one does not, the blur is used.)
  // - Thumbnail ladder when there is no content image: the source's own brand imagery (an abstract brand cover with
  //   the brand's mark on it, or the brand's square mark or artwork), then the author's photo, then a Signal tile.
  //   Brand marks are the sources' own icons, linked like the share images, never copied.
  // ----------------------------------------------------------
  const ABSTRACT_COVERS = [/the-demand-for-frontier-intelligence-cover/];  // brand art without content (OpenAI)
  const isAbstract = a => !!a.cover && (a.cover_ok === false || ABSTRACT_COVERS.some(re => re.test(a.cover_src || a.cover)));
  // Lead pictures that did not arrive on this network (owner, 2026-12-03: on some VPNs one image host is out of
  // reach while others load). The lead slot then goes to an article whose picture has already loaded.
  // Before giving up on the lead picture, the page asks for it once more through our own relay (api/img.js, owner's
  // decision 2026-12-03), which fetches it live from the site; only if that fails too does the lead move.
  const badCovers = new Set(), readyCovers = new Set(), warming = new Set(), relayCovers = new Set();
  const coverSrc = c => (relayCovers.has(c) ? `/api/img?u=${encodeURIComponent(origOf(c))}` : c);
  const goodCover = a => !!a.cover && !isAbstract(a) && !badCovers.has(a.cover);
  const BRAND_MARKS = {
    "OpenAI": "https://openai.com/apple-icon.png",
    "Anthropic": "https://www.anthropic.com/images/icons/apple-touch-icon.png",
    "allenai": "https://cdn-avatars.huggingface.co/v1/production/uploads/652db071b62cf1f8463221e2/CxxwFiaomTa1MCX_B7-pT.png",
    "One Useful Thing": "https://substackcdn.com/image/fetch/$s_!_x4x!,f_auto,q_auto:good,fl_progressive:steep/https%3A%2F%2Fbucketeer-e05bbc84-baa3-437e-9518-adb32be77984.s3.amazonaws.com%2Fpublic%2Fimages%2F233e9990-95ea-44ab-afc4-5abfe44f24d4%2Fapple-touch-icon-1024x1024.png",
    "Lenny's Podcast": "https://substackcdn.com/image/fetch/$s_!8MSN!,w_256,c_limit,f_auto,q_auto:good,fl_progressive:steep/https%3A%2F%2Fsubstack-post-media.s3.amazonaws.com%2Fpublic%2Fimages%2F441213db-4824-4e48-9d28-a3a18952cbfc_592x592.png",
  };
  const markOf = a => a.brand_mark || BRAND_MARKS[a.publisher] || "";
  // Avatars that would lower the page (a plain text badge, a rough sketch) are skipped: the Signal tile is used
  // instead. The daily run can mark one on the card (avatar_ok: false); this list covers older cards.
  const POOR_AVATARS = new Set(["涛哥聊Python", "Immerse"]);
  const avatarOk = a => !!a.avatar && a.avatar_ok !== false && !POOR_AVATARS.has(a.publisher);
  const TILE_COLORS = ["#23283B", "#2E2A3E", "#3B2C57", "#1F3A35", "#4A2E2B", "#2C3A45", "#3A3426"];
  const tileHtml = (a, cls = "") => {
    let h = 0;
    for (const c of a.publisher || a.platform || "") h = (h * 31 + c.charCodeAt(0)) >>> 0;
    return `<span class="art-art art-art--tile ${cls}" style="--tile:${TILE_COLORS[h % TILE_COLORS.length]}" aria-hidden="true"><b>${esc(a.publisher || a.platform || "Signal")}</b></span>`;
  };
  const pic = (src, cls, extra = "") => `<img class="${cls}" src="${esc(src)}" alt="" loading="lazy" data-patient="1" referrerpolicy="${refPolicy(src)}" ${extra}>`;
  // On error: if it was the pixel-reading request that failed, load the picture plainly (then fitted by shape only);
  // otherwise use the Signal tile.
  // The retry uses a slightly different address, so img-timeout.js sees that a fallback ran and keeps waiting.
  // With an original address (orig), a picture its host will not deliver on this network is asked for once through
  // Signal's own relay (api/img.js, published pictures only) before the tile; one that hangs (img-timeout.js marks it)
  // goes to the relay at once, since retrying the same host would only hang again (owner, 2026-12-03: mainland China).
  const fallback = (a, cls, orig = "") => `${orig ? `data-orig="${esc(origOf(orig))}" ` : ""}onerror="const o=this.dataset.orig;if(o&&!this.dataset.relay&&(this.dataset.timedout||!this.crossOrigin)){this.dataset.relay=1;this.removeAttribute('crossorigin');this.src='/api/img?u='+encodeURIComponent(o)}else if(this.crossOrigin){this.removeAttribute('crossorigin');this.src=this.src+(this.src.includes('?')?'&':'?')+'sg=1'}else{const f=this.closest('.art-art');f.outerHTML=f.dataset.tile}"`;
  // The picture for an item. Big frames (featured, detail) only ever get a content image.
  const artHtml = (a, cls = "", thumb = false) => {
    if (a.topic) return thumb ? `<span class="art-art art-art--topic ${cls}" aria-hidden="true">${topicMarks(a)}</span>` : "";
    const tileAttr = `data-tile="${esc(tileHtml(a, cls))}"`;
    if (goodCover(a))
      return `<span class="art-art ${cls}" ${tileAttr}>${pic(coverSrc(a.cover), "art-art__bg", `crossorigin="anonymous" onerror="this.removeAttribute('crossorigin');this.onerror=null;this.src=this.src+(this.src.includes('?')?'&':'?')+'sg=1'"`)}${pic(coverSrc(a.cover), "art-art__img", `crossorigin="anonymous" onload="SignalFit(this)" ${fallback(a, cls, relayCovers.has(a.cover) ? "" : a.cover)}`)}</span>`;
    if (!thumb) return "";
    const mark = markOf(a);
    if (isAbstract(a))  // the brand's own abstract art, with its mark on it
      return `<span class="art-art is-cover ${cls}" ${tileAttr}>${pic(a.cover, "art-art__img", fallback(a, cls, a.cover))}${mark ? pic(mark, "art-art__badge", `onerror="this.remove()"`) : ""}</span>`;
    if (mark) return `<span class="art-art is-cover ${cls}" ${tileAttr}>${pic(mark, "art-art__img", fallback(a, cls))}</span>`;
    if (avatarOk(a)) return `<span class="art-art is-cover ${cls}" ${tileAttr}>${pic(a.avatar, "art-art__img", fallback(a, cls, a.avatar))}</span>`;
    return tileHtml(a, cls);
  };
  // A topic card's picture (owner, 2026-12-06), after WeChat's group avatars: its sources' own marks (the publisher's
  // account picture or site icon, stored copies first) filling the tile edge to edge: one whole, two side by side,
  // three as one wide on top and two below, four in a 2 × 2 grid; more than four shows three and +N. A mark that
  // does not load becomes its source letter. Nothing taken from inside the sources.
  function topicMarks(a) {
    const srcs = a.topic.sources || [], shown = srcs.length > 4 ? srcs.slice(0, 3) : srcs;
    const letter = k => `<span class="topic-marks__m">${esc(k)}</span>`;
    const cells = shown.map(s => s.mark
      ? `<img class="topic-marks__m${s.mark_fit === "cover" ? " is-cover" : ""}" src="${esc((thumbs && thumbs[s.mark]) || s.mark)}" alt="" loading="lazy" referrerpolicy="no-referrer"${s.mark_fit === "cover" ? "" : ` onload="SignalTint(this)"`} onerror="this.outerHTML=${esc(JSON.stringify(letter(s.key)))}">`
      : letter(s.key));
    if (srcs.length > 4) cells.push(`<span class="topic-marks__m topic-marks__more">+${srcs.length - 3}</span>`);
    return `<span class="topic-marks topic-marks--${cells.length}">${cells.join("")}</span>`;
  }
  window.SignalTopicMarks = topicMarks;   // saved.js
  window.SignalArtPic = (a, cls) => artHtml(a, cls, true);   // saved.js: 我的 shows the same pictures as the list
  // An icon on white (not a full-bleed picture) gets a light tint of its own main colour behind it, like WeChat's
  // service accounts (solid colour + icon), so the tile keeps its shape on a white page. Stored copies are on
  // Signal's own site, so their pixels can be read; an icon from elsewhere keeps the white.
  window.SignalTint = img => {
    try {
      const c = document.createElement("canvas"), g = c.getContext("2d", { willReadFrequently: true });
      c.width = c.height = 24;
      g.drawImage(img, 0, 0, 24, 24);
      const px = g.getImageData(0, 0, 24, 24).data;
      let r = 0, gr = 0, b = 0, n = 0;
      for (let i = 0; i < px.length; i += 4) {
        const [R, G, B, A] = [px[i], px[i + 1], px[i + 2], px[i + 3]];
        if (A < 128 || Math.max(R, G, B) - Math.min(R, G, B) < 40) continue;   // skip clear, white, grey and black
        r += R; gr += G; b += B; n++;
      }
      if (!n) { img.style.background = "var(--surface-container-high)"; return; }   // a black, white or grey icon: plain grey, so the cell keeps its edge
      const mix = v => Math.round(255 - (255 - v / n) * 0.16);   // 16% of the colour on white
      img.style.background = `rgb(${mix(r)}, ${mix(gr)}, ${mix(b)})`;
    } catch { /* pixels not readable */ }
  };

  // Decide how a content image sits in its frame, from its shape and the colour of its edges.
  window.SignalFit = (img, retried) => {
    const f = img.closest(".art-art");
    if (!f || !img.naturalWidth) return;
    const r = f.getBoundingClientRect();
    const fa = r.width / (r.height || 1), ia = img.naturalWidth / img.naturalHeight;
    let edge = null;
    try {
      const W = 48, H = Math.max(8, Math.round(48 / ia));
      const c = document.createElement("canvas");
      c.width = W; c.height = H;
      const x = c.getContext("2d", { willReadFrequently: true });
      x.drawImage(img, 0, 0, W, H);
      const d = x.getImageData(0, 0, W, H).data;
      const px = [];
      let samples = 0;
      // Transparent pixels are skipped: iOS can hand over a picture's pixels before it is decoded, all (0,0,0,0),
      // which read as a flat black edge and filled the frame black (owner, 2026-12-06).
      const at = (i, j) => { const k = (j * W + i) * 4; samples++; if (d[k + 3] > 200) px.push([d[k], d[k + 1], d[k + 2]]); };
      if (ia > fa) for (let i = 0; i < W; i++) { at(i, 0); at(i, H - 1); }   // bands above and below
      else for (let j = 0; j < H; j++) { at(0, j); at(W - 1, j); }          // bands left and right
      if (px.length < samples / 2) {   // not readable yet: try once more when the picture is decoded, else no fill
        if (!retried && img.decode) { img.decode().then(() => window.SignalFit(img, true)).catch(() => {}); return; }
        throw new Error("edges not readable");
      }
      const mean = [0, 1, 2].map(ch => px.reduce((s, p) => s + p[ch], 0) / px.length);
      const sd = Math.sqrt(px.reduce((s, p) => s + [0, 1, 2].reduce((t, ch) => t + (p[ch] - mean[ch]) ** 2, 0), 0) / (px.length * 3));
      edge = { mean: mean.map(Math.round), sd };
    } catch { /* a host that does not allow reading pixels */ }
    if (edge && edge.sd < 14) {
      f.classList.add("is-fill");
      f.style.background = `rgb(${edge.mean.join(",")})`;
      // A near-white picture on the white page has no edge (owner, 2026-12-06): a hairline, like WeChat's grey border.
      f.classList.toggle("is-pale", edge.mean.every(v => v > 238));
    }
    else if (Math.abs(ia - fa) / fa < 0.2 || f.classList.contains("art-item__art")) f.classList.add("is-cover");  // small squares: a centred crop reads best
    else f.classList.add("is-blur");
  };

  // List: one featured item (the newest with a good picture) and compact rows, flat on the page like a music
  // app's list, about six to a phone screen instead of two.
  // Unread (owner, 2026-12-06), after WeChat's dot: an item added in the last three days that this device has not
  // opened gets a small dot before its title; opening it clears the dot. It replaces the old purple 今天, which sat
  // next to "2 天前发布" and read as a contradiction (added today, published two days ago). Kept on this device only.
  const READ_KEY = "signal.read.v1";
  let readIds;
  try { readIds = new Set(JSON.parse(localStorage.getItem(READ_KEY)) || []); } catch { readIds = new Set(); }
  const fresh = a => {
    if (!a.issue) return false;
    const days = (Date.parse(new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10)) - Date.parse(a.issue)) / 864e5;
    return days >= 0 && days <= 2;
  };
  const unread = a => fresh(a) && !readIds.has(idOf(a));
  const dotHtml = a => (unread(a) ? `<i class="art-dot" aria-label="未读"></i>` : "");
  function markRead(a) {
    if (a.adhoc || readIds.has(idOf(a))) return;
    readIds.add(idOf(a));
    try { localStorage.setItem(READ_KEY, JSON.stringify([...readIds].slice(-500))); } catch {}
    document.querySelectorAll("#articles-list [data-art]").forEach(c => { if (data.articles[+c.dataset.art] === a) c.querySelector(".art-dot")?.remove(); });
  }
  function metaHtml(a) {
    const promo = a.topic ? 0 : promoCount(a);   // a topic's promotion is in its sources: shown on its page, not here
    const parts = a.topic
      ? ["综述", a.publisher, a.published ? `最新来源 ${ago(a.published)}` : ""]
      : [a.publisher, readTime(a), a.published ? agoPub(a.published) : ""];
    return `<div class="art-meta">`
      + `<span class="art-meta__src">${parts.filter(Boolean).map(esc).join(" · ")}</span>`
      + (promo ? `<span class="art-meta__promo">推广 ${promo}</span>` : "")
      + (isSaved(a) ? `<span class="art-meta__saved"><svg viewBox="0 0 24 24" width="11" height="11" fill="currentColor" aria-hidden="true"><path d="M6 3h12v18l-6-3-6 3V3z"/></svg>已收藏</span>` : "")
      + `</div>`;
  }
  const guideOf = a => esc((a.summary || []).map(s => s.text).join(""));
  function featureCard(a, i) {
    const today = new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
    return `<article class="art-feature" data-art="${i}">
      ${artHtml(a, "art-feature__art")}
      <p class="art-feature__kicker">${a.issue === today ? "今日精选" : "精选"} · ${esc(tile(a).short)}</p>
      <h3 class="art-feature__title"${hasChinese(a.title) ? ' lang="zh"' : ""}>${dotHtml(a)}${esc(a.title)}</h3>
      <p class="art-feature__sum">${guideOf(a)}</p>
      ${metaHtml(a)}
    </article>`;
  }
  // The lead when it is a topic card: text first, no picture to stretch. A row of its sources' own marks, the title,
  // the guide, and how many points the sources disagree on (not which: that is on the card).
  // ?topiclead=1 previews an unreviewed topic as the lead, on a local address only (the live site never shows one).
  const TOPIC_LEAD_PREVIEW = /^(localhost|127\.|192\.168\.|10\.|\[::1\])/.test(location.hostname) && /[?&]topiclead=1\b/.test(location.search);
  function topicFeature(a, i) {
    const t = a.topic, srcs = t.sources || [];
    const marks = srcs.slice(0, 5).map(s => s.mark
      ? `<img class="tc-lead__mark${s.mark_fit === "cover" ? " is-cover" : ""}" src="${esc((thumbs && thumbs[s.mark]) || s.mark)}" alt="" loading="lazy" referrerpolicy="no-referrer"${s.mark_fit === "cover" ? "" : ` onload="SignalTint(this)"`} onerror="this.outerHTML='<span class=&quot;tc-lead__mark&quot;>${esc(s.key)}</span>'">`
      : `<span class="tc-lead__mark">${esc(s.key)}</span>`).join("");
    const diffs = (t.diffs || []).length;
    // Compact (owner, 2026-12-06: the tall dark card was too heavy): kicker and marks share a row, two lines of guide,
    // and the source count and the disagreements share the last row.
    return `<article class="art-feature art-feature--topic" data-art="${i}">
      <div class="tc-lead__top">
        <p class="art-feature__kicker">${a.issue === new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10) ? "今日精选" : "精选"} · 综述</p>
        <div class="tc-lead__marks" aria-hidden="true">${marks}${srcs.length > 5 ? `<span class="tc-lead__mark tc-lead__more">+${srcs.length - 5}</span>` : ""}</div>
      </div>
      <h3 class="art-feature__title"${hasChinese(a.title) ? ' lang="zh"' : ""}>${dotHtml(a)}${esc(a.title)}</h3>
      <p class="art-feature__sum">${guideOf(a)}</p>
      <div class="tc-lead__foot"><span>${[`${srcs.length} 个来源`, a.published ? `最新来源 ${ago(a.published)}` : ""].filter(Boolean).map(esc).join(" · ")}</span>${diffs ? `<span class="tc-lead__diff">${diffs} 处说法不一致 ›</span>` : ""}</div>
    </article>`;
  }
  function itemRow(a, i) {
    return `<article class="art-item" data-art="${i}">
      ${artHtml(a, "art-item__art", true)}
      <div class="art-item__main">
        <h3 class="art-item__title"${hasChinese(a.title) ? ' lang="zh"' : ""}>${dotHtml(a)}${esc(a.title)}</h3>
        <p class="art-item__sum">${guideOf(a)}</p>
        ${metaHtml(a)}
      </div>
    </article>`;
  }

  function feedCard(a, i) {
    const p = tile(a);
    const promo = promoCount(a);
    const saved = isSaved(a);
    const meta = [a.publisher, readTime(a), a.published ? agoPub(a.published) : ""].filter(Boolean).map(esc).join(" · ");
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
    const rowMeta = [a.format === "post" ? a.platform : (a.platform || p.short).replace("微信", ""), a.publisher, readTime(a), a.published ? agoPub(a.published) : ""]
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
    const promo = promoCount(a);
    const saved = isSaved(a);
    // The same picture as in the Articles list (artHtml: placed by shape and edge colour, topic marks, the tile),
    // only smaller, so a saved article looks the same here as there.
    const thumb = artHtml(a, "event-card__thumb art-saved__art", true);
    return `<article class="event-card art-card" ${attr}="${i}">
      ${thumb}
      <div class="event-card__body">
        <h3 class="event-card__title">${esc(a.title)}</h3>
        <div class="event-card__meta">
          <span>${esc(a.publisher)}</span>
          ${a.format && a.format !== "article" && a.platform ? `<span class="dot"></span><span>${esc(a.platform)}</span>` : ""}
          ${a.published ? `<span class="dot"></span><span>${agoPub(a.published)}</span>` : ""}
          ${a.length ? `<span class="dot"></span><span>${esc(a.length.split("，")[0])}</span>` : ""}
          ${promo ? `<span class="dot"></span><span class="art-promo">推广 ${promo}</span>` : ""}
        </div>
      </div>
      <button class="event-card__save${saved ? " is-saved" : ""}" data-art-save="${esc(idOf(a))}" aria-label="${saved ? "取消收藏" : "收藏"}" aria-pressed="${saved}">${BOOKMARK(saved)}</button>
    </article>`;
  }

  // ----------------------------------------------------------
  // Paste a link (owner's decision, 2026-12-03; open to everyone the same day): anyone pastes any article's link and gets a guide and an
  // evidence card made on the spot by api/analyze.js, shown in the usual article page and marked "AI 即时分析".
  // The last 10 are kept on this device only.
  // ----------------------------------------------------------
  const ADHOC_STORE = "signal.adhoc.v1";
  // The guide's language for pasted and saved links (owner, 2026-12-07): 中文 by default, English on request.
  const LANG_STORE = "signal.guideLang.v1";
  const guideLang = () => { try { return localStorage.getItem(LANG_STORE) === "en" ? "en" : "zh"; } catch { return "zh"; } };
  const localCards = () => { try { return JSON.parse(localStorage.getItem(ADHOC_STORE) || "[]"); } catch { return []; } };
  const ADHOC_MAX = 30;

  // Synced (owner, 2026-12-06; docs/plan-save-sync.md): on a device with the owner's key, links saved from Chrome's
  // reading list, the extension's button or the paste panel are analysed and kept by api/saved.js, so every device
  // shows them. Visitors and guest keys keep their analyses on this device only, as before.
  let synced = [], syncOn = false, syncTimer = null, syncProblem = "";
  const shortUrl = u => { try { const x = new URL(u); return x.hostname.replace(/^www\./, "") + (x.pathname.length > 1 ? x.pathname : ""); } catch { return u; } };
  // A synced item: a card once its guide is made; until then the saved link (owner, 2026-12-06: save first, analyse
  // when asked), or one being analysed, or one that could not be.
  const siteOf = u => { try { const h = new URL(u).hostname.replace(/^www\./, ""); return /(^|\.)youtube\.com$|^youtu\.be$/.test(h) ? "YouTube" : h; } catch { return ""; } };
  const fromSync = it => it.status === "done" && it.card
    ? { ...it.card, made: it.added, syncId: it.id }
    : { url: it.url, title: it.title || shortUrl(it.url), platform: it.site || siteOf(it.url), made: it.added, syncId: it.id,
        saved: true, state: it.status, problem: it.status === "error" ? (it.error || "出错了") : "" };
  // This device's analyses and the synced ones, newest first, one per link.
  const recentCards = () => {
    const byUrl = new Map();
    for (const c of [...synced.map(fromSync), ...localCards()]) {
      const had = byUrl.get(c.url);
      if (!had || (had.saved && !c.saved)) byUrl.set(c.url, had && !c.syncId ? { ...c, syncId: had.syncId } : c);   // an analysed card wins over the bare link
    }
    return [...byUrl.values()].filter(c => !dropping.has(c.url)).sort((x, y) => (y.made || 0) - (x.made || 0));
  };
  const syncFetch = (method, body, qs = "") => fetch(`/api/saved${qs}`, {
    method, headers: { "X-Signal-Key": readKey(), ...(body ? { "Content-Type": "application/json" } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}),
  });
  async function syncLoad() {
    if (!readKey()) { syncOn = false; return; }
    try {
      const r = await syncFetch("GET");
      if (!r.ok) {   // 403: not the owner's key (says nothing); otherwise the owner is told why, under 我的 · 分析
        syncOn = false;
        const why = r.status === 403 ? "" : ((await r.json().catch(() => ({}))).error || `错误 ${r.status}`);
        syncProblem = why === "storage not set up" ? "服务器还没连上存储（Vercel 里的 Upstash Redis）" : why;
        dispatchEvent(new Event("signal:adhoc"));
        return;
      }
      syncProblem = "";
      synced = (await r.json()).items || [];
      syncOn = true;
      dispatchEvent(new Event("signal:adhoc"));
      clearTimeout(syncTimer);
      if (synced.some(it => it.status === "pending")) syncTimer = setTimeout(syncLoad, 30000);   // check again while one is being analysed
    } catch { /* offline: keep what is shown */ }
  }
  addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") syncLoad(); });

  const keepCard = card => {
    const l = localCards().filter(c => c.url !== card.url);
    l.unshift({ ...card, made: Date.now() });
    try { localStorage.setItem(ADHOC_STORE, JSON.stringify(l.slice(0, ADHOC_MAX))); } catch {}
    dispatchEvent(new Event("signal:adhoc"));   // 我的 → 我的分析 updates its count
    // The owner's devices: keep it on the server too (the card as made, not analysed again).
    if (syncOn) syncFetch("POST", { url: card.url, card, source: "paste" }).then(r => r.ok && r.json()).then(j => { if (j?.item) { synced = [j.item, ...synced.filter(x => x.id !== j.item.id)]; dispatchEvent(new Event("signal:adhoc")); } }).catch(() => {});
  };
  // Making a guide, shown the same way in the paste panel and on a saved link's page (owner, 2026-12-06), after AI
  // research tools: a short list of steps, the running one shimmering, with only what is really known (the
  // article's length and sections, read first in reader mode); no made-up percentage. The model answers in one go,
  // so step 2 shows the seconds so far. A skeleton shows where the guide will appear (on the article page).
  const GP_STEPS = ["读取原文", "写导读和证据卡", "逐字核对原话"];
  const gpHtml = skeleton => `<div class="gp" aria-live="polite"><ol class="gp__steps">${GP_STEPS.map(t => `<li><i></i><span class="gp__t">${t}</span><small></small></li>`).join("")}<li class="gp__leave"><span></span><span>可以先离开，好了会提醒你</span></li></ol>${
    skeleton ? `<div class="gp__skel" aria-hidden="true"><b></b><b></b><b></b><b class="is-short"></b><b class="is-gap"></b><b></b><b class="is-short"></b></div>` : ""}</div>`;
  const peeked = new Map();   // url -> { words, sections } or null, for this visit
  const peekTitles = new Map();   // url -> the article's own title, as the reader-mode fetch found it
  async function peekArticle(url) {
    if (peeked.has(url)) return peeked.get(url);
    let info = null;
    try {
      const r = await fetch(`/api/fulltext?url=${encodeURIComponent(url)}&own=1`, { headers: readKey() ? { "X-Signal-Key": readKey() } : {} });
      if (r.ok) {
        const j = await r.json();
        if (j.title) peekTitles.set(url, j.title);
        const doc = new DOMParser().parseFromString(j.html || "", "text/html").body;
        const text = doc.textContent || "";
        const words = (text.match(/[A-Za-z0-9'’-]+/g) || []).length + Math.round((text.match(/[㐀-鿿]/g) || []).length / 2);
        if (words > 50) info = { words: Math.round(words / 100) * 100 || words, sections: doc.querySelectorAll("h2, h3").length };
      }
    } catch { /* the analysis itself will say what went wrong */ }
    peeked.set(url, info);
    return info;
  }
  function gpRun(box, url, t0 = Date.now()) {
    const li = [...box.querySelectorAll(".gp__steps li")], st = { on: 0, alive: true, sections: 0 };
    const set = (k, cls, detail) => { li[k].className = cls; if (detail != null) li[k].querySelector("small").textContent = detail; };
    const tick = () => {
      if (!st.alive) return;
      if (!box.isConnected) return stop();
      if (st.on !== 1) return;
      const sec = Math.round((Date.now() - t0) / 1000);
      li[1].querySelector("small").textContent = `${sec} 秒`;
      const leave = box.querySelector(".gp__leave span:last-child");
      if (leave && st.est) leave.textContent = sec > st.est[1] ? "比预计久一些，还在写；可以先离开，好了会提醒你" : `预计 ${st.est[0]}–${st.est[1]} 秒，可以先离开，好了会提醒你`;
    };
    // A rough range from the article's length (owner, 2026-12-07: not a fixed "one minute"; the model and the
    // article decide). Only shown once the length is known.
    const estimate = words => { const r5 = n => Math.max(10, Math.round(n / 5) * 5), lo = r5(30 + words * 0.02); return [lo, r5(lo * 1.6)]; };   // first live run: 700 words, 69 s (free model)
    const timer = setInterval(tick, 1000);
    const stop = () => { st.alive = false; clearInterval(timer); };
    set(0, "is-on", "");
    peekArticle(url).then(info => {
      if (!st.alive || st.on !== 0) return;
      set(0, "is-done", info ? `约 ${info.words.toLocaleString()} 词${info.sections ? ` · ${info.sections} 个小节` : ""}` : "");
      st.on = 1; st.sections = info?.sections || 0; st.est = info ? estimate(info.words) : null;
      set(1, "is-on", "");
      li[1].querySelector(".gp__t").textContent = st.sections ? `正在为 ${st.sections} 个小节写导读` : "正在写导读和证据卡";
      tick();
    });
    return {
      done() { stop(); box.querySelector(".gp__leave")?.remove(); [0, 1, 2].forEach(k => set(k, "is-done")); li[1].querySelector(".gp__t").textContent = GP_STEPS[1]; li[1].querySelector("small").textContent = ""; },
      // The same, one tick after another (owner, 2026-12-08: the jump to the result came too suddenly).
      async finish() { stop(); await finishSteps(box); },
      fail(msg) { stop(); box.querySelector(".gp__leave")?.remove(); set(st.on, "is-fail", msg || "没能完成"); },
      stop,
    };
  }
  // Finishing a guide (owner, 2026-12-08: "刷一下跳到页面", nothing showed it had just been made): the steps tick one
  // after another, a beat says it is ready, then the page opens and its parts come in one by one (reveal()).
  const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  const wait = ms => new Promise(r => setTimeout(r, ms));
  async function finishSteps(box) {
    if (!box) return;
    box.querySelector(".gp__leave")?.remove();
    const li = [...box.querySelectorAll(".gp__steps li")];
    if (li[1]) { li[1].querySelector(".gp__t").textContent = GP_STEPS[1]; li[1].querySelector("small").textContent = ""; }
    for (const l of li) {
      if (l.classList.contains("is-done")) continue;
      l.className = "is-done";
      await wait(calm() ? 0 : 170);
    }
  }
  let revealNext = false;
  function reveal() {
    const root = $("#article-scroll");
    const parts = [...root.children].flatMap(el => (el.id === "article-evidence" ? [...el.children] : [el]))
      .filter(el => !el.classList.contains("hidden") && el.getClientRects().length);
    parts.forEach((el, i) => el.style.setProperty("--ri", Math.min(i, 14)));
    root.classList.remove("is-reveal");
    void root.offsetWidth;   // restart the animation if it is already there
    root.classList.add("is-reveal");
    clearTimeout(reveal.t);
    reveal.t = setTimeout(() => root.classList.remove("is-reveal"), 1800);
  }
  // On a saved link's page: no guide yet, and the button to make one.
  // A reason a reader can read: anything technical (English, codes) becomes a plain sentence.
  const plainError = e => (!e || /[A-Za-z]{6,}/.test(String(e).replace(/https?:\/\/\S+/g, "")) && !/[一-鿿]/.test(String(e)) ? "生成导读时出错了，稍后再试" : String(e));
  const savedBlock = a => `<div class="saved-noguide">
      <h3>还没有导读</h3>
      <p>想先判断值不值得读，让 Signal 写一份导读，每句原话都能核对。通常一分钟左右，长文会久一些。</p>
      ${a.problem && a.state !== "pending" ? `<p class="saved-problem">${esc(/生成导读/.test(plainError(a.problem)) ? plainError(a.problem) : `没能生成导读：${plainError(a.problem)}`)}</p>` : ""}
      ${a.state === "pending" ? gpHtml(true) : `<button class="saved-guide" data-detail-guide>${a.problem ? "重试" : "生成导读"}</button>`}
    </div>`;
  // While a saved link's guide is made, its page shows the same progress as the paste panel (gpRun).
  function showGuideProgress(url, t0) {
    const box = $("#article-evidence .gp");
    if (box) gpRun(box, url, t0);
  }
  const guideStarted = new Map();   // url -> when its guide was asked for, so the page can come back to the same progress
  // Make the guide for a saved link (owner's devices), when asked. The card is kept on the server with the link.
  // Save a pasted link without analysing it (owner, 2026-12-07): like the extension's button, the link goes to
  // 稍后看 and the guide is made when asked. The owner's devices keep it on the server (api/saved.js, synced);
  // anyone else keeps it in this browser only. Nothing is sent to a model.
  async function saveLink(raw) {
    const url = String(raw || "").trim();
    if (!/^https?:\/\/\S+\.\S+/.test(url)) { paste.state.textContent = "请粘贴一个以 http 或 https 开头的完整链接。"; return; }
    const seen = recentCards().find(c => c.url === url);
    const done = () => {
      paste.input.value = ""; paste.state.textContent = "";
      paste.box.classList.add("hidden"); paste.back.classList.add("hidden");
      dispatchEvent(new Event("signal:adhoc"));
      notice("已存进「稍后看」", "去看看", () => document.querySelector('.nav-btn[data-nav="saved"]')?.click());
    };
    if (seen) { paste.state.textContent = "这篇已经在「稍后看」里了。"; return; }
    if (syncOn) {
      try {
        const r = await syncFetch("POST", { url, source: "paste" });
        const j = await r.json().catch(() => ({}));
        if (!j.item) { paste.state.textContent = "没能存进来，稍后再试"; return; }
        synced = [j.item, ...synced.filter(x => x.id !== j.item.id)];
        done();
      } catch { paste.state.textContent = "网络出错，没能存进来"; }
      return;
    }
    const l = localCards().filter(c => c.url !== url);
    l.unshift({ url, title: shortUrl(url), platform: siteOf(url), saved: true, state: "saved", made: Date.now() });
    try { localStorage.setItem(ADHOC_STORE, JSON.stringify(l.slice(0, ADHOC_MAX))); } catch {}
    done();
    // Its own title, when the reader-mode fetch finds one (the same fetch the progress steps use later).
    peekArticle(url).then(() => {
      const t = peekTitles.get(url);
      if (!t) return;
      const m = localCards().map(c => (c.url === url && c.saved ? { ...c, title: t } : c));
      try { localStorage.setItem(ADHOC_STORE, JSON.stringify(m)); } catch {}
      dispatchEvent(new Event("signal:adhoc"));
    });
  }
  // A 最新 video in 稍后看 (owner, 2026-12-07): saved from its player, or kept once its guide was asked for. Stored
  // like any saved link (the owner's devices: api/saved.js, synced; others: this browser), opened in the video player.
  const ytId = u => (String(u || "").match(/(?:youtube\.com\/watch\?v=|youtu\.be\/)([\w-]{11})/) || [])[1] || "";
  const ytUrl = id => `https://www.youtube.com/watch?v=${id}`;
  async function saveVideo({ id, title, channel }, quiet = false) {
    const url = ytUrl(id);
    if (recentCards().some(c => c.url === url)) return true;
    const said = () => { dispatchEvent(new Event("signal:adhoc")); if (!quiet) notice("已存进「稍后看」", "去看看", () => document.querySelector('.nav-btn[data-nav="saved"]')?.click()); };
    if (syncOn) {
      try {
        const r = await syncFetch("POST", { url, title, source: "video" });
        const j = await r.json().catch(() => ({}));
        if (!j.item) return false;
        synced = [j.item, ...synced.filter(x => x.id !== j.item.id)];
        said(); return true;
      } catch { return false; }
    }
    const l = localCards().filter(c => c.url !== url);
    l.unshift({ url, title: title || "YouTube 视频", platform: channel || "YouTube", saved: true, state: "saved", made: Date.now() });
    try { localStorage.setItem(ADHOC_STORE, JSON.stringify(l.slice(0, ADHOC_MAX))); } catch {}
    said(); return true;
  }
  const setLocal = (url, patch) => {
    const m = localCards().map(c => (c.url === url ? { ...c, ...patch } : c));
    try { localStorage.setItem(ADHOC_STORE, JSON.stringify(m)); } catch {}
  };
  // The guide for a link saved on this device only (visitors, guest keys): made by api/analyze.js as in the paste
  // panel, then kept in place of the bare link.
  async function analyseLocal(url) {
    const it = localCards().find(c => c.url === url && c.saved);
    if (!it || it.state === "pending") return;
    setLocal(url, { state: "pending", problem: "" });
    dispatchEvent(new Event("signal:adhoc"));
    guideStarted.set(url, Date.now());
    if (current?.saved && current.url === url) { current.state = "pending"; current.problem = ""; $("#article-evidence").innerHTML = savedBlock(current); showGuideProgress(url, guideStarted.get(url)); }
    let problem = "";
    try {
      const res = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(readKey() ? { "X-Signal-Key": readKey() } : {}) },
        body: JSON.stringify({ url, lang: guideLang() }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok) {
        keepCard({ ...json, made: it.made });
        if (watchingPage(url)) { await finishSteps($("#article-evidence .gp")); await wait(calm() ? 200 : 500); revealNext = true; openCard(json); }
        else guideReady(json);
        return;
      }
      problem = plainError(json.error || `出错了（${res.status}）`);
    } catch { problem = "网络出错"; }
    setLocal(url, { state: "error", problem });
    if (current?.saved && current.url === url) { current.state = "error"; current.problem = problem; $("#article-evidence").innerHTML = savedBlock(current); }
    else toast(problem);
    dispatchEvent(new Event("signal:adhoc"));
  }
  async function analyseSaved(url) {
    const it = synced.find(x => x.url === url);
    if (!it) return analyseLocal(url);
    if (it.status === "pending") return;
    it.status = "pending";
    dispatchEvent(new Event("signal:adhoc"));
    guideStarted.set(url, Date.now());
    if (current?.saved && current.url === url) { current.state = "pending"; current.problem = ""; $("#article-evidence").innerHTML = savedBlock(current); showGuideProgress(url, guideStarted.get(url)); }
    try {
      const r = await syncFetch("POST", { url, analyse: true, lang: guideLang() });
      const j = await r.json().catch(() => ({}));
      const failed = { status: "error", error: j.error || `出错了（${r.status}）` };
      synced = synced.map(x => (j.item ? (x.id === j.item.id ? j.item : x) : (x.url === url ? { ...x, ...failed } : x)));
      if (j.item?.status === "done") {
        if (watchingPage(url)) { await finishSteps($("#article-evidence .gp")); await wait(calm() ? 200 : 500); revealNext = true; openCard(fromSync(j.item)); }   // still on its page: show the guide there
        else guideReady(fromSync(j.item));
      }
      else if (!(current?.saved && current.url === url)) toast(plainError(j.error || j.item?.error));
    } catch {
      synced = synced.map(x => (x.url === url ? { ...x, status: "error", error: "网络出错" } : x));
      toast("网络出错，导读没有生成");
    }
    const now = synced.find(x => x.url === url);
    if (current?.saved && current.url === url && now?.status !== "done") {   // still on its page: say what happened
      current.state = now?.status || "error"; current.problem = now?.error || "";
      $("#article-evidence").innerHTML = savedBlock(current);
    }
    dispatchEvent(new Event("signal:adhoc"));
  }
  // Deleting (owner, 2026-12-06), after mail and photo apps: it leaves the list at once, with 已删除 · 撤销 for five
  // seconds; only then is it removed, on this device and on the server. Closing the page in between keeps it.
  const dropping = new Map();   // url -> timer
  const dropCard = url => {
    clearTimeout(dropping.get(url));
    dropping.set(url, setTimeout(() => {
      dropping.delete(url);
      try { localStorage.setItem(ADHOC_STORE, JSON.stringify(localCards().filter(c => c.url !== url))); } catch {}
      const s = synced.find(x => x.url === url || x.card?.url === url);
      if (s) { synced = synced.filter(x => x !== s); syncFetch("DELETE", null, `?id=${s.id}`).catch(() => {}); }
      dispatchEvent(new Event("signal:adhoc"));
    }, 5000));
    dispatchEvent(new Event("signal:adhoc"));
    notice("已删除", "撤销", () => { clearTimeout(dropping.get(url)); dropping.delete(url); dispatchEvent(new Event("signal:adhoc")); }, 5000);
  };
  let paste = null, pasteBusy = false;
  function pasteEl() {
    if (paste) return paste;
    // At the app level, like the place picker, so it covers the tab bar from its first frame (inside the article page
    // it sat above the tab bar, which then vanished when the field took focus: a visible flash).
    const host = document.querySelector(".device");
    host.insertAdjacentHTML("beforeend", `
      <div class="drawer-backdrop hidden" data-paste-back></div>
      <div class="drawer paste hidden" role="dialog" aria-label="添加一篇文章">
        <div class="drawer__handle"></div>
        <div class="paste__head"><b>添加一篇文章</b>
          <button class="icon-btn" data-paste-close aria-label="关闭"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
        </div>
        <p class="paste__hint">粘贴任意一篇文章的链接：先存进「我的 · 稍后看」，想读时再生成导读；也可以现在就生成，通常一分钟左右。导读用<span class="paste__langname">中文</span>写（可在「我的 · 设置」里改），由 AI 即时生成，不经人工审核。</p>
        <form class="paste__form" novalidate>
          <input id="paste-url" type="url" inputmode="url" enterkeyhint="go" placeholder="https://" autocomplete="off" autocapitalize="off" spellcheck="false">
          <div class="paste__acts">
            <button class="paste__save" type="button" data-paste-save>存进稍后看</button>
            <button class="paste__go" type="submit">生成导读</button>
          </div>
        </form>
        <p class="paste__more">在浏览器里看到好文章，也能一键存 · <button type="button" data-paste-setup>怎么设置<i class="chev" aria-hidden="true"></i></button></p>
        <div class="paste__gp hidden"></div>
        <p class="paste__state" aria-live="polite"></p>
      </div>`);
    paste = {
      box: host.querySelector(".drawer.paste"), back: host.querySelector("[data-paste-back]"),
      input: host.querySelector("#paste-url"), state: host.querySelector(".paste__state"), progress: host.querySelector(".paste__gp"),
      go: host.querySelector(".paste__go"),
    };
    const close = () => { paste.box.classList.add("hidden"); paste.back.classList.add("hidden"); };   // generating goes on
    addEventListener("keydown", e => { if (e.key === "Escape" && !paste.box.classList.contains("hidden")) close(); });
    paste.back.addEventListener("click", close);
    host.querySelector("[data-paste-close]").addEventListener("click", close);
    host.querySelector("[data-paste-setup]").addEventListener("click", () => { close(); window.SignalSaveGuide?.(() => openPaste({ keep: true })); });
    host.querySelector(".paste__form").addEventListener("submit", e => { e.preventDefault(); analyse(paste.input.value); });
    host.querySelector("[data-paste-save]").addEventListener("click", () => saveLink(paste.input.value));
    const showLang = () => { host.querySelector(".paste__langname").textContent = guideLang() === "en" ? "英文" : "中文"; };
    showLang();
    paste.showLang = showLang;   // also on each opening: settings may have changed it
    return paste;
  }
  function openPaste(opts = {}) {
    const p = pasteEl();   // analysed links are listed under 我的 · 稍后看, not here (owner, 2026-12-07)
    if (!opts.keep) p.state.textContent = "";
    p.showLang?.();
    p.back.classList.remove("hidden");
    requestAnimationFrame(() => p.box.classList.remove("hidden"));
    setTimeout(() => p.input.focus(), 250);
  }
  function openCard(card) {
    if (!card) return;
    if (card.syncId) syncFetch("POST", { open: card.syncId }).catch(() => {});
    // A saved link without a guide (owner, 2026-12-06): its own simple page, to read the original in the drawer or
    // to ask for a guide first.
    if (card.saved) card = { kind: "article", format: "blog", adhoc: true, saved: true, url: card.url, title: card.title, publisher: card.platform,
      platform: card.platform, summary: [], made: card.made, syncId: card.syncId, state: card.state, problem: card.problem };
    let i = data.articles.findIndex(a => a.adhoc && a.url === card.url);
    if (i < 0) { data.articles.push({ ...card }); i = data.articles.length - 1; }
    else data.articles[i] = { ...card };
    paste?.box.classList.add("hidden");
    paste?.back.classList.add("hidden");
    openArticle(i);
  }
  // A notice with one button, for when the panel was closed while the card was being made.
  window.SignalNotice = (...a) => notice(...a);   // videos.js: the same notice for a finished video guide
  function notice(text, label, act, ms = 9000, closable = false) {
    let n = document.querySelector(".atoast");
    if (!n) {
      n = document.createElement("div");
      n.className = "atoast";
      n.setAttribute("role", "status");
      document.querySelector(".device").appendChild(n);
    }
    n.innerHTML = `<span></span><button type="button"></button>${closable ? `<button type="button" class="atoast__x" aria-label="关闭"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button>` : ""}`;
    n.querySelector("span").textContent = text;
    n.querySelector("button").textContent = label;
    n.querySelector("button").onclick = () => { n.classList.remove("is-on"); act(); };
    const x = n.querySelector(".atoast__x");
    if (x) x.onclick = () => { clearTimeout(n._t); n.classList.remove("is-on"); };
    requestAnimationFrame(() => n.classList.add("is-on"));
    clearTimeout(n._t);
    n._t = setTimeout(() => n.classList.remove("is-on"), ms);
  }
  // A guide that finishes while the reader is elsewhere never takes over the screen (owner, 2026-12-07): a notice
  // offers 去阅读 or ✕, and stays a while. It opens by itself only on the page or panel the reader is still watching.
  const guideReady = (card, text = "导读已生成") => notice(text, "去阅读", () => { revealNext = true; openCard(card); }, 20000, true);
  const watchingPage = url => document.visibilityState === "visible" && detail.classList.contains("is-active") && current?.saved && current.url === url;
  async function analyse(raw) {
    const url = String(raw || "").trim();
    if (pasteBusy) return;
    if (!/^https?:\/\/\S+\.\S+/.test(url)) { paste.state.textContent = "请粘贴一个以 http 或 https 开头的完整链接。"; return; }
    pasteBusy = true;
    paste.go.disabled = true;
    const btn = list.querySelector("[data-art-paste]");
    btn?.classList.add("is-busy");
    const panelOpen = () => !paste.box.classList.contains("hidden");
    const t0 = Date.now();
    // Progress (owner, 2026-12-05: make the wait visible; 2026-12-06: the same steps as on a saved link's page).
    const prog = paste.progress;
    prog.innerHTML = gpHtml(false);
    prog.classList.remove("hidden");
    paste.state.textContent = "";
    const gp = gpRun(prog.querySelector(".gp"), url, t0);
    try {
      const res = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(readKey() ? { "X-Signal-Key": readKey() } : {}) },
        body: JSON.stringify({ url, lang: guideLang() }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg = json.error || `出错了（${res.status}）`;
        gp.fail(msg);
        if (!panelOpen()) notice(msg, "重试", () => { openPaste(); paste.input.value = url; });
        return;
      }
      keepCard(json);
      await gp.finish();
      paste.state.innerHTML = `<span class="paste__ready">导读已生成</span>${esc(json.title || "")}`;
      await wait(calm() ? 400 : 1000);   // a beat to see it is done, and what
      prog.classList.add("hidden");
      paste.input.value = "";
      paste.state.textContent = "";
      pasteBusy = false;
      // Still watching the panel: open it. Gone elsewhere: say it is ready, and open it only when asked.
      if (panelOpen() && document.visibilityState === "visible") { revealNext = true; openCard({ ...json, fresh: true }); }
      else guideReady({ ...json, fresh: true }, "导读已生成，在「稍后看」里");
    } catch {
      gp.fail("网络出错，没能连上服务器");
      if (!panelOpen()) notice("网络出错，导读没有生成", "重试", () => { openPaste(); paste.input.value = url; });
    } finally {
      gp.stop();
      pasteBusy = false;
      paste.go.disabled = false;
      btn?.classList.remove("is-busy");
    }
  }
  list.querySelector("[data-art-paste]")?.classList.remove("hidden");   // open to everyone (owner, 2026-12-03)
  // The note's link opens 我的 · 分析.
  document.addEventListener("click", e => {
    if (!e.target.closest("[data-open-analyses]")) return;
    document.querySelector('.nav-btn[data-nav="saved"]')?.click();
    setTimeout(() => document.querySelector('[data-saved-kind="analyses"]')?.click(), 300);
  });

  // Typing (owner, 2026-12-03): on a phone the keyboard pushed the tab bar up into the middle of the page. While a
  // text field has focus, the tab bar steps aside and the page reaches the bottom.
  document.addEventListener("focusin", e => {
    if (e.target.matches?.("input:not([type=checkbox]):not([type=radio]), textarea")) document.documentElement.classList.add("kb-open");
  });
  document.addEventListener("focusout", () => setTimeout(() => {
    if (!document.activeElement?.matches?.("input, textarea")) document.documentElement.classList.remove("kb-open");
  }, 60));

  // Search, in place (owner, 2026-12-03): the header turns into a field; the list below narrows as you type, over
  // title, publisher, guide and type. 取消 clears it. The events search looks the same (index.html .sbar).
  let query = "";
  const headEl = list.querySelector(".art-head"), qEl = list.querySelector("#art-q");
  function searchOpen(on) {
    headEl.classList.toggle("is-searching", on);
    list.querySelector("#art-search").classList.toggle("hidden", !on);
    if (on) setTimeout(() => qEl.focus(), 30);
    else { qEl.value = ""; qEl.blur(); if (query) { query = ""; renderList(); } }
  }
  qEl.addEventListener("input", () => { query = qEl.value.trim().toLowerCase(); renderList(); });
  qEl.addEventListener("keydown", e => { if (e.key === "Enter") qEl.blur(); if (e.key === "Escape") searchOpen(false); });
  const hay = a => [a.title, a.publisher, a.type, ...(a.summary || []).map(x => x.text)].join(" ").toLowerCase();

  function renderList() {
    const arts = data.articles;
    const fmt = a => a.format || "article";
    // Domains (owner, 2026-12-11): after 综述, only those some item has, in the fixed order.
    const doms = DOMAINS.filter(d => arts.some(a => !a.adhoc && (a.domains || []).includes(d)));
    $("#articles-chips").innerHTML = FILTERS.filter(([id]) => id === "all" || arts.some(a => fmt(a) === id))
      .map(([id, label]) => chip(id, label, filter === id)).join("")
      + doms.map(d => chip(`d:${d}`, DOMAIN_SHORT[d] || d, filter === `d:${d}`)).join("");
    const pass = a => filter === "all" || (filter.startsWith("d:") ? (a.domains || []).includes(filter.slice(2)) : fmt(a) === filter);
    const hiddenId = a => "article:" + idOf(a);
    const hidden = arts.filter(a => window.SignalStore.has("hidden", hiddenId(a)));
    const shown = arts.map((a, i) => [a, i]).filter(([a]) => !a.adhoc && pass(a) && !hidden.includes(a)
      && (!query || query.split(/\s+/).every(w => hay(a).includes(w))));
    // The newest item with a good picture leads; the rest follow in order. Search results are a plain list.
    // A topic card made today and reviewed leads instead (owner, 2026-12-06: content first; a topic is the day's hot
    // story). Only on the day it is made, and only reviewed, since the lead is the most visible place.
    const today = new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
    const topicLead = filter === "all" && !query
      ? shown.find(([a]) => a.topic && a.issue === today && (a.topic.reviewed || TOPIC_LEAD_PREVIEW)) : null;
    const lead = topicLead || (filter === "all" && !query
      ? shown.find(([a]) => goodCover(a) && readyCovers.has(a.cover)) || shown.find(([a]) => goodCover(a)) : null);
    $("#articles-list").innerHTML = (lead ? (lead[0].topic ? topicFeature(lead[0], lead[1]) : featureCard(lead[0], lead[1])) : "")
      + shown.filter(x => x !== lead).map(([a, i]) => itemRow(a, i)).join("")
      + (hidden.length ? `<button class="list-hidden" data-art-unhide>已隐藏 ${hidden.length} 条不感兴趣的内容 · 恢复</button>` : "");
    $("#articles-empty").classList.toggle("hidden", shown.length > 0);
    $("#articles-empty-text").textContent = query ? `没有找到和「${qEl.value.trim()}」有关的文章。` : "这周还没有精选文章。";
    $("#articles-sample").classList.toggle("hidden", !data.sample);
    markCurrent();
    watchLead(lead, shown);
  }
  // The first thing a new visitor sees is the lead picture, so it does not get the usual 15 s of patience: the next
  // few candidates load alongside it, and if it has not arrived after 3.5 s (or fails) the lead moves to one that has.
  let leadTimer = null;
  function watchLead(lead, shown) {
    clearTimeout(leadTimer);
    shown.filter(([a]) => goodCover(a) && !readyCovers.has(a.cover)).slice(0, 5).forEach(([a]) => {
      if (warming.has(a.cover)) return;
      warming.add(a.cover);
      const p = new Image();
      p.crossOrigin = "anonymous";   // the same mode as the cards, so the browser can reuse it
      p.referrerPolicy = refPolicy(a.cover);
      p.onload = () => readyCovers.add(a.cover);
      p.src = a.cover;
    });
    if (!lead || lead[0].topic) return;   // a topic lead has no picture to wait for
    const cover = lead[0].cover;
    const img = $("#articles-list .art-feature .art-art__img");
    const fail = () => {
      if (badCovers.has(cover) || readyCovers.has(cover)) return;
      if (!relayCovers.has(cover)) { relayCovers.add(cover); renderList(); return; }   // try once through the relay
      badCovers.add(cover);
      renderList();
    };
    if (!img || (img.complete && !img.naturalWidth)) return fail();
    if (img.complete) return;
    img.addEventListener("load", () => { readyCovers.add(cover); clearTimeout(leadTimer); });
    img.addEventListener("error", fail);
    leadTimer = setTimeout(() => { if (!img.complete || !img.naturalWidth) fail(); }, relayCovers.has(cover) ? 9000 : 3500);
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
  // Term explanations (名词解释): shared with the video cards, in terms.js.
  window.SignalTerms?.bind(detail);

  function openArticle(i) {
    const a = data.articles[i];
    if (!a) return;
    const p = tile(a);
    current = a;
    markRead(a);
    stopAudio();
    renderTop(a);
    $("#article-title").textContent = a.title;
    $("#article-title").lang = hasChinese(a.title) ? "zh" : "en";
    const promo = promoCount(a);
    $("#article-tags").innerHTML = [
      a.format && a.format !== "article" && !a.saved ? `<span class="tag tag--source ${p.cls}">${esc(p.short)}</span>` : "",  // say what it is (unknown for a saved link)
      a.saved ? "" : `<span class="tag${a.format && a.format !== "article" ? "" : ` tag--source ${p.cls}`}">${esc(a.platform || "文章")}</span>`,
      a.adhoc && !a.saved ? `<span class="tag art-tag--adhoc">AI 即时分析</span>` : "",
      ...(a.domains || []).map(d => `<span class="tag art-tag--domain">${esc(d)}</span>`),
      promo ? `<button class="tag art-tag--promo" data-art-promo aria-expanded="false">推广 ${promo}<svg class="tag__caret" viewBox="0 0 10 10" aria-hidden="true"><path d="M2 3.5l3 3 3-3" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg></button>` : "",
    ].join("");
    // Promotion is a fact field (PRD §6) but rarely matters to a reader: it opens from the tag instead of a section.
    const promoBox = $("#article-promo");
    promoBox.classList.add("hidden");
    promoBox.innerHTML = promo ? `<p class="art-promo-list__title">原文里的推广信息</p><ul>${(a.promotion || []).filter(p => p.kind === "promo")
      .map(p => `<li>${window.SignalEvidence ? window.SignalEvidence.rich(p.text, a) : esc(p.text)}</li>`).join("")}</ul>` : "";
    // Where an analysed article is kept (owner, 2026-12-05: leaving it should not feel like losing it).
    let keepNote = $("#article-adhoc-note");
    if (!keepNote) { $("#article-tags").insertAdjacentHTML("afterend", `<p class="art-adhoc-note" id="article-adhoc-note"></p>`); keepNote = $("#article-adhoc-note"); }
    // Only right after a paste analysis (owner, 2026-12-06: anything else repeats what the page already says).
    const showKeep = a.adhoc && a.fresh;
    keepNote.classList.toggle("hidden", !showKeep);
    keepNote.innerHTML = showKeep ? `已保存在<button type="button" data-open-analyses>「我的 · 稍后看」</button>，随时可以回来看。${syncOn ? "在你的设备之间同步。" : "只存在这台设备上。"}` : "";
    $("#article-who").textContent = a.publisher || "";
    $("#article-platform").textContent = a.platform || "";
    const months = a.published ? monthsAgo(a.published) : null;
    $("#article-date").textContent = a.published ? `${a.published} 发布` : a.saved && a.made ? `${new Date(a.made).toLocaleDateString("zh-CN", { month: "long", day: "numeric" })}存入` : "";
    $("#article-length").textContent = [a.published ? ago(a.published) : "", a.length || ""].filter(Boolean).join(" · ");
    const old = $("#article-old");
    old.textContent = OLD_NOTICE;
    old.classList.toggle("hidden", !(months > 12));
    $("#article-summary").textContent = (a.summary || []).map(s => s.text).join("");
    $("#article-evidence").innerHTML = a.saved ? savedBlock(a) : window.SignalEvidence ? window.SignalEvidence.evidenceHtml(a) : "";
    window.SignalTerms?.hide(detail);
    window.SignalTerms?.mark([$("#article-summary"), $("#article-evidence")], a.terms);
    addAskButtons(a);
    if (a.saved && a.state === "pending") showGuideProgress(a.url, guideStarted.get(a.url) || Date.now());
    const open = $("#article-open");
    closeReader(true);
    if (a.url) {
      open.href = a.url;
      open.classList.remove("is-off");
      open.dataset.reader = canRead(a) ? "1" : "";
      open.querySelector("span").textContent = a.saved ? "读原文" : canRead(a) && (readKey() || a.adhoc) ? "读全文" : (OPEN_LABEL[a.format] || "读原文");
    } else {
      open.removeAttribute("href");
      open.classList.add("is-off");
      open.querySelector("span").textContent = "示例条目，没有原文";
    }
    open.classList.toggle("hidden", !!a.topic);   // a topic card has no single original: its sources are linked inside
    if (a.topic) showTopic(a);
    detail.querySelector("[data-art-speak]")?.classList.toggle("hidden", !!a.saved || a.lang === "en");   // no guide yet; the guide voice is Chinese
    updateDetailSave();
    detail.querySelector("[data-art-save-detail]").classList.toggle("hidden", !!a.adhoc);   // kept under 最近分析 instead
    listenLabel();
    markCurrent();
    window.SignalPlayer?.rebind();
    $("#article-scroll").scrollTop = 0;
    showScreen("article");
    if (revealNext) { revealNext = false; requestAnimationFrame(reveal); }
    // A hidden page ignores scrollTop, so coming from another tab the last article's position came back (found in
    // the README screenshots, 2026-12-04): reset again once it is showing.
    requestAnimationFrame(() => { $("#article-scroll").scrollTop = 0; });
  }

  // ----------------------------------------------------------
  // 问 AI (owner, 2026-12-13): a section raises a question the article does not answer, and the reader's own AI can.
  // One tap copies that section's guide, its facts with the original words, and the link, ready to paste; the
  // reader only adds the question. Signal runs no chat and sends nothing anywhere.
  // ----------------------------------------------------------
  function addAskButtons(a) {
    if (a.saved || a.topic || !a.sections?.length) return;
    const ol = $("#article-evidence").querySelector(".vp__sections");
    if (!ol) return;
    // A button on every section was noisy (owner, 2026-12-13): on a phone a section is long-pressed, like a card in
    // the lists, and one line by the heading says so. With a mouse or keyboard the button shows on the section in use.
    ol.previousElementSibling?.insertAdjacentHTML("beforeend", `<span class="ask-hint">长按一节可问 AI</span>`);
    [...ol.children].forEach((li, k) => {
      const name = a.sections[k]?.h || `第 ${k + 1} 节`;
      li.dataset.section = k;
      li.insertAdjacentHTML("afterbegin", `<button type="button" class="ask-ai" data-ask="${k}" aria-label="复制「${esc(name)}」这一节，去问 AI">问 AI</button>`);
    });
  }
  window.SignalPress?.attach($("#article-evidence"), {
    selector: ".vp__sections > li[data-section]",
    actions: () => [{ id: "ask", label: "复制这一节，去问 AI", icon: "ask" }],
    onAction: li => askAi(+li.dataset.section),
  });
  // iOS answers a hold on unselectable text by selecting the rest of the page: nothing is selectable while a finger is
  // on a section, and the rest of the page stays selectable otherwise.
  {
    const root = document.documentElement;
    let t = null;
    $("#article-evidence").addEventListener("pointerdown", e => {
      if (e.pointerType === "mouse" || !e.target.closest(".vp__sections > li[data-section]")) return;
      clearTimeout(t);
      root.classList.add("is-holding");
    });
    const release = () => { clearTimeout(t); t = setTimeout(() => root.classList.remove("is-holding"), 400); };
    addEventListener("pointerup", release);
    addEventListener("pointercancel", release);
  }
  function askText(a, k) {
    const sec = a.sections[k];
    const inSection = /（§?([^）]+)）\s*$/, same = h => (h || "").trim().toLowerCase();
    const withOriginal = t => {   // our Chinese, then the original words it rests on
      const words = [...String(t).matchAll(/\{a:([^}]*)\}/g)].map(m => `“${m[1]}”`).join(" ");
      return strip(t) + (words ? `（原文：${words}）` : "");
    };
    const facts = (a.content || []).filter(f => typeof f === "string" && same(f.match(inSection)?.[1]) === same(sec.h));
    return [
      "我在读一篇文章的中文导读（AI 概括，不是全文），想就其中一节继续了解。",
      "",
      `文章：${a.title}`,
      `来源：${[a.publisher, a.published ? `${a.published} 发布` : ""].filter(Boolean).join("，")}`,
      `原文：${a.url}`,
      "",
      `我读到的这一节：${sec.h || `第 ${k + 1} 节`}`,
      withOriginal(sec.text),
      ...facts.map(f => `- ${withOriginal(f)}`),
      "",
      "请联网查证并附上来源，分清哪些来自这篇文章，哪些是你补充的。",
      "",
      "我想问：",
    ].join("\n");
  }
  async function copyText(text) {
    try { await navigator.clipboard.writeText(text); return true; } catch { /* older in-app browsers: the old way */ }
    const box = document.createElement("textarea");
    box.value = text;
    box.readOnly = true;
    box.style.cssText = "position:fixed;top:0;left:0;opacity:0;font-size:16px";
    document.body.appendChild(box);
    box.select();
    box.setSelectionRange(0, text.length);
    let ok = false;
    try { ok = document.execCommand("copy"); } catch { /* reported below */ }
    box.remove();
    return ok;
  }
  detail.addEventListener("click", e => {
    const b = e.target.closest("[data-ask]");
    if (b) askAi(+b.dataset.ask);
  });
  async function askAi(k) {
    if (!current?.sections?.[k]) return;
    if (!await copyText(askText(current, k))) { toast("没能复制，请再试一次"); return; }
    // Claude does not open in mainland China, so readers there only get the first half (same time zones as videos.js).
    let cn = false;
    try { cn = /^(Asia\/(Shanghai|Chongqing|Chungking|Harbin|Urumqi|Kashgar)|PRC)$/.test(Intl.DateTimeFormat().resolvedOptions().timeZone); } catch { /* unknown */ }
    if (cn) notice("这一节已复制，粘贴到你常用的 AI，再写上问题", "知道了", () => {});
    else notice("这一节已复制，粘贴到你常用的 AI，再写上问题", "打开 Claude", () => window.open("https://claude.ai/new", "_blank", "noopener"));
  }

  // ----------------------------------------------------------
  // Topic cards: the article page's own parts (tags, byline, guide, promotion behind its tag, evidence panel), with
  // the evidence drawn from several sources. Each line names its source by letter; 原文↗ opens that source in the
  // reading drawer at the sentence (sources marked "drawer"), a time opens the video there.
  // ----------------------------------------------------------
  const srcKey = k => `<span class="src-key">${esc(k)}</span>`;
  const atTime = (url, t) => `${url}${url.includes("?") ? "&" : "?"}t=${t}s`;
  function srcLink(src, f = {}) {
    if (!src) return "";
    if (f.t != null) return `<a class="vsrc" href="${esc(atTime(src.url, f.t))}" target="_blank" rel="noopener">${mmss(f.t)}↗</a>`;
    const href = f.a ? `${src.url}#:~:text=${encodeURIComponent(f.a).replace(/-/g, "%2D")}` : src.url;
    return `<a class="vsrc" data-src="${esc(src.key)}" href="${esc(href)}" target="_blank" rel="noopener">${src.duration_s && !f.a ? "原视频↗" : "原文↗"}</a>`;
  }
  // Inline marks in a topic's own text: {A} a source letter, {t:N} a time in its video source, **bold**.
  function topicRich(t, text) {
    const video = (t.sources || []).find(s => s.duration_s);
    return esc(text)
      .replace(/\*\*(.+?)\*\*/g, "<b>$1</b>")
      .replace(/\{t:(\d+)\}/g, (_, n) => srcLink(video, { t: +n }))
      .replace(/\{([A-Z])\}/g, (_, k) => srcKey(k));
  }
  // A source that Signal has also carded on its own (owner, 2026-12-06): a link to that card, whose Back returns here.
  const sameUrl = (x, y) => !!x && !!y && String(x).replace(/#.*$/, "").replace(/\/+$/, "") === String(y).replace(/#.*$/, "").replace(/\/+$/, "");
  const cardOf = s => (data?.articles || []).findIndex(a => !a.topic && !a.adhoc && sameUrl(a.url, s.url));
  const cardLink = s => {
    const i = cardOf(s);
    return i < 0 ? "" : `<button type="button" class="vsrc tc-card" data-card="${i}">Signal 卡片›</button>`;
  };
  function topicHtml(t) {
    const src = k => (t.sources || []).find(s => s.key === k);
    const line = f => `${srcKey(f.src)}${esc(f.text || "")}${srcLink(src(f.src), f)}`;
    const ai = label => ` <span class="vp__ai">${label}</span>`;
    return `<h3>来源</h3><ol class="vp__sections tc-sources">${(t.sources || []).map(s => `<li><b>${srcKey(s.key)}${esc(s.title)}</b><p>${[
        s.type, s.publisher, s.published ? `${s.published} 发布` : "页面没有写日期", s.published ? ago(s.published) : "",
        s.duration_s ? `约 ${Math.round(s.duration_s / 60)} 分钟` : "",
      ].filter(Boolean).map(esc).join(" · ")}${srcLink(s)}${cardLink(s)}</p></li>`).join("")}</ol>`
      + `<h3>各方说了什么</h3><ol class="vp__sections">${(t.groups || []).map(g =>
        `<li data-say><b>${esc(g.title)}</b><ul class="vp__facts">${(g.facts || []).map(f => `<li>${line(f)}</li>`).join("")}</ul></li>`).join("")}</ol>`
      + (t.quotes?.length ? `<h3>关键原话</h3><ul>${t.quotes.map(q => `<li>${line(q)}</li>`).join("")}</ul>` : "")
      + (t.diffs?.length ? `<h3>说法之间的差异${ai("AI 判断")}</h3><ol class="vp__sections tc-diff">${t.diffs.map(d =>
        `<li><b>${esc(d.title)}</b><ul class="vp__facts">${d.rows.map(r => `<li>${srcKey(r.src)}<b class="num">${esc(r.value)}</b>${esc(r.text || "")}${srcLink(src(r.src), r)}</li>`).join("")}</ul>`
        + (d.note ? `<p class="tc-note">${topicRich(t, d.note)}</p>` : "") + `</li>`).join("")}</ol>` : "")
      + (t.paths?.length ? `<h3>从哪看起${ai("AI 建议")}</h3><ul>${t.paths.map(p => `<li>${esc(p.goal)}：${topicRich(t, p.text)}</li>`).join("")}</ul>` : "")
      + (t.provenance ? `<p class="vp__prov"><span>出处${ai("AI 判断")}</span>${topicRich(t, t.provenance)}</p>` : "")
      + `<div class="vp__foot">
          <p>注意：原话后面括号里的中文是 AI 翻译。</p>
          ${t.reviewed ? "" : "<p>这张综述卡还没有经过人工审核。</p>"}
          <p>字母对应上方「来源」。点「原文↗」会在抽屉里打开那一句，点时间去视频的那一秒。</p>
          <p>Signal 整理于 ${esc(t.made)}。</p>
        </div>`;
  }
  function showTopic(a) {
    const t = a.topic;
    const promoBtn = $("#article-tags [data-art-promo]")?.outerHTML || "";
    $("#article-tags").innerHTML = `<span class="tag tag--source src-art-topic">热点综述</span><span class="tag">${esc(a.publisher)}</span>${promoBtn}`;
    $("#article-promo").innerHTML = `<p class="art-promo-list__title">来源里的推广信息</p><ul>${(t.promotion || [])
      .map(p => `<li>${srcKey(p.src)}${esc(p.text)}${srcLink((t.sources || []).find(s => s.key === p.src), p)}</li>`).join("")}</ul>`;
    const dates = (t.sources || []).map(s => s.published).filter(Boolean).sort();
    $("#article-date").textContent = dates.length > 1 ? `${dates[0]} 至 ${dates[dates.length - 1]} 发布` : dates[0] ? `${dates[0]} 发布` : "";
    $("#article-length").textContent = dates.length ? `最新 ${ago(dates[dates.length - 1])}` : "";
    $("#article-evidence").innerHTML = topicHtml(t);
  }
  // A topic's source as the reading drawer needs it (the drawer serves sources marked "drawer", api/fulltext.js).
  const topicSources = new Map();
  function sourceArticle(topicItem, key) {
    const s = (topicItem.topic.sources || []).find(x => x.key === key);
    if (!s?.drawer) return null;
    const id = `${topicItem.id}|${key}`;
    if (!topicSources.has(id)) topicSources.set(id, { kind: "article", format: "blog", url: s.url, title: s.title, publisher: s.publisher, parent: topicItem });
    return topicSources.get(id);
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
    } else if (goodCover(a)) {  // a blog with a good share image: whole, on its own blur, never cropped
      media.classList.add("art-top--cover");
      media.innerHTML = artHtml(a, "art-top__frame");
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
    if (seg.classList.contains("vts")) { const sc = $("#article-scroll"); sc.scrollBy({ top: media.getBoundingClientRect().top - sc.getBoundingClientRect().top, behavior: "smooth" }); }   // only the article scrolls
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
    selector: ".art-feature, .art-item",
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
    if (a) { e.stopPropagation(); listTop = $("#articles-scroll").scrollTop; backTo = []; openArticle(+a.dataset.art); return; }
    if (e.target.closest("[data-art-paste]")) { openPaste(); return; }
    if (e.target.closest("[data-art-search]")) { searchOpen(true); return; }
    if (e.target.closest("[data-art-search-cancel]")) { searchOpen(false); return; }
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
  // api/fulltext.js and never stored. Everyone gets the whole text (owner, 2026-12-13), under the original's address. The server
  // can go back to the opening for visitors (lib/article.js readsAll); then a key (the owner's, or a guest key with an
  // end date for interviewers) gets the whole text. The key also opens the owner's own parts (稍后看, 审核).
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
  // Everyone reads in the drawer.
  function canRead(a) { return !!a.url && (a.format === "blog" || a.format === "article"); }   // pasted ones too (reader mode)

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
            <button class="icon-btn reader__speak" data-reader-speak aria-label="朗读原文"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9.5h3.2L12 5.5v13l-4.8-4H4z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/></svg></button>
            <button type="button" class="icon-btn reader__tr" data-reader-tr aria-pressed="false" aria-label="在英文下面显示中文（AI 翻译）"><span>译</span></button>
            <a class="reader__addr" target="_blank" rel="noopener">
              <span class="reader__url"></span>
              <svg viewBox="5 5 14 14" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17L17 7M9 7h8v8"/></svg>
            </a>
            <button class="icon-btn" data-reader-close aria-label="关闭">
              <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>
            </button>
          </div>
        </div>
        <div class="reader__bar" aria-hidden="true"></div>
        <div class="reader__body">
          <div class="reader__state" role="status"></div>
          <div class="reader__doc hidden"></div>
        </div>
        <button type="button" class="reader__hint hidden" data-reader-tr>看不懂英文？点这里显示中文</button>
      </div>`);
    reader = {
      box: detail.querySelector("[data-reader-sheet]"),
      back: detail.querySelector("[data-reader-backdrop]"),
      addr: detail.querySelector(".reader__addr"),
      bar: detail.querySelector(".reader__bar"),
      state: detail.querySelector(".reader__state"),
      doc: detail.querySelector(".reader__doc"),
      scroll: detail.querySelector(".reader__body"),
      tr: detail.querySelector(".reader__tr"),
      hint: detail.querySelector(".reader__hint"),
    };
    reader.root = reader.doc.attachShadow({ mode: "open" });  // the article's text, styled apart from the app
    // A picture that loads above the marked sentence would push it off the screen (Safari does not keep the place):
    // the sentence stays put until the reader scrolls.
    reader.hold = null;
    reader.root.addEventListener("load", () => centreHold(), true);
    ["touchmove", "wheel", "keydown"].forEach(t => reader.scroll.addEventListener(t, () => { reader.hold = null; }, { passive: true }));
    let trTick = null;
    reader.scroll.addEventListener("scroll", () => {
      if (!trTick) trTick = setTimeout(() => { trTick = null; drawerTr(); }, 200);
    }, { passive: true });
    reader.back.addEventListener("click", () => closeReader());
    detail.querySelector("[data-reader-close]").addEventListener("click", () => closeReader());
    // Drag the top bar to any height and the drawer stays there (owner's request, 2026-12-03), so the guide above
    // and the original below can be read side by side. Low enough, the page above takes taps and scrolls again;
    // dragged near the bottom, it closes. The height holds for this visit.
    // A tap on the bar switches between full height and the last lowered height (half the first time), like the
    // sheets in Apple Maps; ✕, a tap on the dimmed page, or a drag to the bottom closes it.
    const grab = detail.querySelector(".reader__grab");
    let y0 = null, h0 = 0, h = 0, moved = false, lastLow = null;
    const maxH = () => detail.clientHeight * 0.92;
    grab.addEventListener("pointerdown", e => {
      if (e.target.closest("a, button")) return;
      y0 = e.clientY; h0 = h = reader.box.offsetHeight; moved = false; grab.setPointerCapture(e.pointerId);
      reader.box.style.transition = "none";
    });
    grab.addEventListener("pointermove", e => {
      if (y0 == null) return;
      if (Math.abs(e.clientY - y0) > 6) moved = true;
      if (!moved) return;
      h = Math.max(60, Math.min(maxH(), h0 - (e.clientY - y0)));
      reader.box.style.height = `${h}px`;
      setReaderHeight(h, false);
    });
    const end = () => {
      if (y0 == null) return;
      y0 = null;
      reader.box.style.transition = "";
      if (!moved) {   // a tap
        const full = !reader.box.classList.contains("is-lowered");
        const low = lastLow || detail.clientHeight * 0.5;
        setReaderHeight(full ? low : maxH(), true);
        return;
      }
      if (h < 150) { closeReader(); return; }
      if (h > maxH() - 40) h = maxH();   // near the top: snap to full
      else lastLow = h;
      setReaderHeight(h, true);
    };
    grab.addEventListener("pointerup", end);
    grab.addEventListener("pointercancel", end);
    return reader;
  }

  // Full height dims the page behind; a lowered drawer leaves the page above usable.
  let readerH = null;   // px the reader chose this visit; null = the default (92%)
  function setReaderHeight(hpx, keep) {
    const r = reader, full = hpx == null || hpx >= detail.clientHeight * 0.92 - 1;
    r.box.style.height = full ? "" : `${hpx}px`;
    r.box.classList.toggle("is-lowered", !full);
    r.back.classList.toggle("hidden", !full || r.box.classList.contains("hidden"));
    // Room under the page's own end, so every line of the guide can be scrolled above a lowered drawer.
    const sc = detail.querySelector(".detail-scroll");
    if (sc) sc.style.paddingBottom = !full && !r.box.classList.contains("hidden") ? `${hpx}px` : "";
    if (keep) readerH = full ? null : hpx;
    window.SignalPlayer?.place?.();
  }

  function closeReader(now) {
    if (!reader) return;
    reader.box.classList.add("hidden");
    reader.back.classList.add("hidden");
    reader.hint.classList.add("hidden");
    reader.box.style.height = readerH ? `${readerH}px` : "";
    const sc = detail.querySelector(".detail-scroll");
    if (sc) sc.style.paddingBottom = "";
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
    // A whole paragraph set as a small heading (Substack's lead text) reads as a paragraph.
    const lead = /^H[56]$/.test(n.tagName) && n.textContent.trim().length > 120;
    const el = document.createElement(lead ? "p" : n.tagName.toLowerCase());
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
    h2, h3, h4, h5, h6 { line-height: 1.4; margin: 1.6em 0 0.5em; }
    h5, h6 { font-size: 1em; }
    img, figure { max-width: 100%; height: auto; }
    /* a hairline around content pictures, so a white one keeps its edge on the white page (owner, 2026-12-06);
       not on small inline icons */
    figure img, picture img, p > img:only-child, .doc div > img:only-child { border: 1px solid #E3E1E6; border-radius: 8px; box-sizing: border-box; }
    figure { margin: 1.2em 0; } figcaption { font-size: 13px; color: #76767F; }
    /* always underlined: the passage being read is violet too, so the line is what says "link" */
    a { color: #6A3DFF; text-decoration: underline; text-decoration-thickness: 1px; text-underline-offset: 3px; }
    pre { overflow-x: auto; background: #EFEDF1; padding: 12px; border-radius: 8px; font-size: 13px; line-height: 1.5; }
    code { font-size: 0.9em; } blockquote { margin: 1em 0; padding-left: 14px; border-left: 3px solid #C7C5D0; color: #46464F; }
    table { display: block; overflow-x: auto; border-collapse: collapse; font-size: 14px; }
    td, th { border: 1px solid #E3E1E6; padding: 6px 8px; }
    .is-reading, .is-reading * { color: #4F2FE0; transition: color 0.3s ease; }
    .hit { background: #FFF1B8; border-radius: 6px; box-shadow: 0 0 0 6px #FFF1B8; transition: background 1.2s ease, box-shadow 1.2s ease; }
    .hit.fade { background: #FFF8DB; box-shadow: 0 0 0 6px #FFF8DB; }
    .miss { margin: 0 0 16px; padding: 12px 14px; border-radius: 12px; background: #EFEDF1; font-size: 14px; line-height: 1.6; color: #46464F; }
    /* Bilingual reading (译): the Chinese line under each passage */
    .zh { display: none; margin: 6px 0 0; font-size: 15px; font-weight: 400; font-style: normal; line-height: 1.7; color: #6B6B73; }
    .tr-on .zh { display: block; }
    h1 .zh { font-size: 17px; }
    figcaption .zh { font-size: 13px; }
    .zh--wait { color: #9A9AA3; }
    .zh--first::before { content: "AI 翻译"; display: inline-block; margin-right: 6px; padding: 0 6px; border-radius: 6px; background: #EFEDF1; font-size: 11px; line-height: 18px; vertical-align: 1px; }
    .more { position: relative; margin: -150px 0 0; padding: 160px 0 8px; text-align: center;
            background: linear-gradient(to bottom, rgba(255, 255, 255, 0), #fff 130px); }
    .more.more--end { margin: 28px 0 0; padding: 0 0 8px; background: none; }   /* the whole text: no fade */
    .more__tag { display: inline-block; padding: 3px 10px; border-radius: 999px; background: #EFEAFF; color: #6A3DFF; font-size: 12px; font-weight: 600; }
    .more__title { margin: 12px 0 4px; font-size: 20px; font-weight: 700; color: #111114; }
    .more__sub { max-width: 30em; margin: 0 auto 18px; font-size: 14px; line-height: 1.6; color: #6B6B73; }
    .more__btn { display: inline-block; padding: 12px 22px; border-radius: 24px; background: #6A3DFF; color: #fff; text-decoration: none; font-size: 15px; font-weight: 600; }`;

  function renderDoc(a, body) {
    const r = reader;
    const src = new DOMParser().parseFromString(body.html, "text/html").body;  // inert: nothing loads or runs
    const doc = document.createElement("div");
    doc.className = "doc";
    doc.innerHTML = `<p class="note">阅读模式 · ${body.access === "full" ? "全文" : "节选"}由 Signal 打开时临时获取，以原网站为准。</p>
      <div class="miss" hidden></div>
      <h1>${esc(body.title || a.title)}</h1>${body.byline ? `<p class="by">${esc(body.byline)}</p>` : ""}`;
    dropRepeatedTitle(src, body.title || a.title);
    doc.append(cleanNode(src, a.url));
    // Excerpt end, after Medium: the last lines fade into the page, then a plain panel says how much more there is.
    const EXT = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="vertical-align:-2px;margin-left:4px"><path d="M7 17L17 7M9 7h8v8"/></svg>';
    if (body.access !== "full") doc.insertAdjacentHTML("beforeend", `<div class="more"><span class="more__tag">开头部分</span>
      <p class="more__title">后面还有${a.length ? `（全文${esc(a.length.replace(/^约?\s*/, "约 "))}）` : ""}</p>
      <p class="more__sub">这篇在 Signal 里只显示开头部分，完整内容请到原网站阅读。</p>
      <a class="more__btn" href="${esc(a.url)}" target="_blank" rel="noopener">继续在原网站阅读${EXT}</a></div>`);
    else doc.insertAdjacentHTML("beforeend", `<div class="more more--end"><a class="more__btn" href="${esc(a.url)}" target="_blank" rel="noopener">在原网站打开${EXT}</a></div>`);
    r.root.innerHTML = `<style>${READER_CSS}</style>`;
    r.root.append(doc);
    // The blocks in the server's order (passage 0 is the title), kept from before any Chinese line is added.
    const els = blocksOf(doc), text = els.map(el => el.textContent).join("");
    r.shown = { a, access: body.access, els, english: (text.match(/[一-鿿]/g) || []).length < text.length * 0.1 };
  }

  // Scroll to the passage an anchor phrase points at and mark it. Matching ignores case, spacing and curly quotes,
  // as check-card.mjs does.
  const normText = s => s.replace(/[’‘]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, " ").trim().toLowerCase();
  function centreHold() {
    const r = reader;
    if (!r.hold?.isConnected) return;
    const s = r.scroll.getBoundingClientRect(), e = r.hold.getBoundingClientRect();
    r.scroll.scrollTop += e.top - s.top - Math.max(16, (s.height - e.height) / 2);
  }
  function showPassage(phrase) {
    const r = reader;
    const doc = r.root.querySelector(".doc");
    const miss = r.root.querySelector(".miss");
    r.root.querySelectorAll(".hit").forEach(el => el.classList.remove("hit", "fade"));
    r.hold = null;
    miss.hidden = true;
    if (!phrase) { r.scroll.scrollTop = 0; return; }
    const want = normText(phrase);
    const hits = [...doc.querySelectorAll("p, li, h1, h2, h3, h4, h5, h6, blockquote, figcaption, td, pre")]
      .filter(el => !el.closest(".note, .miss, .more") && normText(el.textContent).includes(want));
    const el = hits.sort((x, y) => x.textContent.length - y.textContent.length)[0];  // the tightest block
    if (el) {
      el.classList.add("hit");
      // Only the drawer scrolls: scrollIntoView also moved the page underneath, pushing its top bar out of view.
      r.hold = el;
      requestAnimationFrame(centreHold);
      setTimeout(() => el.classList.add("fade"), 1600);
      return;
    }
    const link = `${r.shown.a.url}#:~:text=${encodeURIComponent(phrase).replace(/-/g, "%2D")}`;
    miss.innerHTML = `${r.shown.access === "full" ? "没能在正文里找到这一句。" : "这一句在后面，开头部分里没有。"}<a href="${esc(link)}" target="_blank" rel="noopener">去原网站看这一句<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="vertical-align:-2px;margin-left:4px"><path d="M7 17L17 7M9 7h8v8"/></svg></a>`;
    miss.hidden = false;
    r.scroll.scrollTop = 0;
  }

  // The extracted body of an article, fetched once per visit (and per key). { body } or { error: Chinese reason }.
  async function getBody(a) {
    const key = readKey();
    const hit = fetched.get(key + " " + a.url);
    if (hit) return { body: hit };
    try {
      const res = await fetch(`/api/fulltext?url=${encodeURIComponent(a.url)}${a.adhoc ? "&own=1" : ""}`, { headers: key ? { "X-Signal-Key": key } : {} });
      const json = await res.json().catch(() => ({}));
      // A run-out guest key is dropped. A key the server does not recognise is kept: it may be the server's settings
      // that changed (2026-12-03: a guest key went missing from Vercel and every guest device lost its key).
      if (key && json.key === "expired") {
        try { localStorage.removeItem(KEY_STORE); } catch {}
        if (json.access !== "full") toast("阅读链接已过期，现在显示开头部分");
      } else if (key && json.key === "bad" && json.access !== "full") toast("阅读钥匙没有被认出，现在显示开头部分");
      if (!res.ok) {
        const why = { "source unreachable": "原网站连不上", "no readable body": "页面里没有能读的正文", "not a published article": "这篇不在卡片里", "not configured": "服务器还没设置阅读钥匙", "today's reading limit": "今天读得有点多，明天再来" }[json.error]
          || (/^source answered (\d+)/.test(json.error || "") ? `原网站返回 ${json.error.match(/\d+/)[0]}` : `错误 ${res.status}`);
        return { error: `没能取到原文（${why}）` };
      }
      fetched.set(readKey() + " " + a.url, json);
      return { body: json };
    } catch {
      return { error: "网络出错，没能取到原文" };
    }
  }

  // While the original is fetched (owner, 2026-12-13: a blank wait, then the text flashed in): a thin bar under the
  // address runs ahead and slows down, as in WeChat's browser, over grey lines where the text will be; the text then
  // fades in. The server reports no progress, so the bar is a sign of waiting, not a measure. Returns how to end it.
  let endLoading = () => {};
  function startLoading(host) {
    const r = reader, still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    endLoading();
    r.state.innerHTML = `<p class="reader__wait">正在打开 ${esc(host)}…</p><div class="reader__skel" aria-hidden="true">${[72, 46, 0, 100, 94, 98, 61, 0, 97, 100, 88, 34].map(w => `<b style="width:${w}%"></b>`).join("")}</div>`;
    const slow = setTimeout(() => { const p = r.state.querySelector(".reader__wait"); if (p) p.textContent = "原网站有点慢，还在等它…"; }, 5000);
    r.bar.getAnimations().forEach(x => x.cancel());
    r.bar.style.opacity = 1;
    const run = r.bar.animate([{ transform: "scaleX(0)" }, { transform: "scaleX(0.9)" }], { duration: still ? 1 : 10000, easing: "cubic-bezier(0.05, 0.75, 0.2, 1)", fill: "forwards" });
    endLoading = () => {
      endLoading = () => {};
      clearTimeout(slow);
      const at = getComputedStyle(r.bar).transform;
      run.cancel();
      r.bar.style.opacity = 0;
      r.bar.animate([{ transform: at, opacity: 1 }, { transform: "scaleX(1)", opacity: 1, offset: 0.6 }, { transform: "scaleX(1)", opacity: 0 }], { duration: still ? 1 : 350, easing: "ease-out" });
    };
  }

  let opening = 0;
  async function openReader(a, phrase) {
    const r = readerEl();
    if (r.shown?.a === a && !r.box.classList.contains("hidden")) { showPassage(phrase); drawerTr(); return; }
    // Address bar (owner, 2026-12-13): where the text comes from; a tap opens the original page. Only the domain,
    // as phone browsers show it (owner, the same day: an icon in front looked like a button, the path said nothing).
    // The note under it says this is a reader view, not the site itself, so no padlock.
    const u = new URL(a.url);
    r.addr.href = a.url;
    r.addr.setAttribute("aria-label", `原网址 ${u.hostname}，点开原网站`);
    r.addr.querySelector(".reader__url").textContent = u.hostname.replace(/^www\./, "");
    r.doc.classList.add("hidden");
    r.tr.classList.remove("hidden");   // hidden again below if the original turns out to be Chinese
    r.tr.classList.toggle("is-on", trOn);
    r.hint.classList.add("hidden");
    r.state.classList.remove("hidden");
    const turn = ++opening;
    r.scroll.scrollTop = 0;
    startLoading(u.hostname.replace(/^www\./, ""));
    requestAnimationFrame(() => { r.box.classList.remove("hidden"); setReaderHeight(readerH, false); });
    const { body, error } = await getBody(a);
    if (turn !== opening) return;   // another original was opened while this one loaded
    endLoading();
    if (error) { r.state.textContent = `${error}。可以点上面的网址去原网站看。`; return; }
    if (current !== a && current !== a.parent) return;  // the reader moved on while this loaded (a.parent: a topic's source)
    renderDoc(a, body);
    r.state.classList.add("hidden");
    r.doc.classList.remove("hidden");
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches) r.doc.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, easing: "ease-out" });
    showPassage(phrase);
    window.SignalPlayer?.rebind();
    r.tr.classList.toggle("hidden", !r.shown.english);
    if (r.shown.english && !trOn) trHint();
    requestAnimationFrame(() => requestAnimationFrame(drawerTr));   // after showPassage has scrolled to its sentence
  }

  // 译 in the drawer (owner, 2026-12-13: a reader who follows 原文↗ to check a sentence may not read English). The
  // same switch, cache and api/translate.js as in the player: a Chinese line under each passage, the sentence the
  // reader came for first, then what is on screen and a little further. One request at a time.
  let trFlying = false, trStop = "";
  function setTr(on) {
    trOn = on;
    trStop = "";
    try { localStorage.setItem("signal.tr.v1", on ? "1" : "0"); localStorage.setItem("signal.trHint.v1", "1"); } catch {}
    textFor = null;   // the player's text view is rebuilt with or without the Chinese lines
    drawerTr();
  }
  function trHint() {   // once per device
    try { if (localStorage.getItem("signal.trHint.v1")) return; localStorage.setItem("signal.trHint.v1", "1"); } catch { return; }
    const h = reader.hint;
    h.classList.remove("hidden");
    clearTimeout(h._t);
    h._t = setTimeout(() => h.classList.add("hidden"), 8000);
  }
  // Lines added above what the reader is looking at must not push it down.
  function keepPlace(change) {
    const r = reader, top = r.scroll.getBoundingClientRect().top;
    const at = r.hold || r.shown.els.find(el => el.getBoundingClientRect().bottom > top + 8);
    const before = at?.getBoundingClientRect().top;
    change();
    const moved = at ? at.getBoundingClientRect().top - before : 0;
    if (Math.abs(moved) > 1) r.scroll.scrollTop += moved;
  }
  function drawerTr() {
    const r = reader;
    r?.tr.classList.toggle("is-on", trOn);
    r?.tr.setAttribute("aria-pressed", String(trOn));
    if (!r?.shown?.english || r.box.classList.contains("hidden")) return;
    const { a, els } = r.shown, doc = r.root.querySelector(".doc");
    if (!doc || r.doc.classList.contains("hidden")) return;
    if (trOn) r.hint.classList.add("hidden");
    if (doc.classList.contains("tr-on") !== trOn) keepPlace(() => doc.classList.toggle("tr-on", trOn));
    if (!trOn) return;
    // A list item holding a smaller list already carries the smaller one's words: one line for both.
    const inner = el => !!el.parentElement.closest("li") && els.includes(el.parentElement.closest("li"));
    const line = (k, text, wait) => {
      let z = els[k].querySelector(":scope > .zh");
      if (!z) { z = document.createElement("span"); z.className = "zh"; z.lang = "zh-CN"; els[k].append(z); }
      z.textContent = text;
      z.classList.toggle("zh--wait", !!wait);
      if (!wait && !doc.querySelector(".zh--first")) z.classList.add("zh--first");
    };
    const need = k => !inner(els[k]) && !trCache.has(`${a.url}|${k}`);
    keepPlace(() => els.forEach((el, k) => {
      const zh = trCache.get(`${a.url}|${k}`), z = el.querySelector(":scope > .zh");
      if (zh && !inner(el) && (!z || z.classList.contains("zh--wait"))) line(k, zh);
    }));
    if (trFlying || trStop) return;
    const view = r.scroll.getBoundingClientRect();
    const near = els.map((el, k) => ({ k, b: el.getBoundingClientRect() })).filter(x => x.b.bottom > view.top && x.b.top < view.bottom + view.height * 0.7 && need(x.k)).map(x => x.k);
    const hit = els.findIndex(el => el.matches(".hit") || el.querySelector(".hit"));
    const from = near.includes(hit) ? hit : near[0];
    if (from == null) return;
    let n = 1;
    while (n < 4 && from + n < els.length && need(from + n)) n++;
    keepPlace(() => { for (let k = from; k < from + n; k++) line(k, "正在翻译…", true); });
    trFlying = true;
    askTr(a, from, n).catch(status => {
      trStop = status === 429 ? "今天的翻译用完了，或者翻译正忙，稍后再点「译」试试" : "没能翻译，稍后再点「译」试试";
      if (r.shown?.a === a) for (let k = from; k < from + n; k++) { if (k === from) line(k, trStop, true); else els[k].querySelector(":scope > .zh")?.remove(); }
    }).finally(() => { trFlying = false; drawerTr(); });
  }

  // ----------------------------------------------------------
  // Listening (owner's request, 2026-12-03): a mini player that stays while you browse, and a full player.
  // Two things can be played for an article: 导读 (our Chinese summary and section guide, from the card data) and
  // 原文 (the English text the reading drawer would show: the excerpt, or the whole text with a key). Voices are the
  // device's own (Web Speech API); nothing is generated or stored. The engine has no clock, so times are estimates
  // from characters (about 4.2 Chinese characters or 14 English characters a second at 1x).
  // When the article is on screen, the passage being read is highlighted and kept in view.
  // ----------------------------------------------------------
  const CAN_SPEAK = "speechSynthesis" in window && "SpeechSynthesisUtterance" in window;
  const RATES = [1, 1.25, 1.5, 2, 0.8];
  const CPS = { zh: 4.2, en: 14 };
  const strip = t => String(t || "").replace(/\{[at]:[^}]*\}/g, "").replace(/（§?[^）]*）\s*$/, "").replace(/\*\*/g, "").replace(/\s+/g, " ").trim();
  function pickVoice(lang) {
    const vs = speechSynthesis.getVoices();
    const want = lang === "zh" ? /^(zh[-_]CN|cmn)/i : /^en[-_](US|GB)/i;
    const pool = vs.filter(v => want.test(v.lang)).concat(vs.filter(v => v.lang.toLowerCase().startsWith(lang)));
    return pool.find(v => /premium|enhanced|natural/i.test(v.name)) || pool[0] || null;
  }
  // Short pieces: some browsers cut long utterances, and a piece is what pause, seek and speed restart from.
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

  // What to read, as passages [{ text }] in page order, so a passage's index (k) finds its element on the page.
  function guidePassages(a) {
    const out = [];
    const sum = (a.summary || []).map(x => x.text).join("");
    if (sum) out.push({ text: sum });
    if (a.sections?.length) a.sections.forEach((s, k) => out.push({ text: `${/[㐀-鿿]/.test(s.h) ? s.h : `第 ${k + 1} 节`}：${strip(s.text)}` }));
    else (a.content || []).filter(e => typeof e === "string").forEach(e => out.push({ text: strip(e) }));
    return out.filter(p => p.text);
  }
  const BLOCKS = "h1, h2, h3, h4, h5, h6, p, li:not(:has(p)), blockquote:not(:has(p)), figcaption";
  const blocksOf = root => [...root.querySelectorAll(BLOCKS)].filter(el => !el.closest(".note, .miss, .more") && !el.classList.contains("by") && el.textContent.trim());
  function originalPassages(a, body) {
    const doc = new DOMParser().parseFromString(body.html, "text/html").body;
    dropRepeatedTitle(doc, body.title || a.title);
    return [{ text: body.title || a.title }, ...blocksOf(doc).map(el => ({ text: el.textContent.replace(/\s+/g, " ").trim() }))];
  }
  // Many pages start their body with the title again: the drawer shows it once (owner, 2026-12-06). The same rule as
  // lib/article.js (sameTitle), so the passages listening counts here match the server's.
  const titleKey = t => String(t || "").replace(/[\u2010-\u2015\u2212]/g, "-").replace(/\s+/g, " ").trim().toLowerCase();
  function dropRepeatedTitle(root, title) {
    const first = blocksOf(root)[0];
    if (first && /^H[1-4]$/.test(first.tagName) && titleKey(title) && titleKey(first.textContent) === titleKey(title)) first.remove();
  }
  // The elements on screen for each passage, when that article is showing.
  function screenEls(kind, a) {
    if (a.parent && a.parent === current) return reader?.shown?.a === a ? blocksOf(reader.root.querySelector(".doc")) : [];   // a topic's source, in the drawer
    if (a !== current) return [];
    if (kind === "zh" && a.topic) return [$("#article-summary"), ...$("#article-evidence").querySelectorAll("[data-say]")];
    if (kind === "zh") {
      const ev = $("#article-evidence");
      const secs = [...ev.querySelectorAll(".vp__sections > li > p")];
      return [$("#article-summary"), ...(secs.length ? secs : [...ev.querySelectorAll("ol > li")])];
    }
    const doc = reader?.shown?.a === a ? reader.root.querySelector(".doc") : null;
    return doc ? blocksOf(doc) : [];
  }

  const Speaker = {
    q: [], before: [], total: 0, i: 0, off: 0, lang: "zh", rate: 1, playing: false, token: 0,
    meta: null, startedAt: 0, said: 0, boundary: false, onStep: null, onDone: null,
    load(passages, lang, meta) {
      this.stop();
      this.q = passages.flatMap((p, k) => pieces(p.text).map(text => ({ text, k })));
      this.before = [];
      let n = 0;
      this.q.forEach(x => { this.before.push(n); n += x.text.length; });
      Object.assign(this, { total: n, i: 0, off: 0, lang, meta });
    },
    pos() {  // characters read so far
      if (!this.q.length) return 0;
      if (this.i >= this.q.length) return this.total;
      const len = this.q[this.i].text.length - this.off;
      const live = this.playing ? (this.boundary ? this.said : Math.min(len, (Date.now() - this.startedAt) / 1000 * CPS[this.lang] * this.rate)) : 0;
      return this.before[this.i] + this.off + live;
    },
    secs(chars) { return chars / (CPS[this.lang] * this.rate); },
    speak() {
      const my = ++this.token;
      if (this.i >= this.q.length) { this.playing = false; this.onStep?.(null); this.onDone?.(); return; }
      const piece = this.q[this.i];
      this.onStep?.(piece.k);
      const u = new SpeechSynthesisUtterance(piece.text.slice(this.off));
      u.lang = this.lang === "zh" ? "zh-CN" : "en-US";
      const v = pickVoice(this.lang);
      if (v) u.voice = v;
      u.rate = this.rate;
      this.startedAt = Date.now(); this.said = 0; this.boundary = false;
      u.onboundary = e => { if (my === this.token) { this.boundary = true; this.said = e.charIndex; } };
      u.onend = u.onerror = () => { if (my !== this.token) return; this.i++; this.off = 0; this.speak(); };
      speechSynthesis.speak(u);
    },
    play() { if (!this.q.length) return; if (this.i >= this.q.length) { this.i = 0; this.off = 0; } this.playing = true; this.speak(); },
    pause() { if (!this.playing) return; this.seekTo(this.pos(), false); },   // cancel, not pause: more reliable on iOS
    stop() { this.token++; this.playing = false; speechSynthesis.cancel(); this.onStep?.(null); },
    seekTo(chars, keepPlaying = this.playing) {
      if (!this.q.length) return;
      chars = Math.max(0, Math.min(this.total - 1, chars));
      let i = this.before.findIndex((b, j) => chars < b + this.q[j].text.length);
      if (i < 0) i = this.q.length - 1;
      let off = Math.floor(chars - this.before[i]);
      if (this.lang === "en" && off > 0) { const sp = this.q[i].text.lastIndexOf(" ", off); off = sp > 0 ? sp + 1 : 0; }  // whole words
      this.token++; speechSynthesis.cancel();
      Object.assign(this, { i, off, playing: keepPlaying });
      if (keepPlaying) this.speak(); else this.onStep?.(this.q[i].k);
    },
    jump(seconds) { this.seekTo(this.pos() + seconds * CPS[this.lang] * this.rate); },
    // Previous / next passage. Back from inside a passage returns to its start; at its start, to the one before.
    skip(d) {
      if (!this.q.length) return;
      const cur = this.q[Math.min(this.i, this.q.length - 1)].k;
      const first = k => this.q.findIndex(x => x.k === k);
      let target;
      if (d > 0) target = first(cur + 1);
      else target = this.pos() - this.before[first(cur)] > 3 * CPS[this.lang] ? first(cur) : first(Math.max(0, cur - 1));
      if (target < 0) return;
      this.seekTo(this.before[target]);
    },
    setRate(r) { const p = this.pos(); this.rate = r; if (this.playing) this.seekTo(p); },
  };
  if (CAN_SPEAK) speechSynthesis.getVoices();  // some browsers load the list lazily

  // Natural voice (Google Chirp 3 HD through api/tts.js), when it is set up: real audio, passage by passage, so it
  // keeps playing with the screen locked and shows on the lock screen. Same interface as Speaker above.
  let ttsReady = null;
  const probeTts = () => (ttsReady ??= fetch("/api/tts?probe=1").then(r => r.json()).then(j => !!j.ready).catch(() => false));
  const hash = t => { let h = 5381; for (let i = 0; i < t.length; i++) h = (h * 33 + t.charCodeAt(i)) >>> 0; return h.toString(36); };
  const SILENT = (() => {  // a tenth of a second of silence, to unlock audio inside the tap that starts listening
    const n = 800, b = new Uint8Array(44 + n), v = new DataView(b.buffer), w = (o, s) => [...s].forEach((c, i) => b[o + i] = c.charCodeAt(0));
    w(0, "RIFF"); v.setUint32(4, 36 + n, true); w(8, "WAVEfmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); w(36, "data"); v.setUint32(40, n, true);
    b.fill(128, 44);
    return "data:audio/wav;base64," + btoa(String.fromCharCode(...b));
  })();
  const Cloud = {
    el: new Audio(), q: [], before: [], total: 0, i: 0, lang: "zh", rate: 1, playing: false, token: 0, meta: null,
    urls: new Map(), loaded: -1, pending: 0, spc: null, onStep: null, onDone: null,
    unlock() { this.el.src = SILENT; this.el.play().catch(() => {}); },
    load(passages, lang, meta) {
      this.stop();
      this.q = passages.map((p, k) => ({ text: p.text, k }));
      this.before = []; let n = 0;
      this.q.forEach(x => { this.before.push(n); n += x.text.length; });
      Object.assign(this, { total: n, i: 0, lang, meta, loaded: -1, pending: 0, spc: null });
    },
    secs(chars) { return chars * (this.spc || 1 / CPS[this.lang]) / this.rate; },
    pos() {
      if (!this.q.length) return 0;
      if (this.i >= this.q.length) return this.total;
      const d = this.el.duration, frac = this.loaded === this.i && isFinite(d) && d > 0 ? this.el.currentTime / d : this.pending;
      return this.before[this.i] + frac * this.q[this.i].text.length;
    },
    async src(i) {
      if (this.urls.has(i)) return this.urls.get(i);
      const m = this.meta, p = this.q[i];
      const key = readKey();
      const own = m.article.adhoc ? "&own=1" : "";
      const url = `/api/tts?url=${encodeURIComponent(m.article.url)}&kind=${this.lang}&k=${i}&v=${hash(p.text)}${own}`;
      // A pasted article's guide goes with our server's signature on it (api/analyze.js); everything else by name.
      const signed = m.article.adhoc && this.lang === "zh";
      const job = fetch(url, signed
        ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: p.text, sig: m.article.voice?.[i] || "" }) }
        : { headers: this.lang === "en" && key ? { "X-Signal-Key": key } : {} })
        .then(r => { if (!r.ok) throw new Error(r.status); return r.blob(); })
        .then(b => URL.createObjectURL(b));
      this.urls.set(i, job);
      job.catch(() => this.urls.delete(i));
      return job;
    },
    async speak() {
      const my = ++this.token;
      if (this.i >= this.q.length) { this.playing = false; this.onStep?.(null); this.onDone?.(); return; }
      const i = this.i;
      this.onStep?.(this.q[i].k);
      let url;
      try { url = await this.src(i); } catch { if (my === this.token) { this.playing = false; toast("这一段的语音没取到，可以稍后再试"); this.onStep?.(this.q[i].k); } return; }
      if (my !== this.token) return;
      this.el.src = url;
      this.el.playbackRate = this.rate;
      this.loaded = i;
      this.el.onloadedmetadata = () => {
        if (isFinite(this.el.duration)) this.spc = this.el.duration / this.q[i].text.length;
        if (this.pending) { this.el.currentTime = this.pending * this.el.duration; this.pending = 0; }
      };
      this.el.onended = () => { if (my !== this.token) return; this.i++; this.speak(); };
      this.el.play().catch(() => { if (my === this.token) { this.playing = false; this.onStep?.(this.q[i].k); } });
      if (i + 1 < this.q.length) this.src(i + 1).catch(() => {});  // the next passage, ready before it is needed
    },
    play() { if (!this.q.length) return; if (this.i >= this.q.length) { this.i = 0; this.loaded = -1; } this.playing = true; if (this.loaded === this.i && this.el.src) { this.el.playbackRate = this.rate; this.el.play().catch(() => {}); } else this.speak(); },
    pause() { this.playing = false; this.el.pause(); },
    stop() { this.token++; this.playing = false; this.el.pause(); this.urls.forEach(j => j.then(u => URL.revokeObjectURL(u)).catch(() => {})); this.urls = new Map(); this.loaded = -1; this.onStep?.(null); },
    seekTo(chars, keepPlaying = this.playing) {
      if (!this.q.length) return;
      chars = Math.max(0, Math.min(this.total - 1, chars));
      let i = this.before.findIndex((b, j) => chars < b + this.q[j].text.length);
      if (i < 0) i = this.q.length - 1;
      const frac = (chars - this.before[i]) / this.q[i].text.length;
      if (i === this.loaded && isFinite(this.el.duration)) { this.el.currentTime = frac * this.el.duration; this.i = i; if (keepPlaying && this.el.paused) this.play(); this.onStep?.(this.q[i].k); return; }
      this.token++; this.el.pause();
      Object.assign(this, { i, pending: frac, playing: keepPlaying, loaded: -1 });
      if (keepPlaying) this.speak(); else this.onStep?.(this.q[i].k);
    },
    jump(seconds) {
      if (this.loaded === this.i && isFinite(this.el.duration)) {
        const t = this.el.currentTime + seconds;
        if (t >= 0 && t < this.el.duration) { this.el.currentTime = t; return; }
      }
      this.seekTo(this.pos() + seconds / (this.spc || 1 / CPS[this.lang]));
    },
    skip(d) {
      if (!this.q.length) return;
      let t = d > 0 ? this.i + 1 : (this.loaded === this.i && this.el.currentTime > 3 ? this.i : this.i - 1);
      if (t >= this.q.length) return;
      t = Math.max(0, t);
      this.seekTo(this.before[t]);
    },
    setRate(r) { this.rate = r; this.el.playbackRate = r; },
  };
  let E = Speaker;  // the engine in use

  // Lock screen and headphone controls, for the natural voice.
  function mediaSession() {
    if (!("mediaSession" in navigator) || !E.meta) return;
    const a = E.meta.article, ms = navigator.mediaSession;
    ms.metadata = new MediaMetadata({
      title: a.title, artist: a.publisher || "", album: E.meta.kind === "zh" ? "Signal · 中文导读" : "Signal · 英文原文",
      artwork: art(a) ? [{ src: art(a), sizes: "512x512" }] : [],
    });
    const on = (n, f) => { try { ms.setActionHandler(n, f); } catch {} };
    on("play", () => { E.play(); render(); });
    on("pause", () => { E.pause(); render(); });
    on("seekbackward", () => { E.jump(-15); render(); });
    on("seekforward", () => { E.jump(15); render(); });
    on("previoustrack", () => { E.skip(-1); render(); });
    on("nexttrack", () => { E.skip(1); render(); });
  }

  const clock = s => { s = Math.max(0, Math.round(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };
  const ICON = {
    play: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.5v13a.8.8 0 0 0 1.2.7l10.4-6.5a.8.8 0 0 0 0-1.4L9.2 4.8A.8.8 0 0 0 8 5.5z"/></svg>',
    pause: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>',
    prev: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="5" y="5" width="2.2" height="14" rx="1"/><path d="M19 6.2v11.6a.8.8 0 0 1-1.2.7L9.4 12.7a.8.8 0 0 1 0-1.4l8.4-5.8a.8.8 0 0 1 1.2.7z"/></svg>',
    next: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="16.8" y="5" width="2.2" height="14" rx="1"/><path d="M5 6.2v11.6a.8.8 0 0 0 1.2.7l8.4-5.8a.8.8 0 0 0 0-1.4L6.2 5.5A.8.8 0 0 0 5 6.2z"/></svg>',
    back15: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12a8 8 0 1 0 2.6-5.9"/><path d="M4 4v4h4"/><text x="12" y="15.5" text-anchor="middle" font-size="7.5" font-weight="700" fill="currentColor" stroke="none">15</text></svg>',
    fwd15: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.6-5.9"/><path d="M20 4v4h-4"/><text x="12" y="15.5" text-anchor="middle" font-size="7.5" font-weight="700" fill="currentColor" stroke="none">15</text></svg>',
    down: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>',
    close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    tuck: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12h11M11 7.5l4.5 4.5-4.5 4.5M19.5 5v14"/></svg>',
  };
  const art = a => a.cover || a.avatar || "";
  // A topic card's player picture is its list tile: the sources' own marks, 2 × 2 (owner, 2026-12-06: a purple 综述
  // tile disappeared into the purple player).
  const coverHtml = (a, cls) => a.topic ? `<span class="${cls} ${cls}--topic">${topicMarks(a)}</span>` : art(a)
    ? `<img class="${cls}" src="${esc(art(a))}" alt="" referrerpolicy="${refPolicy(art(a))}" onerror="this.replaceWith(Object.assign(document.createElement('span'),{className:'${cls} ${cls}--tile',textContent:'${esc(tile(a).short)}'}))">`
    : `<span class="${cls} ${cls}--tile">${esc(tile(a).short)}</span>`;

  // The player's colour follows the cover: its average hue picks one of four tones (articles.css). Read from a
  // separate copy loaded with CORS; when a site does not allow that, or the cover is our own tile, purple stays.
  const tones = new Map();
  function toneFor(a) {
    const set = t => { document.documentElement.dataset.ptone = t; };
    const src = art(a);
    if (!src) return set("purple");
    if (tones.has(src)) return set(tones.get(src));
    set("purple");
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.referrerPolicy = refPolicy(src);
    img.onload = () => {
      let t = "purple";
      try {
        const c = document.createElement("canvas"), n = 24;
        c.width = c.height = n;
        const g = c.getContext("2d", { willReadFrequently: true });
        g.drawImage(img, 0, 0, n, n);
        const d = g.getImageData(0, 0, n, n).data;
        let x = 0, y = 0, w = 0, light = 0;   // saturation-weighted mean hue, so a white page with a red logo reads as red
        for (let i = 0; i < d.length; i += 4) {
          const r = d[i] / 255, gg = d[i + 1] / 255, b = d[i + 2] / 255, mx = Math.max(r, gg, b), mn = Math.min(r, gg, b);
          const sat = mx - mn;
          light += (mx + mn) / 2;
          if (sat < 0.12 || mx < 0.12) continue;
          let h = mx === r ? ((gg - b) / sat) % 6 : mx === gg ? (b - r) / sat + 2 : (r - gg) / sat + 4;
          h *= 60;
          x += Math.cos(h * Math.PI / 180) * sat; y += Math.sin(h * Math.PI / 180) * sat; w += sat;
        }
        // A light cover with little colour (paper, beige, white designs) gets the warm tone (owner, 2026-12-03).
        if (light / (n * n) > 0.6 && w / (n * n) < 0.08) t = "brown";
        else if (w > 4) {
          const hue = (Math.atan2(y, x) * 180 / Math.PI + 360) % 360;
          t = hue >= 75 && hue < 190 ? "green" : hue >= 190 && hue < 250 ? "blue" : hue >= 250 && hue < 320 ? "purple" : "brown";
        }
      } catch { /* the site does not allow reading pixels */ }
      tones.set(src, t);
      if (E.meta?.article === a) set(t);
    };
    img.onerror = () => tones.set(src, "purple");
    // Its own address: a copy of the cover already cached without CORS (the page's <img>) would refuse to be read.
    img.src = relayCovers.has(src) ? coverSrc(src) : src + (src.includes("?") ? "&" : "?") + "tone=1";
  }

  let mini = null, sheet = null, lit = null, offer = false, tick = null, shownArt = null, textFor = null, lastK = -1;
  const resume = new Map();  // "url|zh" or "url|en" -> characters already read, for this visit
  ["play", "pause", "ended"].forEach(ev => Cloud.el.addEventListener(ev, () => {
    if (E !== Cloud || !Cloud.q.length || Cloud.el.src.startsWith("data:")) return;  // not the unlock clip
    if (ev !== "ended") Cloud.playing = ev === "play";
    if ("mediaSession" in navigator) navigator.mediaSession.playbackState = Cloud.playing ? "playing" : "paused";
    render();
  }));
  function build() {
    device.insertAdjacentHTML("beforeend", `
      <div class="pmini hidden" role="region" aria-label="正在收听">
        <button type="button" class="pmini__open" data-p="open" aria-label="打开播放器">
          <span class="pmini__art"></span>
          <span class="pmini__text"><b class="pmini__title"></b><span class="pmini__sub"></span></span>
        </button>
        <button type="button" class="pmini__go hidden" data-p="go">读原文</button>
        <button type="button" class="pmini__btn" data-p="toggle" aria-label="播放"></button>
        <button type="button" class="pmini__btn pmini__tuck" data-p="tuck" aria-label="收到边上">${ICON.tuck}</button>
        <span class="pmini__bar"><i></i></span>
      </div>
      <div class="psheet" aria-hidden="true" role="dialog" aria-label="播放器">
        <div class="psheet__bg" aria-hidden="true"></div>
        <div class="psheet__head">
          <button type="button" class="psheet__icon" data-p="collapse" aria-label="收起">${ICON.down}</button>
          <div class="psheet__modes" role="tablist">
            <button type="button" data-p="mode-zh" role="tab">中文导读</button>
            <button type="button" data-p="mode-en" role="tab">英文原文</button>
          </div>
          <button type="button" class="psheet__icon" data-p="close" aria-label="停止收听">${ICON.close}</button>
        </div>
        <div class="psheet__body">
          <div class="psheet__art"></div>
          <div class="psheet__meta"><span class="psheet__thumb" aria-hidden="true"></span><span class="psheet__mt"><b class="psheet__title"></b><span class="psheet__sub"></span></span></div>
          <p class="psheet__now"></p>
          <div class="psheet__text" aria-label="正在收听的文字"></div>
          <div class="psheet__seek">
            <input type="range" min="0" max="1000" value="0" aria-label="进度" data-p="seek">
            <div class="psheet__times"><span class="psheet__t0">0:00</span><span class="psheet__t1">-0:00</span></div>
          </div>
          <div class="psheet__ctrls">
            <button type="button" class="psheet__c" data-p="prev" aria-label="上一段">${ICON.prev}</button>
            <button type="button" class="psheet__c" data-p="back15" aria-label="后退 15 秒">${ICON.back15}</button>
            <button type="button" class="psheet__play" data-p="toggle" aria-label="播放"></button>
            <button type="button" class="psheet__c" data-p="fwd15" aria-label="前进 15 秒">${ICON.fwd15}</button>
            <button type="button" class="psheet__c" data-p="next" aria-label="下一段">${ICON.next}</button>
          </div>
          <div class="psheet__foot">
            <button type="button" class="psheet__chip" data-p="rate">1x</button>
            <button type="button" class="psheet__chip psheet__bgbtn" data-p="bg" title="换背景" aria-expanded="false">纯色</button>
            <button type="button" class="psheet__chip psheet__tr hidden" data-p="tr" aria-pressed="false" title="中英对照（AI 翻译）">译</button>
            <button type="button" class="psheet__chip psheet__offer hidden" data-p="go">接着听英文原文</button>
            <button type="button" class="psheet__chip" data-p="where">回到文章</button>
          </div>
          <div class="psheet__bgpick hidden" role="group" aria-label="背景">
            <div class="psheet__bgrow"><button type="button" class="psheet__bgtile" data-p="scene" data-scene="plain"><span class="psheet__bgthumb"></span><small>纯色</small></button><button type="button" class="psheet__bgtile" data-p="scene" data-scene="aurora"><span class="psheet__bgthumb" style="background-image:url(assets/bg/thumb-aurora.jpg)"></span><small>极光</small></button><button type="button" class="psheet__bgtile" data-p="scene" data-scene="trees"><span class="psheet__bgthumb" style="background-image:url(assets/bg/thumb-trees.jpg)"></span><small>林梢</small></button><button type="button" class="psheet__bgtile" data-p="scene" data-scene="tree"><span class="psheet__bgthumb" style="background-image:url(assets/bg/thumb-tree.jpg)"></span><small>孤树</small></button><button type="button" class="psheet__bgtile" data-p="scene" data-scene="milkyway"><span class="psheet__bgthumb" style="background-image:url(assets/bg/thumb-milkyway.jpg)"></span><small>银河</small></button><button type="button" class="psheet__bgtile" data-p="scene" data-scene="peak"><span class="psheet__bgthumb" style="background-image:url(assets/bg/thumb-peak.jpg)"></span><small>星峰</small></button><button type="button" class="psheet__bgtile" data-p="scene" data-scene="snow"><span class="psheet__bgthumb" style="background-image:url(assets/bg/thumb-snow.jpg)"></span><small>雪林</small></button><button type="button" class="psheet__bgtile" data-p="scene" data-scene="leaves"><span class="psheet__bgthumb" style="background-image:url(assets/bg/thumb-leaves.jpg)"></span><small>青叶</small></button><button type="button" class="psheet__bgtile" data-p="scene" data-scene="deepblue"><span class="psheet__bgthumb" style="background-image:url(assets/bg/thumb-deepblue.jpg)"></span><small>深蓝</small></button><button type="button" class="psheet__bgtile" data-p="scene" data-scene="violet"><span class="psheet__bgthumb" style="background-image:url(assets/bg/thumb-violet.jpg)"></span><small>紫涡</small></button><button type="button" class="psheet__bgtile" data-p="scene" data-scene="leaf"><span class="psheet__bgthumb" style="background-image:url(assets/bg/thumb-leaf.jpg)"></span><small>红叶</small></button><button type="button" class="psheet__bgtile" data-p="scene" data-scene="sandstone"><span class="psheet__bgthumb" style="background-image:url(assets/bg/thumb-sandstone.jpg)"></span><small>砂岩</small></button><button type="button" class="psheet__bgtile" data-p="scene" data-scene="mine"><span class="psheet__bgthumb"></span><small>我的图</small></button></div>
          </div>
        </div>
      </div>`);
    mini = device.querySelector(".pmini");
    sheet = device.querySelector(".psheet");
    // Minimised (owner, 2026-12-03): swipe the bar to the right and it shrinks to its round cover, half off the edge,
    // with the progress ring around it, so it stops covering what you read; a tap brings the bar back. The choice
    // holds for this visit.
    let dragX = null, dragDX = 0, swallow = false;
    mini.addEventListener("pointerdown", e => {
      if (mini.classList.contains("is-min") || e.target.closest('[data-p="toggle"], [data-p="tuck"], [data-p="go"]')) return;
      dragX = e.clientX; dragDX = 0;
    });
    mini.addEventListener("pointermove", e => {
      if (dragX == null) return;
      dragDX = e.clientX - dragX;
      if (dragDX > 8) {
        mini.style.transition = "none";
        mini.style.transform = `translateX(${dragDX}px)`;
        mini.style.opacity = String(Math.max(0.35, 1 - dragDX / 360));
      }
    });
    const endDrag = () => {
      if (dragX == null) return;
      dragX = null;
      mini.style.transition = mini.style.transform = mini.style.opacity = "";
      if (dragDX > 70) { swallow = true; minimise(true); }
    };
    mini.addEventListener("pointerup", endDrag);
    mini.addEventListener("pointercancel", endDrag);
    mini.addEventListener("click", e => {   // runs before the bar's own buttons
      if (swallow) { swallow = false; e.stopPropagation(); e.preventDefault(); return; }
      if (mini.classList.contains("is-min")) { e.stopPropagation(); e.preventDefault(); minimise(false); }
    }, true);
    [mini, sheet].forEach(el => el.addEventListener("click", onControl));
    // The player opens on the text, like a lyrics page (owner, 2026-12-03: the big cover hid the text behind a tap
    // nobody would guess, and the text is what the reader came for); the cover is a small picture by the title.
    // Tap a passage to jump there.
    // Translating what the reader scrolls to, not only what is being read.
    let trScroll = null;
    sheet.querySelector(".psheet__text").addEventListener("scroll", e => {
      clearTimeout(trScroll);
      trScroll = setTimeout(() => {
        const m = E.meta;
        if (!trOn || m?.kind !== "en") return;
        const box = e.target, top = box.getBoundingClientRect().top;
        const first = [...box.querySelectorAll("[data-k]")].find(el => el.getBoundingClientRect().bottom > top);
        if (first) ensureTr(m, +first.dataset.k);
      }, 250);
    }, { passive: true });
    sheet.querySelector(".psheet__text").addEventListener("click", e => {
      const p = e.target.closest("[data-k]");
      if (!p) return;
      const first = E.q.findIndex(x => x.k === +p.dataset.k);
      if (first >= 0) { E.seekTo(E.before[first], true); render(); }
    });
    sheet.querySelector('[data-p="seek"]').addEventListener("input", e => {
      e.target.style.setProperty("--v", `${e.target.value / 10}%`);
      E.seekTo(e.target.value / 1000 * E.total);
      render();
    });
  }

  function onControl(e) {
    const b = e.target.closest("[data-p]");
    if (!b || b.dataset.p === "seek") return;
    const act = b.dataset.p, a = E.meta?.article;
    if (act === "open") return openSheet(true);
    if (act === "collapse") return openSheet(false);
    if (act === "close") return stopListening();   // in the full player only (owner, 2026-12-03: an × on the bar invited mistakes)
    if (act === "tuck") return minimise(true);
    if (act === "toggle") { E.playing ? E.pause() : (offer ? listen(a, "en") : E.play()); offer = false; }
    if (act === "prev") E.skip(-1);
    if (act === "next") E.skip(1);
    if (act === "back15") E.jump(-15);
    if (act === "fwd15") E.jump(15);
    if (act === "rate") E.setRate(RATES[(RATES.indexOf(E.rate) + 1) % RATES.length]);
    if (act === "tr") {
      setTr(!trOn);
    }
    if (act === "bg") bgPicker(sheet.querySelector(".psheet__bgpick").classList.contains("hidden"));
    if (act === "scene") {
      const v = b.dataset.scene;
      if (v === "mine" && (!mine() || scene === "mine")) return chooseMine();
      setScene(v);
    }
    if (act === "go") { offer = false; listen(a, "en"); }
    if (act === "mode-zh" && E.meta?.kind !== "zh") listen(a, "zh");
    if (act === "mode-en" && E.meta?.kind !== "en") listen(a, "en");
    if (act === "where") { openSheet(false); showText(); }
    render();
  }

  function openSheet(on) {
    sheet.classList.toggle("is-open", on);
    document.documentElement.classList.toggle("on-player", on);  // iOS tints the top edge from the page base
    sheet.setAttribute("aria-hidden", String(!on));
    render();
  }

  // Start listening to an article: "zh" (guide) or "en" (original). The guide comes from the card data, the
  // original from the same text the drawer shows, so either can play from any page.
  async function listen(a, kind, fromK = 0) {
    if (!a) return;
    offer = false;
    if (E.meta && E.q.length) resume.set(`${E.meta.article.url}|${E.meta.kind}`, E.pos());  // remember where this one was
    E.stop();
    // Inside the tap, before anything waits: iOS lets audio and speech start only from a tap.
    Cloud.unlock();
    if (CAN_SPEAK) { const u = new SpeechSynthesisUtterance(" "); u.volume = 0; speechSynthesis.speak(u); }
    let passages, part = "";
    if (kind === "zh") passages = guidePassages(a);
    else {
      showMini(a, "正在获取原文…");
      const { body, error } = await getBody(a);
      if (error) { toast(error); if (!E.q.length) hideMini(); return; }
      passages = originalPassages(a, body);
      part = body.access === "full" ? "全文" : "开头部分";
    }
    // The natural voice when it is set up (for everyone: the guide, and the original's opening or, with a key, all of
    // it); else the device's own voice.
    // A pasted article: the natural voice for its original, and for its guide when the card carries our signatures
    // (cards made before 2026-12-03 evening do not); else the device's voice, which iPhone mutes on silent.
    const cloud = !a.topic && (!a.parent || kind === "en") && (!a.adhoc || kind === "en" || !!a.voice?.length) && await probeTts();
    if (!cloud && !CAN_SPEAK) { toast("这个浏览器不支持朗读"); return; }
    E = cloud ? Cloud : Speaker;
    E.load(passages, kind, { article: a, kind, part, passages, voice: cloud ? "natural" : "device" });
    mediaSession();
    E.onStep = k => { highlight(k); render(); };
    E.onDone = () => {
      offer = kind === "zh" && canRead(a);
      render();
    };
    // Coming back to something already started (e.g. guide → original → guide): carry on where it was paused.
    const was = resume.get(`${a.url}|${kind}`);
    if (!fromK && was > 0 && was < E.total - 1) { E.seekTo(was, true); render(); return; }
    E.i = Math.max(0, E.q.findIndex(x => x.k === fromK));
    E.play();
    render();
  }

  function highlight(k) {
    const m = E.meta;
    lit?.classList.remove("is-reading");
    lit = null;
    if (k == null || !m) return;
    const el = screenEls(m.kind, m.article)[k];
    if (!el) return;
    lit = el;
    el.classList.add("is-reading");
    const scroller = m.kind === "zh" ? $("#article-scroll") : reader.scroll;
    const r = el.getBoundingClientRect(), s = scroller.getBoundingClientRect();
    // Only that scroller moves (owner, 2026-12-07): scrollIntoView also scrolled the app frame, shifting the whole page
    // up and leaving blank space at the bottom.
    if (r.top < s.top + 40 || r.bottom > s.bottom - 140) scroller.scrollBy({ top: r.top + r.height / 2 - (s.top + s.height / 2), behavior: "smooth" });
  }

  // "回到文章" (was 看文字; the player now shows the text itself): go to the article, at the passage being read (the drawer for the original).
  async function showText() {
    const m = E.meta;
    if (!m) return;
    const k = E.q[Math.min(E.i, E.q.length - 1)]?.k || 0;
    const page = m.article.parent || m.article;   // a topic's source is read on its topic's page
    if (current !== page) {
      const idx = data.articles.indexOf(page);
      if (idx < 0) return;
      if (!list.classList.contains("is-active") && !detail.classList.contains("is-active")) document.querySelector('.nav-btn[data-nav="articles"]')?.click();
      openArticle(idx);
    } else if (!detail.classList.contains("is-active") && !WIDE.matches) {
      openArticle(data.articles.indexOf(page));
    }
    if (m.kind === "en") await openReader(m.article);
    highlight(k);
  }

  function stopListening() {
    E.stop();
    E.q = []; E.meta = null; offer = false;
    highlight(null);
    openSheet(false);
    hideMini();
  }

  let minimised = false;
  function minimise(on) {
    minimised = on;
    mini.classList.toggle("is-min", on);
    mini.setAttribute("aria-label", on ? "正在收听，点一下展开" : "正在收听");
    place();
  }
  function showMini(a, sub) {
    if (mini.classList.contains("hidden")) {   // first time on this device: the swipe is not visible, so say it
      let seen = true;
      try { seen = localStorage.getItem("signal.miniHint.v1") === "1"; localStorage.setItem("signal.miniHint.v1", "1"); } catch {}
      if (!seen) setTimeout(() => toast("点右边的箭头或向右滑，收听条会收到边上"), 1200);
    }
    mini.classList.toggle("is-min", minimised);
    mini.classList.remove("hidden");
    device.classList.add("is-listening");
    if (shownArt !== a) {  // only when the article changes, so the picture does not reload on every tick
      shownArt = a;
      mini.querySelector(".pmini__art").innerHTML = coverHtml(a, "pmini__img");
      mini.querySelector(".pmini__title").textContent = a.title;
      sheet.querySelector(".psheet__art").innerHTML = coverHtml(a, "psheet__img");
      sheet.querySelector(".psheet__thumb").innerHTML = coverHtml(a, "psheet__thumbimg");
      toneFor(a);
      sheet.querySelector(".psheet__title").textContent = a.title;
    }
    if (sub) mini.querySelector(".pmini__sub").textContent = sub;
    place();
  }
  function hideMini() { mini?.classList.add("hidden"); device.classList.remove("is-listening"); clearInterval(tick); tick = null; }

  // Where the mini player sits: above the tab bar, the article's button row, or at the bottom of the drawer.
  function place() {
    if (!mini || mini.classList.contains("hidden")) return;
    const nav = $("#bottom-nav"), nr = nav.getBoundingClientRect(), dr = device.getBoundingClientRect();
    const navShown = getComputedStyle(nav).display !== "none";
    const rail = navShown && nr.height > dr.height / 2;
    const G = 20;   // the content edge (articles.css --gutter); the bar lines up with it
    let bottom = 12, left = G;
    if (readerOpen()) bottom = 12;
    else if (detail.classList.contains("is-active") || (WIDE.matches && device.classList.contains("art-mode"))) bottom = detail.querySelector(".detail-cta").offsetHeight + 8;  // above the article's button row
    else if (navShown && !rail) bottom = nav.offsetHeight + 8;
    if (rail) left = nr.right - dr.left + 8;
    // On a wide screen the bar does not stretch: at most 560 px, centred in the space it has.
    if (WIDE.matches && device.classList.contains("art-mode")) {  // side by side: centre it under the article
      const ar = detail.getBoundingClientRect();
      left = ar.left - dr.left + 16;
      var room = ar.width - 32;
    } else var room = dr.width - left - (rail ? 8 : G);
    const width = Math.min(room, 560);
    if (room > width) left += (room - width) / 2;
    mini.style.bottom = `${bottom}px`;
    mini.style.left = `${left}px`;
    mini.style.right = "auto";
    mini.style.width = `${width}px`;
  }

  // Where the passage being read sits in the text view. Alone, its top a third of the way down. With its Chinese line
  // under it (译), the whole block, English and Chinese, is kept on screen together (owner, 2026-12-03: the current
  // passage's translation fell below the screen while the previous one's showed above): centred when it fits, its
  // top near the top when it is taller than the view.
  function placeNow(box, now) {
    if (!box.offsetParent || !now) return;
    const y = now.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop;
    const h = now.offsetHeight, H = box.clientHeight;
    const both = !!now.querySelector(".psheet__zh:not(:empty)");
    const top = !both ? y - H * 0.3 : h < H * 0.76 ? y - (H - h) / 2 : y - H * 0.14;   // clear of the top fade
    box.scrollTo({ top, behavior: "smooth" });
  }

  // Bilingual reading (owner's decision, 2026-12-03): with 译 on, each passage of the English original gets a Chinese
  // line under it, translated by api/translate.js a few passages ahead of where the reader is. Kept for this visit
  // only; marked as AI translation in the player.
  let trOn = (() => { try { return localStorage.getItem("signal.tr.v1") === "1"; } catch { return false; } })();
  const trCache = new Map(), trBusy = new Set();
  let trFailed = false;
  // Translate passages i … i + n - 1 of an article into the cache, and fill them in wherever they are showing.
  async function askTr(article, i, n) {
    const url = article.url, key = readKey();
    for (let j = i; j < i + n; j++) trBusy.add(`${url}|${j}`);
    try {
      const r = await fetch(`/api/translate?url=${encodeURIComponent(url)}&k=${i}&n=${n}${article.adhoc ? "&own=1" : ""}`, { headers: key ? { "X-Signal-Key": key } : {} });
      if (!r.ok) throw r.status;
      const { t } = await r.json();
      t.forEach((zh, d) => {
        trCache.set(`${url}|${i + d}`, zh);
        const span = E.meta?.article?.url === url && E.meta.kind === "en" && sheet?.querySelector(`[data-zh="${i + d}"]`);
        if (span) span.textContent = zh;
      });
      return t;
    } finally { for (let j = i; j < i + n; j++) trBusy.delete(`${url}|${j}`); }
  }
  function ensureTr(m, from) {
    const url = m.article.url, last = Math.min(m.passages.length - 1, from + 7);
    let i = Math.max(0, from);
    while (i <= last && (trCache.has(`${url}|${i}`) || trBusy.has(`${url}|${i}`))) i++;
    if (i > last || trFailed) return;
    const n = Math.min(4, last - i + 1);
    askTr(m.article, i, n)
      .then(t => {
        const box = sheet.querySelector(".psheet__text"), now = box.querySelector(".is-now");
        if (now && +now.dataset.k >= i && +now.dataset.k < i + t.length) placeNow(box, now);
        if (E.meta?.article?.url === url && trOn) { lastK = -1; render(); ensureTr(E.meta, from); }
        drawerTr();
      })
      .catch(() => { trFailed = true; toast("翻译暂时不可用，稍后再试"); setTimeout(() => { trFailed = false; }, 60000); });
  }

  // The listen button on the article page: the guide's rough length, or the state while it is this guide playing.
  function listenLabel() {
    const b = detail.querySelector("[data-art-speak]");
    if (!b || !current) return;
    const m = E.meta, mine = m?.article === current && m.kind === "zh" && E.q.length;
    const label = mine ? (E.playing ? "暂停" : "继续听") : "听导读";
    b.querySelector(".art-listen__label").textContent = label;
    b.classList.toggle("is-on", !!(mine && E.playing));
    const chars = guidePassages(current).reduce((n, p) => n + p.text.length, 0);
    b.querySelector(".art-listen__len").textContent = mine ? "" : `约 ${Math.max(1, Math.round(chars / 4.2 / 60))} 分钟`;
  }
  function render() {
    listenLabel();
    if (!mini) return;
    const m = E.meta;
    if (!m) return;
    const onVideos = document.querySelector(".screen--videos")?.classList.contains("is-active");
    if (!onVideos) showMini(m.article, ""); else hideMini();
    const pos = E.pos(), total = E.total || 1;
    const k = E.q[Math.min(E.i, E.q.length - 1)]?.k ?? 0, n = m.passages.length;
    const label = m.kind === "zh" ? `中文导读 · ${k + 1}/${n}` : `英文原文${m.part === "全文" ? "" : "（开头部分）"} · ${k + 1}/${n}`;
    const playing = E.playing;
    mini.querySelector(".pmini__sub").textContent = offer ? "导读读完了，接着读英文原文？" : label;
    mini.querySelector('[data-p="toggle"]').innerHTML = playing ? ICON.pause : ICON.play;
    mini.querySelector('[data-p="toggle"]').setAttribute("aria-label", playing ? "暂停" : "播放");
    mini.querySelector('[data-p="toggle"]').classList.toggle("hidden", offer);
    mini.querySelector(".pmini__go").classList.toggle("hidden", !offer);
    mini.querySelector(".pmini__bar i").style.width = `${(pos / total) * 100}%`;
    mini.style.setProperty("--p", `${Math.min(100, (pos / total) * 100).toFixed(1)}%`);
    mini.classList.toggle("is-playing", playing);
    // full player
    sheet.querySelector(".psheet__sub").textContent = `${m.article.publisher || ""} · ${label}`;
    const nowZh = trOn && m.kind === "en" && !offer ? trCache.get(`${m.article.url}|${k}`) : "";
    sheet.querySelector(".psheet__now").innerHTML = esc(offer ? "导读读完了。" : (m.passages[k]?.text || "")) + (nowZh ? `<span class="psheet__zh" lang="zh-CN">${esc(nowZh)}</span>` : "");
    // The passages, read along: built once per article and part, the current one lit and kept in view.
    const box = sheet.querySelector(".psheet__text");
    const id = `${m.article.url}|${m.kind}|${m.passages.length}`;
    if (textFor !== id) {
      textFor = id; lastK = -1;
      box.lang = m.kind === "zh" ? "zh-CN" : "en";
      box.innerHTML = m.passages.map((p, i) => {
        const [h, ...rest] = m.kind === "zh" ? p.text.split("：") : [""];
        const head = m.kind === "zh" && rest.length && h.length < 40 ? `<small>${esc(h)}</small>` : "";
        const zh = m.kind === "en" && trOn ? `<span class="psheet__zh" lang="zh-CN" data-zh="${i}">${esc(trCache.get(`${m.article.url}|${i}`) || "")}</span>` : "";
        return `<p data-k="${i}">${head}${esc(head ? rest.join("：") : p.text)}${zh}</p>`;
      }).join("");
    }
    const trBtn = sheet.querySelector('[data-p="tr"]');
    trBtn.classList.toggle("hidden", m.kind !== "en");
    trBtn.classList.toggle("is-on", trOn);
    trBtn.setAttribute("aria-pressed", String(trOn));
    if (trOn && m.kind === "en") ensureTr(m, k);
    if (k !== lastK) {
      lastK = k;
      box.querySelectorAll(".is-now").forEach(x => x.classList.remove("is-now"));
      const now = box.querySelector(`[data-k="${k}"]`);
      if (now) {
        now.classList.add("is-now");
        placeNow(box, now);
      }
    }
    sheet.querySelector(".psheet__now").lang = m.kind === "zh" ? "zh-CN" : "en";
    const seek = sheet.querySelector('[data-p="seek"]');
    if (document.activeElement !== seek) seek.value = Math.round((pos / total) * 1000);
    seek.style.setProperty("--v", `${seek.value / 10}%`);
    sheet.querySelector(".psheet__t0").textContent = clock(E.secs(pos));
    sheet.querySelector(".psheet__t1").textContent = `-${clock(E.secs(total - pos))}`;
    sheet.querySelector('.psheet__play').innerHTML = playing ? ICON.pause : ICON.play;
    sheet.querySelector('.psheet__play').setAttribute("aria-label", playing ? "暂停" : "播放");
    sheet.querySelector('[data-p="rate"]').textContent = `${E.rate}x`;
    if (sheet.dataset.bg !== scene) setScene(scene);
    sheet.querySelector(".psheet__offer").classList.toggle("hidden", !offer);
    sheet.querySelector('[data-p="mode-zh"]').classList.toggle("is-on", m.kind === "zh");
    sheet.querySelector('[data-p="mode-en"]').classList.toggle("is-on", m.kind === "en");
    sheet.querySelector('[data-p="mode-en"]').disabled = !canRead(m.article);
    // a light clock for the progress while playing
    if (playing && !tick) tick = setInterval(render, 500);
    if (!playing && tick) { clearInterval(tick); tick = null; }
  }

  {
    build();
    // Listening, given room and a label (owner, 2026-12-03: the small speaker icon undersold it): the bottom row is
    // the two ways to take in an article, 听导读 and 读原文; save moved to the top bar.
    const speakBtn = `<button class="art-listen" data-art-speak aria-label="收听导读"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9.5h3.2L12 5.5v13l-4.8-4H4z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/></svg><span class="art-listen__label">听导读</span><small class="art-listen__len"></small></button>`;
    detail.querySelector("#article-open").insertAdjacentHTML("beforebegin", speakBtn);
    // On the article page: listen to the guide (or pause it if it is this article's guide that is playing).
    detail.querySelector("[data-art-speak]").addEventListener("click", () => {
      const m = E.meta;
      if (m?.article === current && m.kind === "zh" && E.q.length) { E.playing ? E.pause() : E.play(); render(); }
      else listen(current, "zh");
    });
    // In the drawer: listen to the original, from the passage shown.
    detail.addEventListener("click", e => {
      if (e.target.closest("[data-reader-tr]")) { setTr(!trOn || !!trStop); render(); return; }   // after a failure, a tap tries again
      if (!e.target.closest("[data-reader-speak]")) return;
      const a = reader?.shown?.a || current;   // what the drawer shows: on a topic card, one of its sources
      const m = E.meta;
      if (m?.article === a && m.kind === "en" && E.q.length) { E.playing ? E.pause() : E.play(); render(); return; }
      const hit = reader.root.querySelector(".hit");
      const els = screenEls("en", a);
      const k = hit ? Math.max(0, els.findIndex(el => el === hit || el.contains(hit) || hit.contains(el))) : 0;
      listen(a, "en", k);
    });
    // The bar follows the page: re-place it, and pause while a video page is open (videos have their own sound).
    const reflow = () => {
      if (!E.meta) return;
      if (document.querySelector(".screen--videos")?.classList.contains("is-active") && E.playing) E.pause();
      render(); place();
    };
    document.querySelectorAll(".screen").forEach(el => new MutationObserver(reflow).observe(el, { attributes: true, attributeFilter: ["class"] }));
    addEventListener("resize", place);
    // iOS stops speaking when the app goes to the background; show it as paused when it comes back.
    document.addEventListener("visibilitychange", () => {
      if (E === Speaker && document.visibilityState === "visible" && E.playing && !speechSynthesis.speaking) { E.pause(); render(); }
    });
  }
  // After the page or the drawer re-renders, the passage being read is highlighted again.
  window.SignalPlayer = {
    rebind() { if (E.meta && E.q.length) { highlight(E.q[Math.min(E.i, E.q.length - 1)]?.k); place(); } },
    place,
  };

  $("#article-open").addEventListener("click", e => {
    if (e.currentTarget.dataset.reader !== "1" || !current) return;
    e.preventDefault();
    openReader(current);
  });
  // "原文↗" next to a guide line, a fact or a quote: open the drawer at that passage instead of leaving Signal.
  // A saved link's page: make the guide.
  detail.addEventListener("click", e => {
    if (!e.target.closest("[data-detail-guide]") || !current?.saved) return;
    analyseSaved(current.url);
  });
  // From a topic card to Signal's own card for one of its sources, and Back to the topic where the reader was.
  let backTo = [];   // [{ item, top, returnTo }]
  detail.addEventListener("click", e => {
    const b = e.target.closest("[data-card]");
    if (!b || !current?.topic) return;
    e.preventDefault();
    backTo.push({ item: current, top: $("#article-scroll").scrollTop, returnTo });
    returnTo = null;
    openArticle(+b.dataset.card);
  });
  detail.addEventListener("click", e => {
    const link = e.target.closest("a.vsrc");
    if (link && current?.topic) {   // a topic card: the drawer for a source that allows it, else the link as it is
      const src = link.dataset.src && sourceArticle(current, link.dataset.src);
      if (!src) return;
      e.preventDefault();
      const m = (link.getAttribute("href") || "").match(/#:~:text=(.+)$/);
      openReader(src, m ? decodeURIComponent(m[1]) : undefined);
      return;
    }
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
    closeReader(true);
    stopAudio();
    const back = backTo.pop();
    if (back) {   // back to the topic card this one was opened from
      returnTo = back.returnTo;
      openArticle(data.articles.indexOf(back.item));
      requestAnimationFrame(() => { $("#article-scroll").scrollTop = back.top; });
      return;
    }
    if (returnTo === "saved") { returnTo = null; document.querySelector('.nav-btn[data-nav="saved"]')?.click(); return; }
    showScreen("articles");
    requestAnimationFrame(() => { $("#articles-scroll").scrollTop = listTop; });
  });

  // Player background (owner, 2026-12-04): the plain tone gradient (the default), a photo, or the reader's own picture.
  // The photos are free to use (Unsplash License, CC0, public domain: none asks for a credit on the page), with their
  // sources in assets/bg/CREDITS.md; no credit line in the picker or under 关于 Signal (owner, 2026-12-04 and 12-06). 我的图 is a picture from
  // the reader's own device, kept only on that device (never uploaded). The choice is kept on the device, like 译.
  const PHOTOS = {   // owner's picks (2026-12-04): night scenes, then a colour wheel (green, blue, violet, red, brown)
    aurora: { name: "极光" },
    trees: { name: "林梢" },
    tree: { name: "孤树" },
    milkyway: { name: "银河" },
    peak: { name: "星峰" },
    snow: { name: "雪林" },
    leaves: { name: "青叶" },
    deepblue: { name: "深蓝" },
    violet: { name: "紫涡" },
    leaf: { name: "红叶" },
    sandstone: { name: "砂岩" },
  };
  const SCENES = ["plain", ...Object.keys(PHOTOS), "mine"];
  const sceneName = v => (v === "plain" ? "纯色" : v === "mine" ? "我的图" : PHOTOS[v].name);
  const MINE_KEY = "signal.pbg.mine";
  const mine = () => { try { return localStorage.getItem(MINE_KEY) || ""; } catch { return ""; } };
  let scene = (() => { try { const v = localStorage.getItem("signal.pbg.v1"); return SCENES.includes(v) && (v !== "mine" || mine()) ? v : "plain"; } catch { return "plain"; } })();
  function setScene(v) {
    if (v === "mine" && !mine()) v = "plain";
    scene = v;
    try { localStorage.setItem("signal.pbg.v1", v); } catch {}
    if (!sheet) return;
    sheet.dataset.bg = v;
    // Full addresses: a url() in a custom property is read against the stylesheet's folder (web/), not the page.
    const abs = path => new URL(path, document.baseURI).href;
    const url = PHOTOS[v] ? abs(`assets/bg/${v}.jpg`) : v === "mine" ? mine() : "";
    const bg = sheet.querySelector(".psheet__bg");
    bg.style.setProperty("--bg-tall", url ? `url("${url}")` : "none");
    if (PHOTOS[v]) bg.style.setProperty("--bg-wide", `url("${abs(`assets/bg/wide/${v}.jpg`)}")`); else bg.style.removeProperty("--bg-wide");
    const b = sheet.querySelector('[data-p="bg"]');
    b.textContent = sceneName(v);
    b.setAttribute("aria-label", `背景：${sceneName(v)}，点一下换`);
    const pick = sheet.querySelector(".psheet__bgpick");
    pick.querySelectorAll("[data-scene]").forEach(t => t.classList.toggle("is-on", t.dataset.scene === v));
    const m = mine();
    pick.querySelector('[data-scene="mine"] .psheet__bgthumb').style.backgroundImage = m ? `url("${m}")` : "";
    pick.querySelector('[data-scene="mine"]').classList.toggle("is-empty", !m);
  }
  function bgPicker(open) {
    const pick = sheet.querySelector(".psheet__bgpick");
    pick.classList.toggle("hidden", !open);
    sheet.querySelector('[data-p="bg"]').setAttribute("aria-expanded", String(open));
  }
  // 我的图: read the picture here, scale it to the player's size and keep it on this device only.
  function chooseMine() {
    const input = Object.assign(document.createElement("input"), { type: "file", accept: "image/*" });
    input.addEventListener("change", () => {
      const f = input.files?.[0];
      if (!f) return;
      const img = new Image(), src = URL.createObjectURL(f);
      img.onload = () => {
        const H = Math.min(1800, img.naturalHeight), W = Math.round(img.naturalWidth * H / img.naturalHeight);
        const c = Object.assign(document.createElement("canvas"), { width: W, height: H });
        c.getContext("2d").drawImage(img, 0, 0, W, H);
        URL.revokeObjectURL(src);
        let data = c.toDataURL("image/jpeg", 0.72);
        if (data.length > 1.6e6) data = c.toDataURL("image/jpeg", 0.5);
        try { localStorage.setItem(MINE_KEY, data); } catch { toast("这张图太大，存不下，换一张试试"); return; }
        setScene("mine");
      };
      img.onerror = () => { URL.revokeObjectURL(src); toast("这张图打不开，换一张试试"); };
      img.src = src;
    });
    input.click();
  }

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
    recent: () => recentCards(),
    async openRecent(url) {
      if (!data) data = await load();
      const c = recentCards().find(x => x.url === url);
      if (!c) return;
      if (ytId(url)) { window.SignalVideos?.openSaved?.({ id: ytId(url), title: c.title, channel: c.platform }); return; }
      returnTo = "saved";
      openCard(c);
    },
    dropRecent: dropCard,
    saveVideo,
    hasVideo: id => recentCards().some(c => c.url === ytUrl(id)),
    dropVideo: id => dropCard(ytUrl(id)),
    // Opens over whatever page asked (owner, 2026-12-06: from 我的 it used to jump to the Articles tab first). The
    // drawer is at the app level; a finished card still opens on the article page.
    async paste() { if (!data) data = await load(); openPaste(); },
    hasKey: () => !!readKey(),
    synced: () => syncOn,   // the owner's analyses are synced across devices (api/saved.js)
    analyseSaved: url => analyseSaved(url),
    syncProblem: () => syncProblem,   // why syncing failed on the owner's device, or ""
    async open(id) {
      const arts = await this.all();
      const i = arts.findIndex(a => idOf(a) === id);
      if (i < 0) return false;
      returnTo = "saved";
      backTo = [];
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
      backTo = [];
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
  // An article opened from 我的 is read on its own, with its back button to 我的, not beside the Articles list it
  // did not come from (owner, 2026-12-07, iPad).
  const syncSplit = () => {
    const solo = detail.classList.contains("is-active") && (returnTo === "saved" || backTo.some(b => b.returnTo === "saved"));
    const on = list.classList.contains("is-active") || (detail.classList.contains("is-active") && !solo);
    device?.classList.toggle("art-mode", on);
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

  // Save to Signal from anywhere (owner, 2026-12-06): a bookmark in the browser or an iPhone shortcut opens
  // signal.wuqihang.com/#paste=<article address>, and the paste panel starts on it. The address stays in the
  // fragment, which is never sent to the server. One already analysed on this device opens its card instead.
  async function pasteFromHash() {
    const m = location.hash.match(/^#paste=(.+)$/);
    if (!m) return;
    let url = "";
    try { url = decodeURIComponent(m[1]); } catch { url = m[1]; }
    history.replaceState(history.state, "", location.pathname + location.search);
    if (!data) data = await load();
    const seen = recentCards().find(c => c.url === url);
    if (seen && !seen.saved) { openCard(seen); return; }
    if (syncOn) {   // the owner's devices: keep it in 稍后看; the guide is made when asked
      if (seen) { toast("已经在「稍后看」里了"); return; }
      try {
        const r = await syncFetch("POST", { url, source: "button" });
        const j = await r.json().catch(() => ({}));
        if (!j.item) { toast(j.error || "没能存进来"); return; }
        synced = [j.item, ...synced.filter(x => x.id !== j.item.id)];
        dispatchEvent(new Event("signal:adhoc"));
        notice("已存进「稍后看」", "去看看", () => document.querySelector('.nav-btn[data-nav="saved"]')?.click());
      } catch { toast("网络出错，没能存进来"); }
      return;
    }
    if (!list.classList.contains("is-active") && !detail.classList.contains("is-active")) document.querySelector('.nav-btn[data-nav="articles"]')?.click();
    openPaste();
    paste.input.value = url;
    analyse(url);
  }
  window.addEventListener("hashchange", pasteFromHash);
  // The owner's synced items first (api/saved.js; nothing for other devices), so a #paste= link knows where it goes.
  syncLoad().finally(pasteFromHash);
})();
