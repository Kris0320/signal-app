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
    const video = hasVideo(v)
      ? `<div class="vvideo" data-play><div class="vplay">▶</div><span>点击播放视频</span></div>${IOS ? "" : `<div class="vshield"></div>`}`
      : `<div class="vvideo"><span>示例条目，没有视频</span></div>`;
    const n = data.videos.length;  // the rail on the right edge: one dot per item, this one marked
    const rail = `<div class="vrail" aria-hidden="true">${Array.from({ length: n }, (_, k) => `<i${k === i ? ' class="is-on"' : ""}></i>`).join("")}</div>`;
    // Video first, then title and meta under it (owner's call, 2026-12-01), so the evidence gets more room.
    return `<article class="vitem" data-i="${i}">
      <div class="vwrap">${video}<div class="vtip hidden"></div></div>
      <div class="vtl"><div class="vtl__in">${segs.join("")}</div></div>
      <div class="vhead">
        ${i === 0 && data.sample ? `<p class="vsample">示例数据，只用来展示界面</p>` : ""}
        <h2 class="vtitle">${esc(v.title)}</h2>
        <div class="vmeta"><span class="vmeta__who">${esc(v.publisher)}</span><span class="vmeta__rest">· ${v.duration_s ? mmss(v.duration_s) : ""} · ${esc(viewsText(v.views))}${months != null ? ` · ${agoText(months)}` : ""}</span>${chip}${saveBtn(v)}</div>
        ${months != null && months > 12 ? `<div class="vold">${OLD_NOTICE}</div>` : ""}
      </div>
      <div class="vpanel">${evidenceHtml(v, i === data.videos.length - 1)}</div>
      ${n > 1 ? rail : ""}
    </article>`;
  }

  const vid = v => window.SignalIds.video(v);
  const saveBtn = v => {
    const on = !!window.SignalStore?.has("videos", vid(v));
    return `<button class="vsave${on ? " is-saved" : ""}" data-vsave="${esc(vid(v))}" aria-label="${on ? "取消收藏" : "收藏"}" aria-pressed="${on}"><svg viewBox="0 0 24 24" width="20" height="20" fill="${on ? "currentColor" : "none"}" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3h12v18l-6-3-6 3V3z"/></svg></button>`;
  };
  feed.addEventListener("click", e => {
    const b = e.target.closest("[data-vsave]");
    if (b) window.SignalStore.toggle("videos", b.dataset.vsave);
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
      feed.innerHTML = `<p class="vempty">这周还没有精选视频。</p>`;
      return;
    }
    feed.innerHTML = vids.map(item).join("");
    bind();
    current = -1;
    settle();
  }

  // ----------------------------------------------------------
  // Playback. Bilibili's player cannot be told to seek, so a jump there loads a new player at that time.
  // YouTube's embed takes commands by postMessage (enablejsapi=1), so a jump there seeks in place.
  // ----------------------------------------------------------
  const itemEl = i => feed.children[i];
  const videoOf = i => data.videos[i];
  const hasVideo = v => !!(v.bvid || v.youtube);
  function stopAll(except = -1) {
    $$(".vitem").forEach((el, i) => {
      if (i === except) return;
      const box = el.querySelector("[data-play]");
      if (box && box.querySelector("iframe")) box.innerHTML = `<div class="vplay">▶</div><span>点击播放视频</span>`;
    });
  }
  const ytCommand = (frame, func, args = []) =>
    frame.contentWindow?.postMessage(JSON.stringify({ event: "command", func, args }), "https://www.youtube-nocookie.com");
  function playAt(i, t = 0) {
    const v = videoOf(i);
    const box = itemEl(i).querySelector("[data-play]");
    if (!hasVideo(v) || !box) return;
    stopAll(i);
    const live = box.querySelector("iframe[data-yt-ready]");
    if (v.youtube && live) {  // already loaded: seek without reloading
      ytCommand(live, "seekTo", [+t, true]);
      ytCommand(live, "playVideo");
      return;
    }
    if (v.youtube) {
      const src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(v.youtube)}?start=${+t}&autoplay=1&playsinline=1&rel=0&enablejsapi=1&origin=${encodeURIComponent(location.origin)}`;
      box.innerHTML = `<iframe allow="autoplay; fullscreen; encrypted-media; picture-in-picture" allowfullscreen src="${src}"></iframe>`;
      const frame = box.querySelector("iframe");
      frame.onload = () => { frame.dataset.ytReady = "1"; ytCommand(frame, "addEventListener", ["onReady"]); };
      return;
    }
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
    if (LAND.matches || !screen.classList.contains("is-active") || !data?.videos?.length || !feed.clientHeight) return;  // hidden pane: no height yet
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
        <p>${esc(v.publisher)} · ${esc(v.platform || "")} · ${esc(v.published)}${months != null ? `（${agoText(months)}）` : ""}</p>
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
    return `<h3>分段导读 <span class="vp__ai">AI 概括</span></h3><ol class="vp__segments">${rows}</ol>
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
        <p>${esc(v.publisher)}${art ? ` · ${esc(v.platform || "")}` : ""} · ${esc(v.published)}${months != null ? `（${agoText(months)}）` : ""}${v.bvid ? ` · <a href="https://www.bilibili.com/video/${encodeURIComponent(v.bvid)}" target="_blank" rel="noopener">原视频 ↗</a>` : ""}${v.youtube ? ` · <a href="https://www.youtube.com/watch?v=${encodeURIComponent(v.youtube)}" target="_blank" rel="noopener">YouTube 原视频 ↗</a>` : ""}${art && v.url ? ` · <a href="${esc(v.url)}" target="_blank" rel="noopener">原文 ↗</a>` : ""}</p>
        <p>${art && v.format === "podcast"
          ? "点时间，音频从那里开始播。时间来自这期节目的字幕。"
          : art && v.format === "post"
          ? "上方就是原帖本身。"
          : art
          ? "点「原文↗」会打开原文，并尽量停在那一句。有的网站做不到，在微信里打开公众号文章时也会停在开头，这时按 § 后面的小节名找。"
          : "方括号 [ ] 里的词是按读音校对过的转写。时间轴上每一段从这里的一条内容开始，橙色是推广。"}</p>
      </div>
      ${noEnd ? "" : last ? `<div class="vp__end">已经是本周最后一条</div>` : `<button class="vp__end" data-next>下一条 ↓</button>`}`;
  }

  // ----------------------------------------------------------
  // Per-screen interactions
  // ----------------------------------------------------------
  // Two zones, one job each (owner's decision, 2026-12-03): an up/down swipe that starts on the right 40% of the
  // screen switches videos; anywhere else it only scrolls the content, even at its end. The boundary sits right of
  // centre because the owner scrolls the text with a finger in the middle. The feed itself does not scroll by hand.
  const SWITCH_FROM = 0.6;
  // On a wide landscape screen the evidence sits beside the video (videos.css): there the video side switches and
  // the evidence side only scrolls, the same one-job-per-side rule laid out differently.
  const SIDE_BY_SIDE = matchMedia("(min-width: 1024px)");
  const inSwitchZone = (x, target) => (SIDE_BY_SIDE.matches ? !target.closest(".vpanel") : x > window.innerWidth * SWITCH_FROM);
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
      // Right zone: switch videos, wherever the content is scrolled. Taps (timestamps, links) still work there.
      let edgeY = null;
      el.addEventListener("touchstart", e => {
        const t = e.touches[0];
        edgeY = inSwitchZone(t.clientX, e.target) ? t.clientY : null;
      }, { passive: true });
      el.addEventListener("touchmove", e => { if (edgeY != null) e.preventDefault(); }, { passive: false });
      el.addEventListener("touchend", e => {
        if (edgeY == null) return;
        const dy = edgeY - e.changedTouches[0].clientY;
        edgeY = null;
        if (dy > 30) go(1);
        else if (dy < -30) go(-1);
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
  const indexOf = id => (data?.videos || []).findIndex(v => vid(v) === id);
  // For the Saved page (saved.js): the list, and opening one video in the feed. Back returns to Saved.
  window.SignalVideos = {
    async all() {
      if (!data) { data = await load(); data.videos = (data.videos || []).filter(v => v.kind !== "article"); render(); }
      return data.videos;
    },
    open(id) {
      pendingId = id;
      returnTo = "saved";
      document.querySelector('.nav-btn[data-nav="videos"]')?.click();
    },
  };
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
        if (t) { t.textContent = "右侧上下滑切换视频 · 左侧滚动内容"; t.classList.remove("hidden"); clearTimeout(t._t); t._t = setTimeout(() => t.classList.add("hidden"), 3500); }
      }
    }
    // A history entry for the feed, so the system back (Safari's edge swipe, Android's back) returns from it.
    if (screen.classList.contains("is-active") && history.state?.signal !== "videos") history.pushState({ signal: "videos" }, "");
    if (!screen.classList.contains("is-active") && history.state?.signal === "videos") history.replaceState(null, "");
    document.documentElement.style.background = screen.classList.contains("is-active") ? "#0E0E12" : "";
    if (screen.classList.contains("is-active")) {
      if (!data) {
        data = await load();
        data.videos = (data.videos || []).filter(v => v.kind !== "article");  // articles are shown by articles.js
        render();
        if (pendingId == null) return;
      }
      // Showing a snapping scroller again lets the browser re-snap it (it drifted one item); put it back exactly.
      // Opened from Saved: go to that video instead.
      const wanted = pendingId != null ? indexOf(pendingId) : -1;
      pendingId = null;
      const back = wanted >= 0 ? wanted : Math.max(0, current);
      requestAnimationFrame(() => { feed.scrollTop = back * feed.clientHeight; current = -1; settle(); });
    } else {
      if (data) stopAll();
    }
  }).observe(screen, { attributes: true, attributeFilter: ["class"] });
})();
