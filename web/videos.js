/* Signal · Videos tab (PRD §6.3, docs/plan-videos-tab.md).
 *
 * One video per screen, like a short-video feed: title and meta, the video, a segmented timeline built from the
 * evidence card's timestamps, and the evidence itself under it (guide summary first), scrolling on its own.
 * Articles live in their own screen (articles.js), which borrows evidenceHtml from here via window.SignalEvidence.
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
  const SIDE_BY_SIDE = matchMedia("(min-width: 1024px)");   // evidence beside the video (videos.css)
  const IPHONE = /iPhone|iPod/.test(navigator.userAgent);   // no fullscreen for page elements there

  // ----------------------------------------------------------
  // Data: the git-ignored local export on a developer's machine, else the public sample.
  // ----------------------------------------------------------
  let data = null;
  async function load() {
    const local = /^(localhost|127\.|192\.168\.|10\.|\[::1\])/.test(location.hostname);
    for (const url of [...(local ? ["data/videos.local.json"] : []), "data/videos.published.json", "data/videos.sample.json"]) {
      try {
        const res = await fetch(url, { cache: "no-cache" });
        if (res.ok) return await res.json();
      } catch { /* try the next one */ }
    }
    return { sample: true, videos: [] };
  }

  // The daily stream (owner, 2026-12-31; api/daily.js): a few new videos a day, picked and written up by AI with no
  // review step. One stream, no tabs, like the short-video apps: today first, then "今天的看完了", the days before,
  // and last the hand-checked picks from before the stream.
  let dailyAt = 0;
  async function loadDaily() {
    const local = /^(localhost|127\.|192\.168\.|10\.|\[::1\])/.test(location.hostname);
    for (const url of ["/api/daily", ...(local ? ["data/daily.local.json"] : [])]) {
      try {
        const r = await fetch(url, { signal: AbortSignal.timeout(8000) });
        if (r.ok) { dailyAt = Date.now(); return (await r.json()).days || []; }
      } catch { /* the picks still show */ }
    }
    return null;
  }
  const dayText = d => { const [, m, x] = d.split("-").map(Number); return `${m} 月 ${x} 日`; };
  const localDay = (back = 0) => { const d = new Date(Date.now() - back * 864e5); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
  const dayName = d => (d === localDay() ? "今天" : d === localDay(1) ? "昨天" : "");
  const fromDaily = (x, date) => ({
    ai: true, youtube: x.id, title: x.title, original: x.original, publisher: x.channel, published: String(x.published || "").slice(0, 10), publishedAt: x.published,
    duration_s: x.duration, start: x.start || 0, summary: [{ text: x.lead }], segments: x.sections, terms: x.terms, _day: date,
  });
  function joinStream(days, picks) {
    const out = [];
    (days || []).forEach((d, k) => {
      d.videos.forEach((x, n) => out.push(Object.assign(fromDaily(x, d.date), { _n: n + 1, _of: d.videos.length })));
      if (!k) out.push({ end: true, _day: d.date, n: d.videos.length });
    });
    const have = new Set(out.map(v => v.youtube).filter(Boolean));
    const old = picks.filter(v => !v.youtube || !have.has(v.youtube));
    return out.concat(old.map((v, n) => Object.assign(v, { _n: n + 1, _of: old.length })));
  }
  let picks = [], days = null;
  async function loadAll() {
    const [d, daily] = await Promise.all([load(), loadDaily()]);
    picks = (d.videos || []).filter(v => v.kind !== "article");  // articles are shown by articles.js
    days = daily || [];
    return { ...d, videos: joinStream(days, picks) };
  }
  let loading = null;
  const ensure = () => (loading ||= loadAll().then(d => { data = d; render(); }));
  // Left open overnight (a home-screen app): look again for a new day, and start from its first video.
  async function refresh() {
    if (!data || Date.now() - dailyAt < 20 * 60e3) return;
    const next = await loadDaily();
    const key = x => JSON.stringify((x || []).map(d => [d.date, d.videos.map(v => v.id)]));
    if (!next?.length || key(next) === key(days)) return;
    const newDay = next[0].date !== days[0]?.date, at = data.videos[current];
    if (!newDay && screen.classList.contains("is-active")) return;   // more of the same day: shown on the next visit
    days = next;
    data.videos = joinStream(days, picks);
    stopAll();
    render();
    const back = newDay || !at ? 0 : Math.max(0, data.videos.findIndex(v => (at.end ? v.end : vid(v) === vid(at))));
    requestAnimationFrame(() => { feed.scrollTop = back * feed.clientHeight; current = -1; settle(); });
  }
  document.addEventListener("visibilitychange", () => { if (!document.hidden && screen.classList.contains("is-active")) refresh(); });

  // Stored copies of YouTube's own preview pictures (scripts/thumbs/build.mjs; owner's decision, 2026-12-04): the
  // cover and three stills, shown from Signal's own site so they appear on any network.
  let thumbs = {};
  fetch("data/thumbs.json", { cache: "no-cache" }).then(r => (r.ok ? r.json() : {})).then(t => { thumbs = t || {}; }).catch(() => {});
  const ytPic = (v, name) => `https://i.ytimg.com/vi/${v.youtube}/${name}.jpg`;
  // From the site root: a stored path is also used inside CSS (--poster), where a relative one would resolve against
  // web/videos.css and miss (404, a blank poster).
  const stored = u => (thumbs[u] ? (/^(https?:|\/)/.test(thumbs[u]) ? thumbs[u] : "/" + thumbs[u]) : "");
  const stills = v => (v.youtube ? ["maxresdefault", "maxres1", "maxres2", "maxres3"].map(n => stored(ytPic(v, n)) || ytPic(v, n)) : []);

  // ----------------------------------------------------------
  // Formatting
  // ----------------------------------------------------------
  const mmss = s => { const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = String(s % 60).padStart(2, "0"); return h ? `${h}:${String(m).padStart(2, "0")}:${x}` : `${m}:${x}`; };
  const longText = s => (s >= 3600 ? `${Math.floor(s / 3600)} 小时${Math.floor(s % 3600 / 60) ? ` ${Math.floor(s % 3600 / 60)} 分钟` : ""}` : `${Math.max(1, Math.round(s / 60))} 分钟`);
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

  // Chapters for the progress bar: the card's own segment guide when it has one, else every timestamp on the card
  // starts a stretch (orange where it is promotion). A gap before the first one is drawn dimmer.
  function chapters(v) {
    const D = v.duration_s;
    if (!D) return [];
    let out;
    const segs = (v.segments || []).filter(s => s.t != null).sort((a, b) => a.t - b.t);
    if (segs.length) {
      out = segs.map((s, k) => ({ t: s.t, end: k + 1 < segs.length ? segs[k + 1].t : D, cat: "seg", h: s.h, p: plain(s.text || ""), seg: v.segments.indexOf(s) }));
    } else {
      const cl = clusters(v);
      out = cl.map((c, k) => ({ t: c.t, end: k + 1 < cl.length ? cl[k + 1].t : D, cat: c.cat, h: "", p: c.labels[0] }));
    }
    if (!out.length) return [{ t: 0, end: D, cat: "empty", h: "", p: "" }];
    if (out[0].t > 0) out.unshift({ t: 0, end: out[0].t, cat: "empty", h: "", p: "" });
    return out;
  }
  const CAT = { content: "内容", quote: "原话", promo: "推广", source: "出处" };

  // ----------------------------------------------------------
  // Render one screen per video. Two modes (design preview, 2026-12-03): watching (the video, its chapter bar, the
  // title, the guide and the chapter now playing; any up/down swipe changes video) and reading (the evidence card
  // pulled up from the bottom over the text, the video still in view; swipes only scroll the card).
  // ----------------------------------------------------------
  const endItem = (v, i) => `<article class="vitem vitem--end" data-i="${i}"><h2>${dayName(v._day) || dayText(v._day)}的看完了</h2><p>一共 ${v.n} 条，每天早上更新。<br>继续往下滑，是之前的视频。</p><button data-again>回到第一条</button></article>`;
  function barHtml(v) {
    const ch = (v._ch = chapters(v));
    const pct = x => Math.min(100, (x / v.duration_s) * 100).toFixed(2);
    return ch.map(c => `<span class="vbar__seg${c.cat === "promo" ? " is-promo" : c.cat === "empty" ? " is-empty" : ""}" style="left:${pct(c.t)}%;width:calc(${pct(c.end - c.t)}% - 2px)"><i></i></span>`).join("");
  }
  function item(v, i) {
    if (v.end) return endItem(v, i);
    const bar = barHtml(v);
    const promo = (v.promotion || []).filter(p => p.kind === "promo").length;
    const noAds = (v.promotion || []).some(p => p.kind === "no_ads");
    const chip = promo ? `<button class="vchip" data-to-promo>推广 ${promo}</button>`
      : noAds ? `<button class="vchip vchip--quiet" data-to-promo>UP 主说无广</button>` : "";
    const months = v.published ? monthsAgo(v.published) : null;
    const video = hasVideo(v)
      ? `<div class="vvideo" data-play${v.youtube ? ` style="--poster:url('${esc(stills(v)[0])}')"` : ""}><div class="vplay">▶</div><span>点击播放视频</span></div>${v.youtube || !IOS ? `<div class="vshield"></div>` : ""}
         ${v.youtube ? `<button class="vsound hidden" data-sound><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M17 9l5 6M22 9l-5 6"/></svg>开声音</button>` : ""}
         <div class="vflash hidden" aria-hidden="true"></div>
         <button class="vfull" data-full aria-label="全屏"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path class="vfull__in" d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/><path class="vfull__out" d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/></svg></button>`
      : `<div class="vvideo"><span>示例条目，没有视频</span></div>`;
    const segN = (v.segments || []).length, qN = (v.quotes || []).length;
    const sub = v.ai ? `AI 概括 · ${segN} 节 · 约 ${Math.max(1, Math.round(v.segments.reduce((n, s) => n + s.text.length, 0) / 350))} 分钟读完` : [segN ? `分段导读 ${segN}` : `内容 ${(v.content || []).length}`, qN ? `原话 ${qN}` : "", promo ? `推广 ${promo}` : "", "出处"].filter(Boolean).join(" · ");
    return `<article class="vitem${v.ai ? " vitem--ai" : ""}" data-i="${i}">
      <div class="vstage">
        <div class="vwrap">${video}</div>
        <div class="vbar" data-bar role="slider" aria-label="进度" aria-valuemin="0" aria-valuemax="${v.duration_s || 0}" aria-valuenow="0">
          <div class="vbar__track">${bar}</div><div class="vbar__knob"></div>
        </div>
        <div class="vbar__info"><span class="vbar__time">${v.duration_s ? mmss(v.duration_s) : ""}</span><span class="vbar__chap"></span>${v.start ? `<button class="vbar__head" data-head>从头看</button>` : ""}</div>
        <div class="vhead">
          ${i === 0 && data.sample ? `<p class="vsample">示例数据，只用来展示界面</p>` : ""}
          <h2 class="vtitle">${esc(v.title)}</h2>
          <div class="vmeta"><span class="vmeta__who">${esc(v.publisher)}</span><span class="vmeta__rest">· ${v.ai ? longText(v.duration_s) : esc(viewsText(v.views))}${v.published ? ` · ${agoPub(v.published)}` : ""}</span>${chip}${saveBtn(v)}</div>
          ${months != null && months > 12 ? `<div class="vold">${OLD_NOTICE}</div>` : ""}
        </div>
        <p class="vlede">${(v.summary || []).map(s => esc(s.text)).join("")}</p>
        <div class="vnow" data-now></div>
      </div>
      <section class="vsheet" aria-label="${v.ai ? "完整整理" : "证据卡"}">
        <button class="vsheet__grip" data-grip aria-expanded="false">
          <span class="vsheet__title">${v.ai ? "完整整理" : "证据卡"}<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 15l6-6 6 6"/></svg></span>
          <span class="vsheet__sub">${esc(sub)}</span>
        </button>
        <div class="vpanel">${evidenceHtml(v, i === data.videos.length - 1)}</div>
      </section>
    </article>`;
  }

  const vid = v => window.SignalIds.video(v);
  const saveBtn = v => {
    const on = !!window.SignalStore?.has("videos", vid(v));
    return `<button class="vsave${on ? " is-saved" : ""}" data-vsave="${esc(vid(v))}" aria-label="${on ? "取消收藏" : "收藏"}" aria-pressed="${on}"><svg viewBox="0 0 24 24" width="20" height="20" fill="${on ? "currentColor" : "none"}" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3h12v18l-6-3-6 3V3z"/></svg></button>`;
  };
  feed.addEventListener("click", e => {   // 听导读 in the slideshow (before any other handler sees the tap)
    const n = e.target.closest("[data-narrate]");
    if (!n) return;
    e.stopPropagation(); e.preventDefault();
    narrToggle(+n.closest(".vitem").dataset.i, n.dataset.narrate);
  }, true);
  feed.addEventListener("click", e => {
    const b = e.target.closest("[data-vsave]");
    if (!b) return;
    // The stream moves on, so a saved daily video keeps its title, channel and date (saved.js fromMeta).
    const v = videoOf(+b.closest(".vitem").dataset.i);
    window.SignalStore.toggle("videos", b.dataset.vsave, v?.ai ? { title: v.title, channel: v.publisher, published: v.publishedAt || "" } : undefined);
  });
  window.SignalStore?.subscribe(() => {  // reflect saves made here or on the Saved page
    $$("[data-vsave]").forEach(b => {
      const on = window.SignalStore.has("videos", b.dataset.vsave);
      b.classList.toggle("is-saved", on);
      b.setAttribute("aria-pressed", String(on));
      b.setAttribute("aria-label", on ? "取消收藏" : "收藏");
      b.querySelector("svg").setAttribute("fill", on ? "currentColor" : "none");
    });
  });

  function render() {
    const vids = data.videos || [];
    if (!vids.length) {
      feed.innerHTML = `<p class="vempty">现在取不到视频，稍后再试。</p>`;
      return;
    }
    feed.innerHTML = vids.map(item).join("");
    // Term explanations (terms.js): each video card underlines its own terms.
    window.SignalTerms?.bind(feed.closest(".screen"));
    feed.querySelectorAll(".vitem").forEach(el => window.SignalTerms?.mark([el.querySelector(".vlede"), el.querySelector(".vpanel")], vids[+el.dataset.i]?.terms));
    host.el = null; host.frame = null; host.ready = false; host.i = -1;
    bind();
    current = -1;
    settle();
  }

  // ----------------------------------------------------------
  // Playback. Bilibili's player cannot be told to seek, so a jump there loads a new player at that time.
  // YouTube: one shared player for the whole feed (owner, 2026-12-03). It sits in the feed over the current video's
  // box and scrolls with it; changing video only tells it what to play (loadVideoById), so it stays the same player.
  // On iPhone that matters: Safari lets a player make sound only after a tap inside the page, and keeps allowing it
  // for that same player, so one tap on "开声音" holds for every later video. The player takes commands by
  // postMessage (enablejsapi=1) and reports time, state and mute back, which drives our own progress bar.
  // Videos start with sound where the browser allows it; otherwise muted, with "开声音" shown.
  // ----------------------------------------------------------
  const itemEl = i => feed.children[i];
  const videoOf = i => data.videos[i];
  const hasVideo = v => !!(v.bvid || v.youtube);
  // localhost only: a stand-in player can be named for testing (localStorage "signal.ytmock"); never on the site.
  const YT = (/^(localhost|127\.)/.test(location.hostname) && localStorage.getItem("signal.ytmock")) || "https://www.youtube-nocookie.com";
  const st = [];   // per video: { t, state, muted, k }
  let mustMute = false;
  const host = { el: null, frame: null, ready: false, i: -1, state: -1, muted: false, queue: null };

  function makeHost() {
    host.el = document.createElement("div");
    host.el.className = "vhost";
    feed.appendChild(host.el);
    host.frame = null; host.ready = false; host.i = -1;
  }
  // Put the shared player exactly over item i's video box (feed coordinates, so it scrolls with the item).
  function placeHost(i) {
    const box = itemEl(i)?.querySelector(".vvideo");
    if (!host.el || !box) return;
    const fr = feed.getBoundingClientRect(), r = box.getBoundingClientRect();
    Object.assign(host.el.style, { top: `${r.top - fr.top + feed.scrollTop}px`, left: `${r.left - fr.left}px`, width: `${r.width}px`, height: `${r.height}px` });
  }
  addEventListener("resize", () => { if (host.i >= 0) placeHost(host.i); });

  function stopAll(except = -1) {
    if (narr.i !== except) narrStop();
    $$(".vitem").forEach((el, i) => {
      if (i === except) return;
      const box = el.querySelector("[data-play]");
      if (box && box.querySelector("iframe")) box.innerHTML = `<div class="vplay">▶</div><span>点击播放视频</span>`;
      el.querySelector("[data-sound]")?.classList.add("hidden");
      el.querySelector(".vbar")?.classList.remove("has-time");
    });
    if (host.el && host.i !== except) {   // the shared player belongs to another video now: pause and hide it
      if (host.ready) ytCommand(host.frame, "pauseVideo");
      host.el.classList.add("is-away");
    }
  }
  const ytCommand = (frame, func, args = []) =>
    frame?.contentWindow?.postMessage(JSON.stringify({ event: "command", func, args }), YT);
  const ytFrame = i => (host.ready && host.i === i ? host.frame : null);

  // After a video is asked to play: if it has not started with sound within ~2 s, the browser wants a tap first.
  let checkTimer = null;
  function checkStarted(i) {
    clearTimeout(checkTimer);
    checkTimer = setTimeout(() => {
      if (host.i !== i || host.state === 1 || host.state === 2) return;
      mustMute = true;
      ytCommand(host.frame, "mute");
      ytCommand(host.frame, "playVideo");
      itemEl(i)?.querySelector("[data-sound]")?.classList.remove("hidden");
    }, 2200);
  }

  // When YouTube cannot be reached (mainland China without a VPN, owner's friend, 2026-12-03), the player never
  // answers. The video box then becomes a slideshow of YouTube's own preview pictures (stored copies), and 听导读
  // reads our Chinese guide aloud, segment by segment, the chapter bar following along (owner's decision,
  // 2026-12-04: never the video's own sound or frames). Once YouTube answers, the slideshow goes. A network found
  // blocked is remembered for this visit, so the next videos go straight to their slideshow.
  // 图文 or 视频 (owner, 2026-12-04: guessing the network was still unreliable from mainland China): a switch in the
  // top bar, kept on this device, 图文 by default. In 图文 a YouTube video is its slideshow and the player is never
  // started, so nothing waits on the network; 视频 plays it, with the reachability check below as a safety net.
  // Bilibili videos always play (they work everywhere).
  // Until the reader chooses, the default follows the device's time zone (owner, 2026-12-04): mainland China's
  // zones start in 图文, everywhere else in 视频. Nothing is asked of the network.
  const CN_TZ = /^(Asia\/(Shanghai|Chongqing|Chungking|Harbin|Urumqi|Kashgar)|PRC)$/;
  let vmode = (() => {
    try { const v = localStorage.getItem("signal.vmode.v1"); if (v === "video" || v === "slides") return v; } catch {}
    try { return CN_TZ.test(Intl.DateTimeFormat().resolvedOptions().timeZone) ? "slides" : "video"; } catch { return "slides"; }
  })();
  let ytBlocked = (() => { try { return sessionStorage.getItem("signal.ytBlocked") === "1"; } catch { return false; } })();
  let watch = null, lastHeard = 0;
  const setBlocked = on => { ytBlocked = on; try { on ? sessionStorage.setItem("signal.ytBlocked", "1") : sessionStorage.removeItem("signal.ytBlocked"); } catch {} };
  // A video with chapters (owner, 2026-12-05): in 图文 the pictures change with the chapter, a swipe on them changes
  // chapter like a swipe on the chapter card, and the progress bar shows which one; no dots of their own and no turning
  // on a timer. A video without chapters keeps its four pictures, its dots and the timer.
  const hasChapters = v => (v._ch || []).filter(c => c.cat !== "empty").length > 1;
  const stillAt = (v, t) => { const D = v.duration_s || 1; return t == null ? 0 : t / D < 0.375 ? 1 : t / D < 0.625 ? 2 : 3; };
  function blocked(i, on) {
    const wrap = itemEl(i)?.querySelector(".vwrap");
    if (!wrap) return;
    if (!on) { wrap.querySelector(".vslides")?.remove(); if (narr.i === i) narrStop(); return; }
    if (wrap.querySelector(".vslides")) return;
    const v = videoOf(i);
    wrap.insertAdjacentHTML("beforeend", `<div class="vslides" role="region" aria-label="图文模式">
      ${stills(v).map((src, k) => `<img class="vslide${k ? "" : " is-on"}" src="${esc(src)}" alt="" draggable="false" referrerpolicy="no-referrer" onerror="this.remove()">`).join("")}
      <div class="vslides__top"><span>${vmode === "slides" ? "图文模式 · 右上角可切换到视频" : "当前网络打不开 YouTube · 图文模式"}</span>
        <a href="https://www.youtube.com/watch?v=${encodeURIComponent(v.youtube)}" target="_blank" rel="noopener">在 YouTube 打开 ↗</a></div>
      <div class="vslides__btns"><button class="vslides__listen" data-narrate="zh"><svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path class="vslides__play" d="M8 5.5v13l11-6.5z"/><path class="vslides__pause" d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z"/></svg><span>听导读</span></button>${guideOf(v, "en").length ? `<button class="vslides__listen vslides__listen--en" data-narrate="en"><svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path class="vslides__play" d="M8 5.5v13l11-6.5z"/><path class="vslides__pause" d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z"/></svg><span>听原话</span></button>` : ""}</div>
      ${hasChapters(v) ? "" : `<div class="vslides__dots" aria-hidden="true">${stills(v).map((_, k) => `<i${k ? "" : ` class="is-on"`}></i>`).join("")}</div>`}
    </div>`);
    if (hasChapters(v)) { const k = st[i]?.k; if (k != null && v._ch[k]) showSlide(i, stillAt(v, v._ch[k].t)); }
    else slideTimer(i);
  }
  // Slides turn on their own every 7 s; while the guide is read, the slide follows the segment being read.
  let slideTick = null;
  function slideTimer(i) {
    clearInterval(slideTick);
    slideTick = setInterval(() => {
      if ((narr.on && narr.i === i) || Date.now() < manualUntil) return;
      const box = itemEl(i)?.querySelector(".vslides");
      if (!box) return clearInterval(slideTick);
      const all = [...box.querySelectorAll(".vslide")], k = all.findIndex(x => x.classList.contains("is-on"));
      showSlide(i, (k + 1) % Math.max(1, all.length));
    }, 7000);
  }
  function showSlide(i, k) {
    const all = [...(itemEl(i)?.querySelectorAll(".vslide") || [])];
    if (!all.length) return;
    const on = Math.max(0, Math.min(k, all.length - 1));
    all.forEach((x, j) => x.classList.toggle("is-on", j === on));
    itemEl(i).querySelectorAll(".vslides__dots i").forEach((d, j) => d.classList.toggle("is-on", j === on));
  }
  // Swipe left or right on the pictures (or tap a dot) to look at them yourself, like an image post; the automatic
  // turning waits 12 s after a swipe, and the reading moves the picture again at its next segment.
  let manualUntil = 0;
  function stepSlide(i, d) {
    const all = [...(itemEl(i)?.querySelectorAll(".vslide") || [])];
    if (all.length < 2) return;
    const k = all.findIndex(x => x.classList.contains("is-on"));
    showSlide(i, (k + d + all.length) % all.length);
    manualUntil = Date.now() + 12000;
  }
  let swipe = null;
  feed.addEventListener("pointerdown", e => {
    const box = e.target.closest(".vslides");
    if (!box || e.target.closest("button, a")) return;
    swipe = { x: e.clientX, y: e.clientY, i: +box.closest(".vitem").dataset.i };
  });
  feed.addEventListener("pointerup", e => {
    if (!swipe) return;
    const dx = e.clientX - swipe.x, dy = e.clientY - swipe.y, i = swipe.i;
    swipe = null;
    if (Math.abs(dx) > 36 && Math.abs(dx) > Math.abs(dy) * 1.4) (hasChapters(videoOf(i)) ? stepChapter : stepSlide)(i, dx < 0 ? 1 : -1);
  });
  feed.addEventListener("pointercancel", () => { swipe = null; });

  // 听导读 for a video: the same passages api/tts.js rebuilds (lib/article.js videoGuidePassages): the summary, then
  // one per segment. The natural voice when the server has one, else the device's own voice.
  const vstrip = t => String(t || "").replace(/\{[at]:[^}]*\}/g, "").replace(/（§?[^）]*）\s*$/, "").replace(/\*\*/g, "").replace(/\s+/g, " ").trim();
  // 听原话: the short English quotes the card shows, in the order they are said (lib/article.js videoQuotePassages).
  function guideOf(v, lang = "zh") {
    if (lang === "en") return (v.quotes || []).map(q => {
      const m = String(q).match(/「([^」]+)」/), t = String(q).match(/\{t:(\d+)\}/);
      return m ? { text: m[1].trim(), t: t ? Number(t[1]) : null } : null;
    }).filter(Boolean).sort((a, b) => (a.t ?? 1e9) - (b.t ?? 1e9));
    const out = [];
    const sum = vstrip((v.summary || []).map(x => x.text).join(""));
    if (sum) out.push({ text: sum, t: null });
    if (v.segments?.length) v.segments.forEach(sg => out.push({ text: `${vstrip(sg.h)}：${vstrip(sg.text)}`, t: sg.t }));
    else (v.content || []).filter(e => typeof e === "string").forEach(e => out.push({ text: vstrip(e), t: null }));
    return out.filter(x => x.text);
  }
  const narr = { i: -1, lang: "zh", k: 0, on: false, paused: false, list: [], audio: null, device: false };
  function narrButton() {
    $$(".vslides__listen").forEach(b => {
      const mine = narr.i === +b.closest(".vitem").dataset.i && narr.lang === b.dataset.narrate;
      b.classList.toggle("is-on", mine && narr.on);
      b.querySelector("span").textContent = mine && narr.on ? "暂停" : mine && narr.paused ? "继续听" : b.dataset.narrate === "en" ? "听原话" : "听导读";
    });
  }
  function narrSay(i, k) {
    const v = videoOf(i), p = narr.list[k];
    if (!p) {
      narrStop(true);
      // The quotes are only the few short lines the card shows, never the whole talk; say so when they end.
      note(narr.lang === "en" ? `原话读完了：这张卡片收录的 ${narr.list.length} 句` : "导读读完了");
      return;
    }
    narr.k = k;
    // The picture and the chapter bar follow what is being read: the summary on the cover, a segment on the still
    // nearest to where it starts.
    const D = v.duration_s || 1;
    showSlide(i, stillAt(v, p.t));
    if (p.t != null) showTime(i, p.t);
    narrButton();
    // The natural voice, unless the server has none (probe). A failed passage is asked for once more and only then
    // read by the device's own voice, for that passage alone (owner, 2026-12-04: one error used to leave the slow,
    // mechanical device voice on for the rest of the visit). A load cut short by moving on is not a failure.
    if (narr.device) return deviceSay(i, k, p);
    narr.audio ||= new Audio();
    const url = ttsUrl(v, k, narr.lang);
    let retried = false;
    const start = src => {
      narr.audio.src = src;
      narr.audio.defaultPlaybackRate = narr.audio.playbackRate = narr.fast ? 2 : RATE;
      narr.audio.play().catch(e => {   // the browser wants a tap first: back to a plain 听导读 button
        if (e?.name !== "NotAllowedError" || narr.i !== i) return;
        narr.on = narr.paused = false; narr.k = 0;
        narrButton();
      });
    };
    narr.audio.onended = () => { if (narr.on && narr.i === i && narr.k === k) narrSay(i, k + 1); };
    narr.audio.onerror = () => {
      if (!narr.on || narr.i !== i || narr.k !== k || narr.audio.error?.code === 1) return;   // moved on, or aborted
      if (!retried) { retried = true; return start(`${url}&r=1`); }
      deviceSay(i, k, p);
    };
    start(url);
    // Ask for the next passage now, so it is ready (the server makes each one once; the CDN keeps it).
    if (narr.list[k + 1]) fetch(ttsUrl(v, k + 1, narr.lang)).catch(() => {});
  }
  const RATE = 1.12;   // a little brisker than the voice's own pace (owner, 2026-12-04: "有点慢")
  const ttsUrl = (v, k, lang) => `/api/tts?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${v.youtube}`)}&kind=${lang}&k=${k}${lang === "en" ? "&voice=m" : ""}`;
  function deviceSay(i, k, p) {
    const u = new SpeechSynthesisUtterance(p.text);
    u.lang = narr.lang === "en" ? "en-US" : "zh-CN";
    u.rate = 1.1;
    u.onend = () => { if (narr.on && narr.i === i && narr.k === k) narrSay(i, k + 1); };
    speechSynthesis.cancel();
    speechSynthesis.speak(u);
  }
  // Whether the server has a natural voice at all; without one, the device's voice reads everything.
  fetch("/api/tts?probe=1").then(r => (r.ok ? r.json() : { ready: false })).then(j => { narr.device = !j?.ready; }, () => { narr.device = true; });
  // 图文 plays like a short-video feed (owner, 2026-12-04): arriving at a video starts 听导读 with sound by itself.
  // Phones allow sound only after a tap, so the first tap anywhere in Videos (the tab itself included) quietly
  // unlocks the player's audio; from then on each video speaks as it comes up.
  let unlocked = false;
  function unlockAudio() {
    if (unlocked) return;
    unlocked = true;
    narr.audio ||= new Audio();
    // A twentieth of a second of silence, made here, played inside the tap.
    const n = 1102, buf = new ArrayBuffer(44 + n * 2), d = new DataView(buf);
    const w = (o, str) => [...str].forEach((c, j) => d.setUint8(o + j, c.charCodeAt(0)));
    w(0, "RIFF"); d.setUint32(4, 36 + n * 2, true); w(8, "WAVE"); w(12, "fmt "); d.setUint32(16, 16, true); d.setUint16(20, 1, true);
    d.setUint16(22, 1, true); d.setUint32(24, 22050, true); d.setUint32(28, 44100, true); d.setUint16(32, 2, true); d.setUint16(34, 16, true);
    w(36, "data"); d.setUint32(40, n * 2, true);
    const silent = URL.createObjectURL(new Blob([buf], { type: "audio/wav" }));
    narr.audio.src = silent;
    narr.audio.play().then(   // pause only the silence, never a reading that started in the same tap
      () => { if (narr.audio.src === silent) narr.audio.pause(); },
      e => { if (e?.name === "NotAllowedError") unlocked = false; });
    try { speechSynthesis.speak(Object.assign(new SpeechSynthesisUtterance(" "), { volume: 0 })); } catch {}
  }
  document.addEventListener("pointerup", e => {
    if (e.target.closest?.('.nav-btn[data-nav="videos"]') || screen.contains(e.target)) unlockAudio();
  }, true);
  function autoListen(i) {
    if (narr.i === i && (narr.on || narr.paused)) return;   // already reading this one, or paused by the reader
    narrToggle(i, "zh");
  }
  function narrToggle(i, lang = "zh") {
    if (narr.lang !== lang && narr.i === i) narrStop();   // the other button: start that one instead
    narr.lang = lang;
    if (narr.on && narr.i === i) {   // pause
      narr.on = false; narr.paused = true;
      narr.audio?.pause();
      if (speechSynthesis.speaking) speechSynthesis.pause();
      narrButton();
      return;
    }
    if (narr.i === i && narr.paused) {   // resume
      narr.on = true; narr.paused = false;
      if (speechSynthesis.paused || speechSynthesis.speaking) speechSynthesis.resume();
      else narr.audio.play().catch(() => narrSay(i, narr.k));
      narrButton();
      return;
    }
    narrStop();
    Object.assign(narr, { i, k: 0, on: true, list: guideOf(videoOf(i), lang) });
    narrSay(i, 0);
  }
  function narrStop(done = false) {
    narr.on = false; narr.paused = false;
    narr.audio?.pause();
    try { speechSynthesis.cancel(); } catch {}
    if (done) narr.k = 0;
    narrButton();
  }
  function heard() {
    lastHeard = Date.now();
    clearTimeout(watch);
    if (ytBlocked) { setBlocked(false); if (vmode === "video") $$(".vitem").forEach((el, k) => blocked(k, false)); }
  }

  // Is YouTube reachable from here? A tiny request to the embed site's connectivity address (an empty 204 answer)
  // is asked once as the page opens, long before the player would have shown its spinner (owner, 2026-12-04:
  // detection took almost half a minute). A request that fails outright means blocked at once; one with no answer
  // after 4 s counts as blocked too, but it keeps going, and if YouTube answers late (a slow VPN's first
  // connection) the slideshow goes and the video plays. Each video on a blocked network asks again, so a VPN
  // switched on later is noticed.
  let probing = null;
  function reachable() {
    probing ||= new Promise(done => {
      const t = setTimeout(() => done(false), 4000);
      fetch(`${YT}/generate_204`, { mode: "no-cors", cache: "no-store" }).then(
        () => { clearTimeout(t); done(true); if (ytBlocked) back(); },
        () => { clearTimeout(t); done(false); });
    }).then(ok => { probing = null; return ok; });
    return probing;
  }
  function back() {   // YouTube answered after all: leave the slideshow and play where we are
    heard();
    if (current >= 0 && videoOf(current)?.youtube && screen.classList.contains("is-active")) playYouTube(current, st[current]?.t || 0);
  }
  if (vmode === "video") reachable().then(ok => {
    if (ok || ytBlocked) return;
    setBlocked(true);
    if (current >= 0 && videoOf(current)?.youtube && screen.classList.contains("is-active")) { stopAll(); blocked(current, true); }
  });

  function playYouTube(i, t) {
    if (vmode === "slides") { blocked(i, true); autoListen(i); return; }
    if (ytBlocked) {   // known blocked: the slideshow now, and a quiet check whether YouTube is back
      blocked(i, true);
      reachable().then(ok => { if (ok && current === i && ytBlocked) back(); });
      return;
    }
    clearTimeout(watch);
    const asked = Date.now();
    watch = setTimeout(() => { if (host.i === i && lastHeard < asked) { setBlocked(true); blocked(i, true); } }, 6000);
    const v = videoOf(i);
    if (!host.el) makeHost();
    placeHost(i);
    host.el.classList.remove("is-away");
    $$(".vitem").forEach((el, k) => el.classList.toggle("uses-host", k === i));
    if (host.ready && host.i === i) {   // same video: seek in place
      ytCommand(host.frame, "seekTo", [+t, true]);
      ytCommand(host.frame, "playVideo");
      return;
    }
    st[i] = { t: +t, state: -1, muted: host.muted, k: st[i]?.k };
    host.i = i; host.state = -1;
    itemEl(i).querySelector("[data-sound]")?.classList.toggle("hidden", !(mustMute && host.muted !== false));
    if (host.ready) {                    // another video in the same player: keeps its sound permission
      ytCommand(host.frame, "loadVideoById", [{ videoId: v.youtube, startSeconds: Math.floor(+t) }]);
      checkStarted(i);
      return;
    }
    if (host.frame) { host.queue = { i, t }; return; }   // still loading the first one: play this when ready
    createPlayer(v, t, { muted: mustMute, controls: false, autoplay: true });
  }
  function createPlayer(v, t, { muted, controls, autoplay }) {
    const src = `${YT}/embed/${encodeURIComponent(v.youtube)}?start=${Math.floor(+t)}&autoplay=${autoplay ? 1 : 0}&mute=${muted ? 1 : 0}&playsinline=1&rel=0&controls=${controls ? 1 : 0}&modestbranding=1&iv_load_policy=3&enablejsapi=1&origin=${encodeURIComponent(location.origin)}`;
    host.ready = false;
    host.el.innerHTML = `<iframe allow="autoplay; fullscreen; encrypted-media; picture-in-picture" allowfullscreen src="${src}"></iframe>`;
    host.frame = host.el.querySelector("iframe");
    host.frame.onload = () => {
      host.ready = true;
      host.frame.contentWindow?.postMessage(JSON.stringify({ event: "listening", id: 1, channel: "widget" }), YT);
      if (!autoplay) return;   // waiting for a tap on YouTube's own play button
      // autoplay=1 alone is not always honoured; ask again once the player can hear us.
      [300, 1200].forEach(ms => setTimeout(() => { if (host.state !== 1 && host.state !== 2) ytCommand(host.frame, "playVideo"); }, ms));
      if (host.queue) {   // the reader moved on while the first video loaded: play the one they are on now
        const q = host.queue; host.queue = null;
        placeHost(q.i);
        ytCommand(host.frame, "loadVideoById", [{ videoId: videoOf(q.i).youtube, startSeconds: Math.floor(+q.t) }]);
        checkStarted(q.i);
        return;
      }
      if (!muted) checkStarted(host.i);
    };
  }

  function playAt(i, t = 0) {
    const v = videoOf(i);
    const box = itemEl(i).querySelector("[data-play]");
    if (!hasVideo(v) || !box) return;
    stopAll(i);
    showTime(i, +t);
    if (v.youtube) return playYouTube(i, t);
    $$(".vitem").forEach(el => el.classList.remove("uses-host"));
    box.innerHTML = `<iframe allow="autoplay; fullscreen" allowfullscreen src="https://player.bilibili.com/player.html?bvid=${encodeURIComponent(v.bvid)}&t=${Math.floor(+t)}&autoplay=1&muted=1&danmaku=0"></iframe>`;   // muted: phones let a muted video start on its own (Bilibili's own unmute button then turns sound on)
    if (+t > 0) {  // cover the player's loading screen with where we are going
      const note = document.createElement("div");
      note.className = "vjump";
      note.textContent = `正在跳到 ${mmss(Math.floor(+t))}…`;
      box.appendChild(note);
      box.querySelector("iframe").onload = () => setTimeout(() => note.remove(), 900);
    }
  }

  // What the shared YouTube player reports: time (moves the bar and the chapter card), state and mute.
  addEventListener("message", e => {
    if (e.origin !== YT && e.origin !== "https://www.youtube.com") return;
    // 最新 player: once YouTube reports the video's duration, stop offering a guide for videos over 90 min.
    const lf = latestPlayer?.querySelector("iframe");
    if (lf && e.source === lf.contentWindow) {
      let d;
      try { d = typeof e.data === "string" ? JSON.parse(e.data) : e.data; } catch { return; }
      const dur = Number(d?.info?.duration);
      if (dur > 0 && latestPlayer._dur !== dur) {
        latestPlayer._dur = dur;
        if (dur > MAX_GUIDE_SEC) markTooLong(latestPlayer, dur);
      }
      return;
    }
    if (!host.frame || e.source !== host.frame.contentWindow) return;
    heard();
    let d;
    try { d = typeof e.data === "string" ? JSON.parse(e.data) : e.data; } catch { return; }
    if (!d?.info || host.i < 0) return;
    const i = host.i, el = itemEl(i), s = (st[i] ||= { t: 0, state: -1, muted: true });
    if (d.info.playerState != null) { s.state = host.state = d.info.playerState; }
    // The length in an AI write-up is Gemini's; the player knows the real one, so the chapter bar is redrawn.
    const v = videoOf(i), real = Math.round(+d.info.duration);
    if (v.ai && real > 0 && Math.abs(real - v.duration_s) > 3) {
      v.duration_s = real;
      v.segments = v.segments.filter(x => x.t < real);
      el.querySelector(".vbar__track").innerHTML = barHtml(v);
      el.querySelector(".vbar").setAttribute("aria-valuemax", real);
      el.querySelector(".vmeta__rest").textContent = `· ${longText(real)}${v.published ? ` · ${agoPub(v.published)}` : ""}`;
      s.k = null;
    }
    if (d.info.muted != null) {
      s.muted = host.muted = d.info.muted;
      if (!host.muted) mustMute = false;
      el.querySelector("[data-sound]")?.classList.toggle("hidden", !s.muted);
    }
    if (d.info.currentTime != null && !el.querySelector(".vbar.is-scrub")) {
      el.querySelector(".vbar").classList.add("has-time");
      showTime(i, d.info.currentTime);
    }
  });

  // Move the bar to t, fill the chapters before it, and show the chapter that holds it.
  function showTime(i, t) {
    const v = videoOf(i), el = itemEl(i), ch = v._ch || [];
    if (!el || !v.duration_s) return;
    const s = (st[i] ||= { t: 0, state: -1, muted: true });
    s.t = t;
    const bar = el.querySelector(".vbar");
    bar.style.setProperty("--p", Math.min(1, t / v.duration_s));
    bar.setAttribute("aria-valuenow", String(Math.floor(t)));
    bar.querySelectorAll(".vbar__seg > i").forEach((f, k) => {
      const c = ch[k];
      f.style.width = `${Math.max(0, Math.min(1, (t - c.t) / (c.end - c.t))) * 100}%`;
    });
    el.querySelector(".vbar__time").textContent = `${mmss(Math.floor(t))} / ${mmss(v.duration_s)}`;
    let k = 0;
    ch.forEach((c, j) => { if (c.t <= t + 0.5) k = j; });
    if (ch[k]?.cat === "empty" && ch[k + 1]) k += 1;   // before the first chapter: show what comes first
    if (s.k !== k) { s.k = k; showChapter(i, k); }
  }
  // Swipe the chapter card (owner, 2026-12-05): left for the next chapter, right for the previous one. The video jumps
  // to that chapter's start; in 图文 the reading moves there (the guide's passage for that segment, or the first quote
  // from there on); with nothing playing, the bar and the card move.
  function stepChapter(i, d) {
    const v = videoOf(i), ch = v._ch || [], el = itemEl(i), now = el?.querySelector("[data-now]");
    if (!now) return;
    let j = (st[i]?.k ?? 0) + d;
    while (ch[j] && ch[j].cat === "empty") j += d;
    if (!ch[j]) {   // already the first or last: a small nudge instead
      now.classList.remove("is-bump"); void now.offsetWidth; now.classList.add("is-bump");
      return;
    }
    const c = ch[j];
    now.dataset.dir = d > 0 ? "next" : "prev";
    if (el.querySelector(".vslides")) {
      if (narr.i === i && (narr.on || narr.paused)) {
        const k = narr.list.findIndex(p => p.t != null && p.t >= c.t - 1);
        if (k >= 0) { narr.on = true; narr.paused = false; narrSay(i, k); }
        else showTime(i, c.t);
        return;
      }
      showTime(i, c.t);
      return;
    }
    if (hasVideo(v)) playAt(i, c.t); else showTime(i, c.t);
  }

  // Where to scroll a panel so that x sits `gap` px below its top (measured on screen: offsetTop counts from the
  // nearest positioned box, which is not the panel).
  const topIn = (panel, x, gap) => Math.max(0, panel.scrollTop + x.getBoundingClientRect().top - panel.getBoundingClientRect().top - gap);
  function showChapter(i, k) {
    const v = videoOf(i), el = itemEl(i), ch = v._ch, c = ch[k];
    const real = ch.filter(x => x.cat !== "empty");
    const n = real.indexOf(c) + 1;
    el.querySelectorAll(".vbar__seg").forEach((x, j) => x.classList.toggle("is-on", j === k));
    el.querySelector(".vbar__chap").textContent = c?.cat === "seg" ? `${n}/${real.length} · ${c.h}` : n ? `第 ${n}/${real.length} 处` : "";
    const now = el.querySelector("[data-now]");
    if (!c || c.cat === "empty") { now.innerHTML = ""; return; }
    // Where this chapter is among them (owner, 2026-12-05: the card can be swiped left and right to change chapter).
    const where = real.length < 2 ? "" : real.length <= 8
      ? `<span class="vnow__dots" aria-hidden="true">${real.map(x => `<i${x === c ? ' class="is-on"' : ""}></i>`).join("")}</span>`
      : `<span class="vnow__dots vnow__dots--n" aria-hidden="true">${n}/${real.length}</span>`;
    now.innerHTML = (c.cat === "seg"
      ? `<div class="vnow__k">第 ${n} 段 · ${mmss(c.t)}<span>AI 概括</span></div><div class="vnow__h">${esc(c.h)}</div><p class="vnow__p">${esc(c.p)}</p>`
      : `<div class="vnow__k">${mmss(c.t)} · ${CAT[c.cat] || "内容"}</div><p class="vnow__p">${esc(c.p)}</p>`) + where;
    if (now.dataset.dir) {   // a swipe: the new chapter slides in from the side it was swiped towards
      now.classList.remove("is-in-next", "is-in-prev");
      void now.offsetWidth;
      now.classList.add(`is-in-${now.dataset.dir}`);
      delete now.dataset.dir;
    }
    el.querySelectorAll(".vp__segments > li").forEach((li, j) => li.classList.toggle("is-now", j === c.seg));
    // The open evidence card follows too (owner, 2026-12-05): it scrolls to the segment now playing or being read,
    // unless the reader has scrolled it themselves in the last few seconds.
    const li = c.seg != null ? el.querySelectorAll(".vp__segments > li")[c.seg] : null, panel = el.querySelector(".vpanel");
    if (li && panel && (el.querySelector(".vsheet.is-open") || SIDE_BY_SIDE.matches) && Date.now() - (panel._userAt || 0) > 4000)
      panel.scrollTo({ top: topIn(panel, li, 12), behavior: "smooth" });
    if (el.querySelector(".vslides") && hasChapters(v)) showSlide(i, stillAt(v, c.t));   // 图文: the picture follows the chapter
  }

  // ----------------------------------------------------------
  // Which screen is on: settle after scrolling stops, then autoplay it.
  // ----------------------------------------------------------
  let current = -1, settleTimer;
  function settle() {
    if (latestPlayer) return;   // a video opened from 我的 covers the stream: nothing plays or reads under it
    if (LAND.matches || !screen.classList.contains("is-active") || !data?.videos?.length || !feed.clientHeight) return;  // hidden pane: no height yet
    const i = Math.max(0, Math.min(data.videos.length - 1, Math.round(feed.scrollTop / feed.clientHeight)));
    const at = videoOf(i);
    $("#videos-day").innerHTML = at.end ? "" : at._day
      ? `${dayName(at._day) ? `<b>${dayName(at._day)}</b>` : ""}<span>${dayText(at._day)} · ${at._n}/${at._of}</span>` : `<b>往期精选</b><span>${at._n}/${at._of}</span>`;
    if (i === current) return;
    current = i;
    $$(".vitem").forEach((el, k) => { el.classList.toggle("is-current", k === i); if (k !== i) sheet(el, false); });
    $$(".vshield").forEach(s => s.classList.remove("hidden"));
    stopAll(i);
    if (videoOf(i).youtube ? host.i !== i || host.el?.classList.contains("is-away") : !itemEl(i).querySelector("iframe")) playAt(i, videoOf(i).start || 0);
  }
  feed.addEventListener("scroll", () => { clearTimeout(settleTimer); settleTimer = setTimeout(settle, 140); });
  LAND.addEventListener("change", () => {
    if (!LAND.matches && current >= 0) requestAnimationFrame(() => { feed.scrollTop = current * feed.clientHeight; });
  });

  const go = d => {
    const i = Math.max(0, Math.min(data.videos.length - 1, current + d));
    if (itemEl(current)) { sheet(itemEl(current), false); fullscreen(itemEl(current), false); }
    feed.scrollTo({ top: i * feed.clientHeight, behavior: "smooth" });
  };
  // Desktop: one wheel gesture or arrow key = one video (a trackpad flick sends a burst; page once per burst).
  // Over an open evidence card (or the evidence column on a wide screen) the wheel scrolls the card instead.
  let lastWheel = 0;
  feed.addEventListener("wheel", e => {
    if (!data?.videos?.length) return;
    if (e.target.closest?.(SIDE_BY_SIDE.matches ? ".vsheet" : ".vsheet.is-open")) { lastWheel = Date.now(); return; }
    e.preventDefault();
    const t = Date.now(), fresh = t - lastWheel > 250;
    lastWheel = t;
    if (fresh && Math.abs(e.deltaY) >= 4) go(e.deltaY > 0 ? 1 : -1);
  }, { passive: false });
  document.addEventListener("keydown", e => {
    if (!screen.classList.contains("is-active") || !data?.videos?.length) return;
    if (e.key === "ArrowDown") { e.preventDefault(); go(1); }
    if (e.key === "ArrowUp") { e.preventDefault(); go(-1); }
    if (e.key === "Escape") sheet(itemEl(current), false);
  });

  // ----------------------------------------------------------
  // Evidence, shown under the timeline without a tap (PRD §6.3). The guide summary comes first, then the fields
  // that decide whether a video is worth the time. The panel scrolls on its own. iOS does not hand a finished inner
  // scroll on to the snapping feed, so paging from the panel is done here: a swipe that starts with the panel at
  // its end (or start) turns to the next (or previous) video. Native chaining is off (overscroll-behavior) so the
  // two never add up.
  // ----------------------------------------------------------
  // Article cards (articles.js), trimmed for reading: the section guide carries the facts of each section (a fact
  // ends with "（§heading）"), so the two do not repeat each other. Promotion sits behind the "推广 N" tag at the top
  // of the page, and tools only show on hands-on pieces. Order: guide, quotes, audience, provenance, footer.
  function articleEvidence(v, list, months) {
    const SEC = /（§?([^）]+)）\s*$/;  // the daily run sometimes leaves out the §
    const key = h => (h || "").trim().toLowerCase();
    const facts = (v.content || []).filter(e => typeof e === "string");
    let body;
    if (v.sections?.length) {
      const used = new Set();
      const under = h => facts.filter((e, i) => {
        const m = e.match(SEC);
        if (m && key(m[1]) === key(h)) { used.add(i); return true; }
        return false;
      }).map(e => `<li>${rich(e.replace(SEC, ""), v)}</li>`).join("");
      const rows = v.sections.map(sec => {
        const sub = under(sec.h);
        return `<li>${sec.h ? `<b>${esc(sec.h)}</b>` : ""}<p>${rich(sec.text, v)}</p>${sub ? `<ul class="vp__facts">${sub}</ul>` : ""}</li>`;
      }).join("");
      const rest = facts.filter((_, i) => !used.has(i)).map(e => `<li>${rich(e, v)}</li>`).join("");
      body = `<h3>分节导读 <span class="vp__ai">AI 概括</span></h3><ol class="vp__sections">${rows}</ol>
        ${rest ? `<h3>其他具体内容</h3><ul>${rest}</ul>` : ""}`;
    } else {
      body = list("具体内容", v.content, true);
    }
    const handsOn = /^实操/.test(v.type || "");
    const tip = v.format === "podcast" ? "点时间，音频从那里开始播。时间来自这期节目的字幕。"
      : v.format === "post" ? "上方就是原帖本身。"
      : "点「原文↗」会在抽屉里打开原文的那一段。";
    return `<div class="vp__type">${esc(v.type || "")}<span>AI 建议的类型</span></div>
      <div class="vp__summary">${(v.summary || []).map(s => esc(s.text)).join("")}</div>
      ${body}
      ${v.quotes?.length ? list("关键原话", v.quotes, false) : ""}
      ${v.audience?.length ? `<h3>适合谁 <span class="vp__ai">AI 建议</span></h3><p>${v.audience.map(a => rich(a, v)).join("")}</p>` : ""}
      <p class="vp__prov"><span>出处 <span class="vp__ai">AI 判断</span></span><b>${esc(v.provenance?.value || "")}</b>${(v.provenance?.detail || []).map(d => `。${rich(d, v)}`).join("")}</p>
      ${handsOn && v.tools?.length ? list("提到的工具", v.tools, false) : ""}
      <div class="vp__foot">
        ${(v.notes || []).map(n => `<p>${rich(n, v)}</p>`).join("")}
        <p>${esc(v.publisher)} · ${esc(v.platform || "")} · ${esc(v.published)}${v.published ? `（${ago(v.published)}）` : ""}</p>
        <p>${tip}</p>
      </div>`;
  }

  // Video segment guide: each chapter's start time, title and a short guide, with the facts that start inside it
  // (5 s of slack, as chapter marks and captions rarely line up exactly). Facts without a time come last.
  function segmentsHtml(v) {
    const segs = v.segments;
    const facts = (v.content || []).filter(e => typeof e === "string");
    const first = e => { const m = e.match(/\{t:(\d+)\}/); return m ? Number(m[1]) : null; };
    const at = t => { let k = -1; segs.forEach((s, i) => { if (s.t != null && s.t <= t + 5) k = i; }); return k; };
    const groups = segs.map(() => []), rest = [];
    facts.forEach(e => { const t = first(e); const k = t == null ? -1 : at(t); (k < 0 ? rest : groups[k]).push(e); });
    const rows = segs.map((s, i) => `<li>${s.t != null ? rich(`{t:${s.t}}`, v) : ""}<b>${esc(s.h)}</b><p>${rich(s.text, v)}</p>${groups[i].length ? `<ul class="vp__facts">${groups[i].map(e => `<li>${rich(e, v)}</li>`).join("")}</ul>` : ""}</li>`).join("");
    return `${v.ai ? "" : `<h3>分段导读 <span class="vp__ai">AI 概括</span></h3>`}<ol class="vp__segments">${rows}</ol>
      ${rest.length ? `<h3>其他具体内容</h3><ul>${rest.map(e => `<li>${rich(e, v)}</li>`).join("")}</ul>` : ""}`;
  }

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
    if (v.ai) return `${segmentsHtml(v)}
      <div class="vp__foot">
        <p>由 AI（Gemini）看完视频后概括，没有人工核对，时间点也没有逐字核对。</p>
        <p>原标题：${esc(v.original)}</p>
        <p>${esc(v.publisher)} · ${esc(v.published)} · <a href="https://www.youtube.com/watch?v=${encodeURIComponent(v.youtube)}" target="_blank" rel="noopener">YouTube 原视频 ↗</a></p>
      </div>
      ${last ? "" : `<button class="vp__end" data-next>下一条 ↓</button>`}`;
    if (art) return articleEvidence(v, list, months);
    return `<div class="vp__type">${esc(v.type || "")}<span>AI 建议的类型</span></div>
      <div class="vp__summary">${(v.summary || []).map(s => esc(s.text)).join("")}</div>
      <h3 data-anchor="promo">推广信息</h3>${promos.length ? `<ul>${promos.map(p => `<li>${rich(p.text, v)}</li>`).join("")}</ul>` : `<p class="vp__none">${art ? "原文里没有推广信息。" : "文字稿和简介里没有推广信息。"}</p>`}
      ${v.segments?.length ? segmentsHtml(v) : list("具体内容", v.content, true)}
      ${list("关键原话", v.quotes, false)}
      <h3>出处 <span class="vp__ai">AI 判断</span></h3><p><b>${esc(v.provenance?.value || "")}</b>${(v.provenance?.detail || []).map(d => `。${rich(d, v)}`).join("")}</p>
      <h3>适合谁 <span class="vp__ai">AI 建议</span></h3><p>${(v.audience || []).map(a => rich(a, v)).join("")}</p>
      ${list("提到的工具", v.tools, false)}
      <div class="vp__foot">
        ${(v.notes || []).map(n => `<p>${rich(n, v)}</p>`).join("")}
        <p>${esc(v.publisher)}${art ? ` · ${esc(v.platform || "")}` : ""} · ${esc(v.published)}${v.published ? `（${ago(v.published)}）` : ""}${v.bvid ? ` · <a href="https://www.bilibili.com/video/${encodeURIComponent(v.bvid)}" target="_blank" rel="noopener">原视频 ↗</a>` : ""}${v.youtube ? ` · <a href="https://www.youtube.com/watch?v=${encodeURIComponent(v.youtube)}" target="_blank" rel="noopener">YouTube 原视频 ↗</a>` : ""}${art && v.url ? ` · <a href="${esc(v.url)}" target="_blank" rel="noopener">原文 ↗</a>` : ""}</p>
        <p>${art && v.format === "podcast"
          ? "点时间，音频从那里开始播。时间来自这期节目的字幕。"
          : art && v.format === "post"
          ? "上方就是原帖本身。"
          : art
          ? "点「原文↗」会打开原文，并尽量停在那一句。有的网站做不到，在微信里打开公众号文章时也会停在开头，这时按 § 后面的小节名找。"
          : "方括号 [ ] 里的词是按读音校对过的转写。时间轴上每一段从这里的一条内容开始，橙色是推广。"}</p>
      </div>
      ${noEnd ? "" : last ? `<div class="vp__end">已经是最后一条</div>` : `<button class="vp__end" data-next>下一条 ↓</button>`}`;
  }

  // ----------------------------------------------------------
  // Per-screen interactions (design preview, 2026-12-03)
  // Watching: a vertical swipe anywhere (the video included) follows the finger and changes video; a short, quick
  // flick is enough. Reading: pull the evidence card up by its handle (or tap it); it then scrolls on its own and is
  // pulled down from its handle, or from its top when scrolled back up. On a wide landscape screen the card sits
  // beside the video and always shows; there the video side changes videos (videos.css).
  // ----------------------------------------------------------
  // The evidence card has two heights (owner's call, 2026-12-03): the peek, or open right under the chapter bar so
  // the video stays in view. Unlike the article drawer there is nothing to read side by side, so it does not stop
  // halfway: a drag settles on whichever height is nearer (or the way it was flicked); a tap on its bar switches.
  function sheet(el, open) {
    const sh = el?.querySelector(".vsheet");
    if (!sh) return;
    if (open) placeSheet(el);   // measured now: a height taken while the page was hidden or still loading is wrong
    sh.style.transform = "";
    sh.classList.toggle("is-open", open);
    el.classList.toggle("is-reading", open);
    sh.querySelector("[data-grip]").setAttribute("aria-expanded", String(open));
    if (!open) sh.querySelector(".vpanel").scrollTop = 0;
  }
  function placeSheet(el) {  // the open card starts right under the chapter bar, so the video stays in view
    const info = el.querySelector(".vbar__info");
    // Not while hidden (owner, 2026-12-05: on iPhone the card opened over the video): nothing has a size then, and
    // the card would start at the top.
    if (info && info.offsetHeight) el.style.setProperty("--sheet-top", `${info.offsetTop + info.offsetHeight + 6}px`);
  }
  addEventListener("resize", () => $$(".vitem").forEach(placeSheet));

  function flash(el, playing) {
    const f = el.querySelector(".vflash");
    if (!f) return;
    f.innerHTML = playing ? "❚❚" : "▶";
    f.classList.remove("hidden");
    clearTimeout(f._t);
    f._t = setTimeout(() => f.classList.add("hidden"), 600);
  }

  // Fullscreen: the video box itself where the browser allows it (computers, iPad, Android); on iPhone, which does
  // not, the box turns sideways to fill the screen (videos.css .is-full). Turning the phone works too (LAND).
  const fsEl = () => document.fullscreenElement || document.webkitFullscreenElement;
  function fullscreen(el, on) {
    if (!el) return;
    const w = el.classList.contains("uses-host") && host.el ? host.el : el.querySelector(".vwrap");
    if (!w) return;   // the end page
    if (!IPHONE && (w.requestFullscreen || w.webkitRequestFullscreen)) {
      if (on) (w.requestFullscreen || w.webkitRequestFullscreen).call(w)?.then?.(() => screen.orientation?.lock?.("landscape").catch(() => {}), () => {});
      else if (fsEl()) (document.exitFullscreen || document.webkitExitFullscreen)?.call(document);
      return;
    }
    el.classList.toggle("is-full", on);
    if (el.classList.contains("uses-host")) host.el?.classList.toggle("is-full", on);
  }
  const fsSync = () => $$(".vitem").forEach(el => el.classList.toggle("is-fs", !!fsEl() && (fsEl() === el.querySelector(".vwrap") || (fsEl() === host.el && el.classList.contains("uses-host")))));
  document.addEventListener("fullscreenchange", fsSync);
  document.addEventListener("webkitfullscreenchange", fsSync);
  LAND.addEventListener("change", () => $$(".vitem.is-full").forEach(el => fullscreen(el, false)));

  function gestures(el, sh, panel) {
    // ---------- Touch: one gesture, one job ----------
    let g = null;
    el.addEventListener("touchstart", e => {
      const t = e.touches[0], tg = e.target;
      if (tg.closest(".vbar") || e.touches.length > 1 || el.classList.contains("is-full")) { g = null; return; }
      const open = !!sh?.classList.contains("is-open");
      let kind;
      if (SIDE_BY_SIDE.matches) kind = tg.closest(".vsheet") ? null : "feed";
      else if (tg.closest("[data-grip]")) kind = "sheet";
      else if (open && tg.closest(".vpanel")) kind = panel.scrollTop <= 0 ? "maybe-sheet" : null;
      else if (open) kind = "close";
      else kind = "feed";
      g = kind && { kind, x: t.clientX, y: t.clientY, dy: 0, at: Date.now(), last: [t.clientY, Date.now()], prev: [t.clientY, Date.now()], on: false };
    }, { passive: true });
    el.addEventListener("touchmove", e => {
      if (!g) return;
      if (el.classList.contains("is-fast")) { e.preventDefault(); return; }   // holding for 2×: no paging
      const t = e.touches[0], dx = t.clientX - g.x, dy = t.clientY - g.y;
      if (!g.on) {
        if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
        if (Math.abs(dx) > Math.abs(dy) || (g.kind === "maybe-sheet" && dy < 0)) { g = null; return; }  // sideways, or reading on
        g.on = true;
        if (g.kind === "maybe-sheet") g.kind = "sheet";
        if (g.kind === "sheet") { placeSheet(el); g.base = sh.classList.contains("is-open") ? 0 : sh.offsetHeight - sh.querySelector("[data-grip]").offsetHeight; sh.style.transition = "none"; }
        if (g.kind === "feed") g.base = current * feed.clientHeight;
      }
      e.preventDefault();
      g.dy = dy;
      g.prev = g.last; g.last = [t.clientY, Date.now()];
      if (g.kind === "sheet") {
        const max = sh.offsetHeight - sh.querySelector("[data-grip]").offsetHeight;
        sh.style.transform = `translateY(${Math.max(0, Math.min(max, g.base + dy))}px)`;
      } else if (g.kind === "feed") {
        const n = data.videos.length, h = feed.clientHeight;
        let y = g.base - dy;
        if (y < 0) y /= 3;
        if (y > (n - 1) * h) y = (n - 1) * h + (y - (n - 1) * h) / 3;   // resist past either end
        feed.scrollTop = y;
      }
    }, { passive: false });
    el.addEventListener("touchend", () => {
      if (!g) return;
      const { kind, dy, on } = g, g0base = g.base || 0;
      const v1 = (g.last[0] - g.prev[0]) / Math.max(1, g.last[1] - g.prev[1]);   // px per ms at release
      g = null;
      if (kind === "close" && on && dy > 30) { sheet(el, false); return; }
      if (!on) return;
      if (kind === "sheet") {
        sh.style.transition = "";
        const max = sh.offsetHeight - sh.querySelector("[data-grip]").offsetHeight;
        const y = Math.max(0, Math.min(max, g0base + dy));
        sheet(el, v1 > 0.5 ? false : v1 < -0.5 ? true : y < max / 2);   // the flick's way, else the nearer height
        return;
      }
      if (kind === "feed") {
        const h = feed.clientHeight;
        if (dy < -h * 0.18 || v1 < -0.45) go(1);
        else if (dy > h * 0.18 || v1 > 0.45) go(-1);
        else feed.scrollTo({ top: current * h, behavior: "smooth" });
      }
    }, { passive: true });
  }

  function bind() {
    $$(".vitem").forEach((el, i) => {
      const v = videoOf(i);
      if (v.end) {
        el.querySelector("[data-again]").addEventListener("click", () => feed.scrollTo({ top: 0, behavior: "smooth" }));
        gestures(el);
        return;
      }
      placeSheet(el);
      el.querySelector("[data-head]")?.addEventListener("click", () => playAt(i, 0));
      el.querySelector("[data-play]")?.addEventListener("click", e => {
        if (v.youtube ? host.i !== i : !e.currentTarget.querySelector("iframe")) playAt(i, v.start || 0);
      });
      // Over the video: on YouTube a tap pauses or plays (our own controls); on Bilibili it hands over to its player.
      el.querySelector(".vshield")?.addEventListener("click", e => {
        if (el._held) return;   // the end of a long press, not a tap
        const f = ytFrame(i);
        if (v.youtube && f) {
          const playing = st[i]?.state === 1;
          ytCommand(f, playing ? "pauseVideo" : "playVideo");
          flash(el, playing);
          return;
        }
        if (v.youtube && host.i !== i) { playAt(i, v.start || 0); return; }
        e.currentTarget.classList.add("hidden");
      });
      el.querySelector("[data-full]")?.addEventListener("click", e => {
        e.stopPropagation();
        fullscreen(el, !(el.classList.contains("is-full") || el.classList.contains("is-fs")));
      });
      el.querySelector("[data-sound]")?.addEventListener("click", e => {
        const f = ytFrame(i);
        ytCommand(f, "unMute");
        ytCommand(f, "setVolume", [100]);
        ytCommand(f, "playVideo");
        e.currentTarget.classList.add("hidden");
        // iOS may refuse sound asked for from outside the player. Then the shared player reloads at the same spot
        // with YouTube's own controls: one tap on its play button starts it with sound, and every later video in
        // the same player keeps that sound.
        setTimeout(() => {
          if (host.i !== i || (!host.muted && host.state === 1)) return;
          mustMute = false;
          el.querySelector(".vshield")?.classList.add("hidden");
          createPlayer(v, st[i]?.t || 0, { muted: false, controls: true, autoplay: false });
          note("点一下视频中间的播放键，之后的视频都会带声音", 3200);
        }, 1500);
      });
      el.querySelector(".vtitle").addEventListener("click", e => { e.currentTarget.classList.toggle("is-open"); placeSheet(el); });
      const sh = el.querySelector(".vsheet"), panel = el.querySelector(".vpanel");
      ["touchstart", "wheel"].forEach(t => panel.addEventListener(t, () => { panel._userAt = Date.now(); }, { passive: true }));   // the reader's own scrolling
      el.querySelector("[data-to-promo]")?.addEventListener("click", () => {
        sheet(el, true);
        const h = panel.querySelector('[data-anchor="promo"]');
        if (h) setTimeout(() => panel.scrollTo({ top: topIn(panel, h, 8), behavior: "smooth" }), 320);
      });
      panel.querySelector("[data-next]")?.addEventListener("click", () => go(1));
      panel.querySelectorAll(".vts").forEach(b => b.addEventListener("click", () => {
        panel.querySelectorAll(".vts.is-on").forEach(x => x.classList.remove("is-on"));
        b.classList.add("is-on");
        playAt(i, b.dataset.t);
      }));
      {
        const now = el.querySelector("[data-now]");
        let cs = null;
        now.addEventListener("pointerdown", e => { cs = e.clientX < 24 ? null : { x: e.clientX, y: e.clientY }; });   // the left edge is the phone's back gesture
        now.addEventListener("pointerup", e => {
          if (!cs) return;
          const dx = e.clientX - cs.x, dy = e.clientY - cs.y;
          cs = null;
          if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.4) { now._swiped = Date.now(); stepChapter(i, dx < 0 ? 1 : -1); }
        });
        now.addEventListener("pointercancel", () => { cs = null; });
      }
      // Hold for 2× (owner, 2026-12-05), like the short-video apps: on the video (YouTube; Bilibili's player does not
      // take a speed from the page), or on the pictures in 图文, where the reading speeds up. Letting go goes back.
      {
        let hold = null;
        const fastOn = () => {
          const f = ytFrame(i);
          if (el.querySelector(".vslides")) {
            if (!(narr.on && narr.i === i) || narr.device || !narr.audio) return false;
            narr.fast = true; narr.audio.playbackRate = 2;
          } else if (v.youtube && f && host.i === i) {
            ytCommand(f, "setPlaybackRate", [2]);
            if (st[i]?.state !== 1) ytCommand(f, "playVideo");
          } else return false;
          el.classList.add("is-fast");
          return true;
        };
        const fastOff = () => {
          if (narr.fast) { narr.fast = false; if (narr.audio) narr.audio.playbackRate = RATE; }
          else { const f = ytFrame(i); if (f) ytCommand(f, "setPlaybackRate", [1]); }
          el.classList.remove("is-fast");
          el._held = true;   // swallow the click that may follow
          setTimeout(() => { el._held = false; }, 400);
        };
        el.addEventListener("pointerdown", e => {
          if (!e.target.closest(".vshield, .vslides") || e.target.closest("button, a")) return;
          hold = { x: e.clientX, y: e.clientY, on: false };
          hold.t = setTimeout(() => { if (hold) hold.on = fastOn(); }, 420);
        });
        el.addEventListener("pointermove", e => {
          if (hold && !hold.on && Math.hypot(e.clientX - hold.x, e.clientY - hold.y) > 10) { clearTimeout(hold.t); hold = null; }   // a swipe
        });
        const release = () => { if (!hold) return; clearTimeout(hold.t); if (hold.on) fastOff(); hold = null; };
        ["pointerup", "pointercancel", "pointerleave"].forEach(t => el.addEventListener(t, release));
        el.querySelectorAll(".vshield").forEach(x => x.addEventListener("contextmenu", e => e.preventDefault()));
      }
      el.querySelector("[data-now]").addEventListener("click", e => {  // the chapter card opens the card at that chapter
        if (Date.now() - (e.currentTarget._swiped || 0) < 500) return;   // that was a swipe
        const c = v._ch[st[i]?.k];
        sheet(el, true);
        const li = c?.seg != null ? panel.querySelectorAll(".vp__segments > li")[c.seg] : null;
        if (li) setTimeout(() => panel.scrollTo({ top: topIn(panel, li, 8), behavior: "smooth" }), 320);
      });

      // ---------- Progress bar: tap a chapter to jump to its start; drag to scrub (YouTube) ----------
      const bar = el.querySelector(".vbar");
      const tAt = x => {
        const r = bar.querySelector(".vbar__track").getBoundingClientRect();
        return Math.max(0, Math.min(1, (x - r.left) / r.width)) * v.duration_s;
      };
      const chapterAt = t => { let k = 0; v._ch.forEach((c, j) => { if (c.t <= t) k = j; }); return k; };
      let scrub = null;
      bar.addEventListener("pointerdown", e => {
        if (!v.duration_s) return;
        scrub = { x: e.clientX, moved: false };
        bar.setPointerCapture(e.pointerId);
        bar.classList.add("is-scrub");
        showTime(i, tAt(e.clientX));
      });
      bar.addEventListener("pointermove", e => {
        if (!scrub) return;
        if (Math.abs(e.clientX - scrub.x) > 6) scrub.moved = true;
        showTime(i, tAt(e.clientX));
      });
      const endScrub = e => {
        if (!scrub) return;
        const t = tAt(e.clientX), moved = scrub.moved;
        scrub = null;
        bar.classList.remove("is-scrub");
        const k = chapterAt(t);
        playAt(i, moved && v.youtube ? t : v._ch[k].t);
      };
      bar.addEventListener("pointerup", endScrub);
      bar.addEventListener("pointercancel", () => { scrub = null; bar.classList.remove("is-scrub"); });

      gestures(el, sh, panel);
      el.querySelector("[data-grip]").addEventListener("click", () => sheet(el, !sh.classList.contains("is-open")));

      const from = v.start || 0;
      st[i] = { t: from, state: -1, muted: true };
      if (from) showTime(i, from);
      else showChapter(i, (st[i].k = v._ch[0]?.cat === "empty" && v._ch[1] ? 1 : 0));
      panel.querySelector(".vp__summary")?.remove();   // the guide already shows above the card
    });
  }
  function note(text, ms = 2200) {
    const t = $("#videos-toast");
    t.textContent = text;
    t.classList.remove("hidden");
    clearTimeout(t._t);
    t._t = setTimeout(() => t.classList.add("hidden"), ms);
  }

  // The article screens use the same evidence layout (light-themed there).
  window.SignalEvidence = { evidenceHtml: v => evidenceHtml(v, false, true), rich };

  // ----------------------------------------------------------
  // Header
  // ----------------------------------------------------------
  let returnTo = null, pendingId = null;  // set when the Saved page opens a video
  // ---------- Back: the button, the browser's back, and a right swipe from the left edge (like 视频号) ----------
  // Back returns to the tab the reader came from. Entering Videos adds a history entry, so Safari's own edge swipe
  // (and Android's back) lands here; a home-screen app has no system back swipe, so it gets a drawn one.
  document.addEventListener("click", e => {  // remember where Videos was opened from
    const nav = e.target.closest('.nav-btn[data-nav="videos"]');
    if (!nav || returnTo) return;
    const from = document.querySelector(".screen.is-active")?.dataset.screen;
    if (from && from !== "videos") returnTo = ["feed", "articles", "saved"].includes(from) ? from : "articles";
  }, true);
  function leave() {
    const to = returnTo || "articles";
    returnTo = null;
    document.querySelector(`.nav-btn[data-nav="${to}"]`)?.click();  // script.js handles the switch
  }
  const goBack = () => (history.state?.signal === "videos" ? history.back() : leave());
  // The 图文 / 视频 switch (top right): two labelled choices.
  const modeOpts = $$("[data-vmode]");
  function showMode() {
    modeOpts.forEach(b => {
      const on = b.dataset.vmode === vmode;
      b.classList.toggle("is-on", on);
      b.setAttribute("aria-checked", String(on));
    });
  }
  showMode();
  // One less choice at the top (owner, 2026-12-31): the switch only shows where YouTube may be out of reach (mainland
  // China's time zones), or where 图文 was already chosen. A blocked network still falls back to 图文 by itself.
  $(".vmode").hidden = !(vmode === "slides" || (() => { try { return CN_TZ.test(Intl.DateTimeFormat().resolvedOptions().timeZone); } catch { return true; } })());
  modeOpts.forEach(b => b.addEventListener("click", () => {
    if (b.dataset.vmode === vmode) return;
    vmode = b.dataset.vmode;
    try { localStorage.setItem("signal.vmode.v1", vmode); } catch {}
    showMode();
    note(vmode === "video" ? "视频：YouTube 视频直接播放" : "图文：看图片，自动听导读");
    if (current < 0 || !data) return;
    $$(".vitem").forEach((el, k) => blocked(k, false));
    stopAll();
    playAt(current, st[current]?.t || 0);
  }));
  addEventListener("popstate", () => { if (screen.classList.contains("is-active")) leave(); });
  $("[data-videos-back]").addEventListener("click", goBack);

  const STANDALONE = navigator.standalone === true || matchMedia("(display-mode: standalone)").matches;
  if (STANDALONE) {
    const EDGE_X = 24;
    let sx = null, sy = null, dx = 0, dragging = false;
    screen.addEventListener("touchstart", e => {
      const t = e.touches[0];
      sx = t.clientX <= EDGE_X ? t.clientX : null; sy = t.clientY; dx = 0; dragging = false;
    }, { passive: true });
    screen.addEventListener("touchmove", e => {
      if (sx == null) return;
      const t = e.touches[0];
      dx = t.clientX - sx;
      if (!dragging) {
        if (Math.abs(t.clientY - sy) > Math.abs(dx)) { sx = null; return; }  // vertical: leave it to the feed
        if (dx < 8) return;
        dragging = true;
      }
      e.preventDefault();
      screen.style.transition = "none";
      screen.style.transform = `translateX(${Math.max(0, dx)}px)`;
    }, { passive: false });
    screen.addEventListener("touchend", () => {
      if (sx == null) return;
      sx = null;
      if (!dragging) return;
      screen.style.transition = "transform 0.2s ease";
      if (dx > Math.min(110, innerWidth * 0.3)) {
        screen.style.transform = "translateX(100%)";
        setTimeout(() => { screen.style.transition = ""; screen.style.transform = ""; goBack(); }, 200);
      } else {
        screen.style.transform = "";
        setTimeout(() => { screen.style.transition = ""; }, 200);
      }
    }, { passive: true });
  }
  const indexOf = id => (data?.videos || []).findIndex(v => !v.end && vid(v) === id);
  // For the Saved page (saved.js): the list, and opening one video in the feed. Back returns to Saved.
  window.SignalVideos = {
    async all() {
      await ensure();
      return data.videos.filter(v => !v.end);
    },
    async open(id) {
      // A 最新 video in 收藏: its own player, from what the bookmark kept (back returns to 我的).
      const meta = window.SignalStore?.get("videos", id)?.meta;
      if (meta && indexOf(id) < 0 && (await this.all(), indexOf(id) < 0)) return openSaved({ id: id.replace(/^yt:/, ""), ...meta });
      pendingId = id;
      returnTo = "saved";
      document.querySelector('.nav-btn[data-nav="videos"]')?.click();
    },
  };
  // ----------------------------------------------------------
  // One video opened from 我的 (收藏, 稍后看) that is not in the stream: its own player over the stream, with the guide
  // made by api/videoguide.js, or the write-up it had in the stream. (Until 2026-12-31 this was also the 最新 list.)
  // ----------------------------------------------------------
  let latestPlayer = null;
  const sinceText = iso => {
    if (!iso) return "";
    const h = (Date.now() - Date.parse(iso)) / 36e5;
    if (h < 1) return "刚刚";
    if (h < 24) return `${Math.floor(h)} 小时前`;
    return ago(new Date(Date.parse(iso) + 8 * 36e5).toISOString().slice(0, 10));
  };
  // Which videos have a guide, or one being made (owner, 2026-12-07: leaving the player should not lose track of it).
  const GDONE = "signal.vguides.v1";
  const doneIds = () => { try { return new Set(JSON.parse(localStorage.getItem(GDONE) || "[]")); } catch { return new Set(); } };
  const saveDone = d => { try { localStorage.setItem(GDONE, JSON.stringify([...d].slice(-300))); } catch {} };
  const markDone = id => { const d = doneIds(); d.add(id); saveDone(d); };
  const unmarkDone = id => { const d = doneIds(); if (d.delete(id)) saveDone(d); };
  const busy = new Set();
  const refreshRows = () => dispatchEvent(new Event("signal:adhoc"));   // 我的 shows which guides are being made
  const BOOK = on => `<svg viewBox="0 0 24 24" width="22" height="22" fill="${on ? "currentColor" : "none"}" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M6.5 4h11v16l-5.5-4-5.5 4z"/></svg>`;
  // The bookmark on a 最新 video is 收藏, like on every other card (owner, 2026-12-07: one icon, one place); 稍后看 is
  // for what a reader brings in from elsewhere. The entry keeps the title, channel and date, as 最新 changes daily.
  const favId = id => `yt:${id}`;
  const laterBtn = id => { const on = !!window.SignalStore?.has("videos", favId(id)); return `<button class="vl-save${on ? " is-on" : ""}" data-vl-save aria-pressed="${on}" aria-label="${on ? "取消收藏" : "收藏"}">${BOOK(on)}</button>`; };
  function openVideo(v, fromSaved = false) {
    closeLatest();
    latestPlayer = document.createElement("div");
    latestPlayer.className = "vl-player";
    latestPlayer.dataset.id = v.id;
    latestPlayer.dataset.from = fromSaved ? "saved" : "";
    latestPlayer._v = v;
    latestPlayer.innerHTML = `<div class="vl-player__bar"><button class="vtop__ic" data-vl-close aria-label="返回"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg></button></div>
      <div class="vl-frame"><iframe src="https://www.youtube-nocookie.com/embed/${esc(v.id)}?autoplay=1&playsinline=1&rel=0&enablejsapi=1&origin=${encodeURIComponent(location.origin)}" title="${esc(v.title)}" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe></div>
      <div class="vl-info"><h2>${esc(v.title)}</h2>
        <p class="vl-meta">${esc([v.channel, sinceText(v.published)].filter(Boolean).join(" · "))} · <a href="https://www.youtube.com/watch?v=${esc(v.id)}" target="_blank" rel="noopener">YouTube ↗</a></p>
        <div class="vl-acts">${laterBtn(v.id)}${guideCache.has(v.id) || busy.has(v.id) || doneIds().has(v.id) ? "" : `<button class="vl-guide__go" data-vl-guide>生成中文导读</button>`}</div></div>
      <section class="vl-guide" data-vl-id="${esc(v.id)}">${guideCache.has(v.id) ? guideHtml(guideCache.get(v.id)) : busy.has(v.id) ? `<p class="vl-guide__note">导读正在生成，做好了会提示你。</p>` : ""}</section>`;
    screen.appendChild(latestPlayer);
    // The player answers commands (seek from a guide's time) only after this handshake, as in 精选.
    const f = latestPlayer.querySelector("iframe");
    f.onload = () => f.contentWindow?.postMessage(JSON.stringify({ event: "listening", id: 1, channel: "widget" }), YT);
    if (!guideCache.has(v.id) && !busy.has(v.id)) peekGuide(latestPlayer, v.id);
  }
  function closeLatest() {
    if (!latestPlayer) return;
    latestPlayer.remove(); latestPlayer = null;
    if (data && screen.classList.contains("is-active")) { current = -1; requestAnimationFrame(settle); }
  }
  // Opened from 我的 · 稍后看: the video's player, and back returns to 我的.
  function openSaved({ id, title, channel, published }) {
    if (!screen.classList.contains("is-active")) document.querySelector('.nav-btn[data-nav="videos"]')?.click();
    if (data) stopAll();
    openVideo({ id, title, channel: channel || "YouTube", published: published || "" }, true);
  }
  // The guide for a 最新 video (owner, 2026-12-07), made when asked by api/videoguide.js: Gemini watches the video,
  // so there is no transcript to check against; it says so, and it is kept apart from evidence cards.
  const guideCache = new Map();   // id -> guide, for this visit (the server and CDN keep it longer)
  const clock = s => { const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = String(s % 60).padStart(2, "0"); return h ? `${h}:${String(m).padStart(2, "0")}:${x}` : `${m}:${x}`; };
  const guideHtml = g => `<h3>导读 <span>AI 概括</span></h3>${g.summary.map(t => `<p>${esc(t)}</p>`).join("")}
    ${g.points.length ? `<h3>要点</h3><ol class="vl-points">${g.points.map(p => pointLi(p)).join("")}</ol>` : ""}
    <p class="vl-guide__note">由 Gemini 看完视频后概括，时间点没有逐字核对；不是证据卡。</p>`;
  // Made in stages, read as they arrive (owner, 2026-12-07; the same steps as an article's guide): Gemini watches,
  // the guide's sentences appear, then each timed point. The server streams JSON lines (api/videoguide.js).
  const GSTEPS = ["Gemini 看视频", "写导读", "整理带时间的要点"];
  const pointLi = p => `<li><button class="vl-t" data-vl-seek="${p.t}">${clock(p.t)}</button><span>${esc(p.text)}</span></li>`;
  const MAX_GUIDE_SEC = 90 * 60;
  const durLabel = s => { const h = Math.floor(s / 3600), m = Math.round((s % 3600) / 60); return h ? (m ? `${h} 小时 ${m} 分钟` : `${h} 小时`) : `${m} 分钟`; };
  const ytLinkHtml = id => `<a href="https://www.youtube.com/watch?v=${esc(id)}" target="_blank" rel="noopener">前往 YouTube 观看 ↗</a>`;
  async function peekGuide(player, id) {
    const showBtn = () => {
      const acts = player.querySelector(".vl-acts");
      if (acts && !acts.querySelector("[data-vl-guide]") && !(player._dur > MAX_GUIDE_SEC)) acts.insertAdjacentHTML("beforeend", `<button class="vl-guide__go" data-vl-guide>生成中文导读</button>`);
    };
    try {
      const r = await fetch(`/api/videoguide?id=${encodeURIComponent(id)}&cached=1`);
      if (!r.ok) return showBtn();
      const j = await r.json();
      if (!player.isConnected || latestPlayer !== player || guideCache.has(id) || busy.has(id)) return;
      const box = player.querySelector(".vl-guide");
      if (!box) return;
      if (j.done) {
        guideCache.set(id, j); markDone(id); refreshRows();
        player.querySelector("[data-vl-guide]")?.remove();
        box.innerHTML = guideHtml(j);
      } else if (j.error) {
        unmarkDone(id); refreshRows();
        player.querySelector("[data-vl-guide]")?.remove();
        box.innerHTML = `<p class="vl-guide__err">${esc(j.error)}，请${ytLinkHtml(id)}。</p>`;
      } else {
        unmarkDone(id); refreshRows();
        showBtn();
      }
    } catch { if (player.isConnected && latestPlayer === player && !guideCache.has(id) && !busy.has(id)) showBtn(); }
  }
  const guideCtl = new Map();   // id -> AbortController for an in-flight guide request
  function markTooLong(player, dur) {
    const id = player?.dataset.id;
    if (!id || guideCache.has(id)) return;
    guideCtl.get(id)?.abort();
    guideCtl.delete(id);
    busy.delete(id);
    refreshRows();
    player.querySelector("[data-vl-guide]")?.remove();
    const box = player.querySelector(".vl-guide");
    if (box) box.innerHTML = `<p class="vl-guide__err">这条视频较长（${esc(durLabel(dur))}，超过 90 分钟），暂不支持生成导读，请${ytLinkHtml(id)}。</p>`;
  }
  async function makeGuide(btn) {
    const box = latestPlayer?.querySelector(".vl-guide");
    if (!box) return;
    const id = box.dataset.vlId, t0 = Date.now(), v = latestPlayer._v;
    if (latestPlayer._dur > MAX_GUIDE_SEC && !guideCache.has(id)) return markTooLong(latestPlayer, latestPlayer._dur);
    btn?.remove();
    busy.add(id);
    refreshRows();
    box.innerHTML = `<div class="gp"><ol class="gp__steps">${GSTEPS.map(t => `<li><i></i><span class="gp__t">${t}</span><small></small></li>`).join("")}
      <li class="gp__leave"><span></span><span>通常一到几分钟；先去看别的也行，回来时做好的会直接显示</span></li></ol></div>
      <div class="vl-live"><div class="vl-live__sum"></div><ol class="vl-points"></ol></div>`;
    const li = [...box.querySelectorAll(".gp__steps li:not(.gp__leave)")];
    let on = -1;
    const step = k => { for (let n = 0; n < li.length; n++) li[n].className = n < k ? "is-done" : n === k ? "is-on" : ""; if (on >= 0 && on < k) li[on].querySelector("small").textContent = ""; on = k; };
    step(0);
    const tick = setInterval(() => { if (!box.isConnected) return clearInterval(tick); if (on >= 0) li[on].querySelector("small").textContent = `${Math.round((Date.now() - t0) / 1000)} 秒`; }, 1000);
    const fail = (msg, retry = true) => {
      busy.delete(id); refreshRows();
      if (!box.isConnected) return;
      box.innerHTML = retry
        ? `<p class="vl-guide__err">${esc(msg || "没能生成导读")}</p><button class="vl-guide__go" data-vl-guide>重试</button>`
        : `<p class="vl-guide__err">${esc(msg || "暂不支持生成导读")}，请${ytLinkHtml(id)}。</p>`;
    };
    const ctl = new AbortController();
    guideCtl.set(id, ctl);
    try {
      const r = await fetch(`/api/videoguide?id=${encodeURIComponent(id)}`, { signal: ctl.signal });
      if (!r.body || !/ndjson/.test(r.headers.get("content-type") || "")) { const j = await r.json().catch(() => ({})); return fail(j.error || `出错了（${r.status}）`); }
      const reader = r.body.getReader(), dec = new TextDecoder();
      let buf = "", finished = false;
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        let k;
        while ((k = buf.indexOf("\n")) >= 0) {
          const line = buf.slice(0, k); buf = buf.slice(k + 1);
          let ev; try { ev = JSON.parse(line); } catch { continue; }
          if (ev.error) return fail(ev.error, !ev.kept && !/过长或受限/.test(ev.error));
          if (ev.done) {
            finished = true; guideCache.set(id, ev); busy.delete(id); markDone(id); refreshRows();
            if (box.isConnected) box.innerHTML = guideHtml(ev);
            // Done while the reader is elsewhere: a notice with 去阅读 and ✕, never a jump (as for article guides).
            else if (latestPlayer?.dataset.id !== id) window.SignalNotice?.(`视频导读已生成：${(v?.title || "").length > 16 ? v.title.slice(0, 15) + "…" : v?.title || ""}`, "去阅读", () => openSaved({ id, title: v?.title, channel: v?.channel }), 20000, true);
            continue;
          }
          if (!box.isConnected) continue;
          if (ev.stage === "write") step(1);
          if (ev.summary) box.querySelector(".vl-live__sum").innerHTML = `<h3>导读 <span>AI 概括</span></h3>${ev.summary.map(t => `<p>${esc(t)}</p>`).join("")}`;
          if (ev.point) { if (on < 2) step(2); const ol = box.querySelector(".vl-live .vl-points"); if (!ol.children.length) ol.insertAdjacentHTML("beforebegin", "<h3>要点</h3>"); ol.insertAdjacentHTML("beforeend", pointLi(ev.point)); }
        }
      }
      if (!finished) fail("连接中断了，再试一次");
    } catch (e) { if (e?.name !== "AbortError") fail("网络出错，再试一次"); }
    finally { guideCtl.delete(id); clearInterval(tick); }
  }
  screen.addEventListener("click", e => {
    const go = e.target.closest("[data-vl-guide]");
    if (go) return makeGuide(go);
    const seek = e.target.closest("[data-vl-seek]");
    if (seek) { const f = latestPlayer?.querySelector("iframe"); ytCommand(f, "seekTo", [+seek.dataset.vlSeek, true]); ytCommand(f, "playVideo"); }
  });
  screen.addEventListener("click", e => {
    if (e.target.closest("[data-vl-close]")) {
      const back = latestPlayer?.dataset.from === "saved";
      closeLatest();
      if (back) document.querySelector('.nav-btn[data-nav="saved"]')?.click();
      return;
    }
    const sv = e.target.closest("[data-vl-save]");
    if (sv && latestPlayer) {
      const v = latestPlayer._v;
      window.SignalStore?.toggle("videos", favId(v.id), { title: v.title, channel: v.channel, published: v.published || "" });
      const b = latestPlayer.querySelector("[data-vl-save]");
      if (b) b.outerHTML = laterBtn(v.id);
    }
  });
  // For 我的 · 稍后看 (saved.js) and articles.js: a saved video's state, and opening it.
  Object.assign(window.SignalVideos, { hasGuide: id => doneIds().has(id), guideBusy: id => busy.has(id), openSaved });
  const toast = $("#videos-toast");
  $$("[data-soon]").forEach(b => b.addEventListener("click", () => {
    toast.textContent = `「${b.dataset.soon}」还没开放`;
    toast.classList.remove("hidden");
    clearTimeout(toast._t);
    toast._t = setTimeout(() => toast.classList.add("hidden"), 1600);
  }));

  // Entering Videos loads data once and resumes; leaving stops the video.
  // Status bar colour follows the page: dark over the Videos feed, light elsewhere (index.html theme-color).
  const themeMeta = document.getElementById("theme-color");
  const LIGHT = themeMeta?.getAttribute("content") || "#FBF8FD";
  new MutationObserver(async () => {
    themeMeta?.setAttribute("content", screen.classList.contains("is-active") ? "#0E0E12" : LIGHT);
    document.documentElement.classList.toggle("on-videos", screen.classList.contains("is-active"));  // dark page base: iOS tints the top edge from it
    // Once per device: say where each gesture goes.
    if (screen.classList.contains("is-active")) {
      let seen = true;
      try { seen = localStorage.getItem("signal.videoHint.v1") === "1"; localStorage.setItem("signal.videoHint.v1", "1"); } catch {}
      if (!seen) {
        const t = document.getElementById("videos-toast");
        if (t) { t.textContent = "上下滑切换视频 · 上拉看完整整理"; t.classList.remove("hidden"); clearTimeout(t._t); t._t = setTimeout(() => t.classList.add("hidden"), 3500); }
      }
      // Once too, for chapters (owner, 2026-12-05): the dots on the chapter card hint at it; this says it once.
      let seenCh = true;
      try { seenCh = localStorage.getItem("signal.chapterHint.v1") === "1"; localStorage.setItem("signal.chapterHint.v1", "1"); } catch {}
      if (!seenCh) setTimeout(() => {
        const t = document.getElementById("videos-toast");
        if (t && screen.classList.contains("is-active")) { t.textContent = "左右滑动图片或章节卡片，切换章节"; t.classList.remove("hidden"); clearTimeout(t._t); t._t = setTimeout(() => t.classList.add("hidden"), 3500); }
      }, seen ? 800 : 4000);
    }
    // A history entry for the feed, so the system back (Safari's edge swipe, Android's back) returns from it.
    if (screen.classList.contains("is-active") && history.state?.signal !== "videos") history.pushState({ signal: "videos" }, "");
    if (!screen.classList.contains("is-active") && history.state?.signal === "videos") history.replaceState(null, "");
    document.documentElement.style.background = screen.classList.contains("is-active") ? "#0E0E12" : "";
    if (!screen.classList.contains("is-active")) closeLatest();
    if (screen.classList.contains("is-active")) {
      if (!data) {
        await ensure();
        if (pendingId == null) return;
      }
      // Showing a snapping scroller again lets the browser re-snap it (it drifted one item); put it back exactly.
      // Opened from Saved: go to that video instead.
      const wanted = pendingId != null ? indexOf(pendingId) : -1;
      pendingId = null;
      const back = wanted >= 0 ? wanted : Math.max(0, current);
      requestAnimationFrame(() => { feed.scrollTop = back * feed.clientHeight; current = -1; settle(); });
      if (wanted < 0) refresh();
    } else {
      if (data) stopAll();
    }
  }).observe(screen, { attributes: true, attributeFilter: ["class"] });
})();
