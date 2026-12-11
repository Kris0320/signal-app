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
  const KINDS = [["articles", "文章"], ["videos", "视频"], ["events", "活动"], ["analyses", "稍后看"]];
  // The page opens on an overview (owner, 2026-12-03: four tabs straight away felt like a filing cabinet): a count of
  // each kind, then a short row of each, then what Signal is. "全部" goes to the full list of that kind.
  let kind = "home";
  const scroll = screen.querySelector(".saved-scroll");
  const home = document.createElement("div");
  home.id = "saved-home";
  home.className = "saved-home";
  scroll.prepend(home);
  const title = screen.querySelector(".page-title");
  title.insertAdjacentHTML("beforebegin", `<button class="icon-btn saved-back hidden" data-saved-home aria-label="回到我的"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg></button>`);
  const back = screen.querySelector("[data-saved-home]");
  const TITLES = { articles: "收藏的文章", videos: "收藏的视频", events: "收藏的活动", analyses: "稍后看" };

  const count = k => (k === "analyses" ? (window.SignalArticles?.recent?.() || []).length : window.SignalStore.list(k).length);
  function renderKinds() {
    // A tab bar, not chips: it switches what the page is about. The event grouping below stays chips-as-options.
    kinds.innerHTML = KINDS.map(([id, label]) => `<button class="saved-tab${kind === id ? " is-on" : ""}" data-saved-kind="${id}" role="tab" aria-selected="${kind === id}">
      ${label}<span class="saved-tab__n">${count(id)}</span></button>`).join("");
  }

  // A YouTube cover: the stored copy (articles.js, scripts/thumbs/build.mjs) when there is one, so it shows on any network.
  const ytCover = v => window.SignalThumb?.(`https://i.ytimg.com/vi/${v.youtube}/maxresdefault.jpg`) || `https://i.ytimg.com/vi/${v.youtube}/mqdefault.jpg`;
  const mmss = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  const BOOKMARK = `<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3h12v18l-6-3-6 3V3z"/></svg>`;
  // Video rows follow the same image order: the video's own thumbnail (YouTube publishes one per video), then the
  // platform's icon (B 站 thumbnails need its API, which refuses scripted requests), then nothing.
  const VIDEO_LOGO = { bili: "https://www.bilibili.com/favicon.ico" };
  // A 最新 video saved from its player (owner, 2026-12-07): shown from what the bookmark kept, not the site's data.
  const fromMeta = s => (s.meta && /^yt:/.test(s.id) ? { youtube: s.id.slice(3), title: s.meta.title || "YouTube 视频", publisher: s.meta.channel || "" } : null);
  function videoCard(v, id) {
    const logo = v.bvid ? `<span class="art-row__thumb art-row__thumb--logo"><img src="${VIDEO_LOGO.bili}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.parentElement.remove()"></span>` : "";
    const thumb = v.youtube
      ? `<img class="art-row__thumb art-row__thumb--video" src="${esc(ytCover(v))}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">`
      : logo;
    const meta = [v.youtube ? "YouTube" : v.bvid ? "B 站" : "", v.publisher, v.duration_s ? mmss(v.duration_s) : ""].filter(Boolean).map(esc).join(" · ");
    // Same row layout as before; only the picture is real now.
    const pic = v.youtube ? `${esc(ytCover(v))}` : v.bvid ? VIDEO_LOGO.bili : "";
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

  // 稍后看 (owner, 2026-12-06): analysed cards, and on the owner's devices links that are only saved, each with a
  // 生成导读 button (being made, or why it could not be).
  // The tile says the state (owner, 2026-12-06): green with AI once there is a guide, grey with a link while it is
  // only saved; violet is left to the 生成导读 button, the one thing to tap.
  const LINK_ICON = `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 14a4.5 4.5 0 0 0 6.4 0l2.9-2.9a4.5 4.5 0 0 0-6.4-6.4l-1.2 1.2"/><path d="M14 10a4.5 4.5 0 0 0-6.4 0l-2.9 2.9a4.5 4.5 0 0 0 6.4 6.4l1.2-1.2"/></svg>`;
  // A YouTube video (owner, 2026-12-07): a play mark, green once its guide exists, grey until then.
  const PLAY_ICON = `<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M8.5 6.4v11.2a1.2 1.2 0 0 0 1.8 1l9-5.6a1.2 1.2 0 0 0 0-2L10.3 5.4a1.2 1.2 0 0 0-1.8 1z"/></svg>`;   // rounded corners (owner, 2026-12-07: the sharp one looked harsh)
  const ytOf = u => (String(u || "").match(/youtube\.com\/watch\?v=([\w-]{11})/) || [])[1] || "";
  // One rule for every row (owner, 2026-12-07): the mark says what it is (a page for an article, a play mark for a
  // video), the colour says how far it got: grey saved, violet while its guide is being made, green with a guide;
  // a guide that could not be made stays grey, with the reason in the row.
  const DOC_ICON = `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 3.5H7.5a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2V8z"/><path d="M14 3.5V8h4.5M9 12.5h6M9 16h4"/></svg>`;
  const tile = (c, cls) => {
    const v = ytOf(c.url);
    const busy = v ? window.SignalVideos?.guideBusy?.(v) : c.state === "pending";
    const done = v ? window.SignalVideos?.hasGuide?.(v) : !c.saved;
    const state = busy ? "is-busy" : done ? "is-done" : "is-link";
    const what = v ? "视频" : "文章";
    const how = busy ? "导读生成中" : done ? "已有导读" : c.problem ? "没能生成导读" : "还没有导读";
    return `<span class="${cls} ${state}" aria-label="${what}，${how}">${v ? PLAY_ICON : DOC_ICON}</span>`;
  };
  // The list only shows what there is (owner, 2026-12-06): reading or making a guide happens on the item's page.
  const guideBtn = c => (ytOf(c.url) ? (window.SignalVideos?.guideBusy?.(ytOf(c.url)) ? `<span class="saved-guide is-busy">正在生成导读…</span>` : "")
    : c.state === "pending" ? `<span class="saved-guide is-busy">正在生成导读…</span>` : "");
  function analysisRow(c) {
    const when = c.made ? new Date(c.made).toLocaleDateString("zh-CN", { month: "long", day: "numeric" }) : "";
    const meta = c.saved
      ? `<span>${esc(c.platform || "")}</span>${when ? `<span class="dot"></span><span>${esc(when)}存入</span>` : ""}`
      : `<span>${esc(c.platform || "")}</span>${when ? `<span class="dot"></span><span>${esc(when)}分析</span>` : ""}`;
    return `<article class="event-card art-card saved-analysis${c.saved ? " is-saved" : ""}" data-saved-analysis="${esc(c.url)}">
      ${tile(c, "event-card__thumb saved-analysis__mark")}
      <div class="event-card__body">
        <h3 class="event-card__title">${esc(c.title)}</h3>
        <div class="event-card__meta">${meta}</div>
        ${c.problem ? `<div class="saved-faded">上次没能分析</div>` : ""}
        ${c.saved ? guideBtn(c) : ""}
      </div>
      <button class="event-card__save" data-analysis-drop="${esc(c.url)}" aria-label="删除"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
    </article>`;
  }

  async function renderMedia() {
    if (kind === "events") { host.innerHTML = ""; return; }
    if (kind === "analyses") {
      const l = window.SignalArticles?.recent?.() || [];
      host.innerHTML = l.length ? l.map(analysisRow).join("")
        : `<div class="empty"><p>还没有存进来的文章。粘贴一篇文章的链接，或者用书签、快捷指令、Chrome 阅读清单存进来。</p></div>`;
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
      host.innerHTML = saved.map(s => [byId.get(s.id) || fromMeta(s), s.id]).filter(x => x[0]).map(([v, id]) => videoCard(v, id)).join("")
        || `<div class="empty"><p>收藏的视频已经不在本周的内容里了。</p></div>`;
    }
  }

  const COVER_TILE = a => a.topic && window.SignalTopicMarks   // a topic card: its sources' marks, as in the list
    ? `<span class="mh-card__tile art-art--topic">${window.SignalTopicMarks(a)}</span>`
    : `<span class="mh-card__tile">${esc((a.publisher || a.platform || "Signal").slice(0, 14))}</span>`;
  const sec = (id, label, n, body) => `<section class="mh-sec"><div class="mh-sec__head"><h2>${label}</h2>${n ? `<button class="mh-more" data-saved-kind="${id}">全部 ${n}<i class="chev" aria-hidden="true"></i></button>` : ""}</div>${body}</section>`;
  // What 我的 shows (owner, 2026-12-07: a reader who reads a lot may want the saved articles right here). Kept on this
  // device; by default the lists stay one tap away behind the count tiles.
  const PREFS = "signal.mine.v1";
  const DEFAULTS = { articles: false, videos: false, later: true, events: true };
  const prefs = () => { try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(PREFS) || "{}") }; } catch { return { ...DEFAULTS }; } };
  const setPref = (k, v) => { const p = prefs(); p[k] = v; try { localStorage.setItem(PREFS, JSON.stringify(p)); } catch {} };
  // The four parts' order (owner, 2026-12-07): dragged in settings. The count tiles stay on top, 关于 at the bottom.
  const PARTS = ["articles", "videos", "later", "events"];
  const order = () => { const o = (prefs().order || []).filter(k => PARTS.includes(k)); return [...new Set([...o, ...PARTS])]; };
  async function renderHome() {
    const show = prefs();
    const [arts, vids] = await Promise.all([
      window.SignalArticles?.all?.() || [],
      count("videos") ? window.SignalVideos?.all?.() || [] : [],
    ]);
    const artById = new Map(arts.map(a => [window.SignalIds.article(a), a]));
    const vidById = new Map(vids.map(v => [window.SignalIds.video(v), v]));
    const savedArts = window.SignalStore.list("articles").map(x => artById.get(x.id)).filter(Boolean);
    const savedVids = window.SignalStore.list("videos").map(x => vidById.get(x.id) || fromMeta(x)).filter(Boolean);
    const now = new Date(); now.setHours(0, 0, 0, 0);
    const evs = (window.SignalEvents?.saved?.() || []);
    const upcoming = evs.filter(ev => new Date(ev.date) >= now);
    const ans = window.SignalArticles?.recent?.() || [];
    // Two kinds of things (owner, 2026-12-06): 收藏, what you bookmarked in Signal, and 稍后看, what you brought in
    // from elsewhere. The count tiles are only for 收藏, and only once there is something to count. 我的 shows what
    // asks for something (owner, 2026-12-07): the tiles open the saved lists (no more strips of saved cards), then
    // 稍后看, then the coming events.
    const tiles = [["articles", "文章", savedArts.length], ["videos", "视频", savedVids.length], ["events", "活动", evs.length]]
      .map(([id, label, n]) => `<button class="mh-tile" data-saved-kind="${id}"><b>${n}</b><span>${label}</span></button>`).join("");
    const W = ["日", "一", "二", "三", "四", "五", "六"];
    const evRows = upcoming.slice(0, 3).map(ev => {
      const d = new Date(ev.date);
      return `<button class="mh-ev" data-home-event="${esc(ev.id)}"><span class="mh-ev__date"><small>${d.getMonth() + 1}月</small><b>${d.getDate()}</b><small>周${W[d.getDay()]}</small></span>
        <span class="mh-ev__body"><b>${esc(ev.title)}</b><small>${esc([ev.city, ev.venue].filter(Boolean).join(" · ").slice(0, 40))}</small></span></button>`;
    }).join("");
    const artCards = savedArts.slice(0, 8).map(a => `<button class="mh-card" data-saved-art="${esc(window.SignalIds.article(a))}">
        <span class="mh-card__pic">${window.SignalArtPic ? window.SignalArtPic(a, "mh-card__art") : COVER_TILE(a)}</span>
        <b>${esc(a.title)}</b><small>${esc(a.publisher || "")}</small></button>`).join("");
    const vidCards = savedVids.slice(0, 8).map(v => `<button class="mh-card mh-card--video" data-saved-video="${esc(window.SignalIds.video(v))}">
        <span class="mh-card__pic">${v.youtube ? `<img src="${esc(ytCover(v))}" alt="" loading="lazy" referrerpolicy="no-referrer">` : `<span class="mh-card__tile">B 站</span>`}</span>
        <b>${esc(v.title)}</b><small>${esc(v.publisher || "")}</small></button>`).join("");
    const anRows = ans.slice(0, 3).map(c => `<div class="mh-an-row"><button class="mh-an" data-saved-analysis="${esc(c.url)}">${tile(c, "mh-an__mark")}<span><b>${esc(c.title)}</b><small>${esc(c.platform || "")}${c.problem ? ` · 上次没能分析` : ""}</small></span></button>${c.saved ? guideBtn(c) : ""}</div>`).join("");
    const nothing = !savedArts.length && !savedVids.length && !evs.length;
    const parts = {
      articles: show.articles && savedArts.length ? sec("articles", "收藏的文章", savedArts.length, `<div class="mh-row">${artCards}</div>`) : "",
      videos: show.videos && savedVids.length ? sec("videos", "收藏的视频", savedVids.length, `<div class="mh-row">${vidCards}</div>`) : "",
      later: !show.later ? "" : sec(ans.length ? "analyses" : "", `稍后看${window.SignalArticles?.synced?.() ? `<span class="mh-sync" title="已在你的设备之间同步，包括 Chrome 阅读清单里新加的文章">已同步</span>` : ""}`, ans.length,
        `${window.SignalArticles?.syncProblem?.() ? `<p class="mh-note mh-synced">同步没有连上：${esc(window.SignalArticles.syncProblem())}</p>` : ""}${anRows ? `<div class="mh-ans">${anRows}</div>` : `<p class="mh-note">在别处看到的文章存进来，想判断值不值得读时，Signal 帮你写导读和证据卡。<button class="mh-inline" data-save-guide>怎么从浏览器一键存<i class="chev" aria-hidden="true"></i></button></p>`}
        <div class="mh-actions">
          <button class="mh-cta mh-cta--soft" data-home-paste>${LINK_ICON.replace('width="18" height="18"', 'width="16" height="16"')}粘贴链接</button>
        </div>`),
      events: show.events && upcoming.length ? sec("events", "接下来的活动", evs.length, `<div class="mh-evs">${evRows}</div>`) : "",
    };
    home.innerHTML = `
      ${nothing ? sec("", "收藏", 0, `<p class="mh-note">在文章、视频、活动上点书签，或者长按列表里的卡片，收藏会出现在这里。</p>`) : `<div class="mh-tiles mh-tiles--3">${tiles}</div>`}
      ${window.SignalReview?.pending?.() ? window.SignalReview.section() : ""}
      ${order().map(k => parts[k]).join("")}
      ${window.SignalReview && !window.SignalReview.pending?.() ? window.SignalReview.section() : ""}
      <section class="mh-about">
        <h2><img class="mh-about__logo" src="assets/icons/logo-128.png" alt="" width="28" height="28">关于 Signal</h2>
        <p>每天挑几篇前沿 AI 内容，配中文导读和证据卡，每条事实和原话都能点回原文核对。不打分，结论留给你。</p>
        <p>图片和引文归原作者所有。需要撤下的，请<a href="https://github.com/Kris0320/signal-app/issues/new?template=takedown.yml" target="_blank" rel="noopener">提交撤下请求</a>。</p>
        ${window.SignalArticles?.hasKey?.() ? `<p>全文阅读：已开启</p>` : ""}
      </section>`;
  }

  // Save from anywhere (owner, 2026-12-06): a bookmark for the browser and an iPhone shortcut, both opening
  // Signal with #paste=<address> (articles.js starts the analysis). No account; the card stays on this device.
  // On the page it is one quiet line; the how-to opens in a bottom sheet, one device at a time.
  const saveGuide = () => `<button class="mh-savelink" data-save-guide>从浏览器或手机一键存<i class="chev" aria-hidden="true"></i></button>`;
  let saveSheet = null;
  // From the paste panel the sheet gets a back arrow to that panel (owner, 2026-12-07); ✕ still closes both.
  function openSaveGuide(onBack) {
    const device = document.querySelector(".device");
    if (!saveSheet) {
      const base = `${location.origin}/#paste=`;
      const bm = `javascript:(()=>{window.open('${base}'+encodeURIComponent(location.href),'_blank')})()`;
      device.insertAdjacentHTML("beforeend", `
        <div class="drawer-backdrop hidden" data-save-close></div>
        <aside class="drawer drawer--tall mh-savesheet hidden" role="dialog" aria-label="一键存进 Signal">
          <div class="drawer__handle" aria-hidden="true"></div>
          <div class="mh-savesheet__head"><button class="icon-btn mh-savesheet__back" data-save-back aria-label="返回" hidden><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg></button><b>一键存进 Signal</b>
            <button class="icon-btn" data-save-close aria-label="关闭"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>
          <p class="mh-savesheet__lead">${window.SignalArticles?.synced?.()
            ? "在别处看到好文章，一下就存进「稍后看」，在你的设备之间同步；想读时再生成导读。"
            : "在别处看到好文章，点一下就打开 Signal，生成导读和证据卡。不需要账号，只存在这台设备上。"}</p>
          <div class="seg mh-savesheet__tabs" role="tablist"><i class="seg__knob" aria-hidden="true"></i>
            <button role="tab" data-save-tab="pc">电脑</button><button role="tab" data-save-tab="ios">iPhone</button></div>
          <div class="mh-savesheet__pane" data-save-pane="pc">
            ${window.SignalArticles?.synced?.() ? `<p><b>Chrome 插件（推荐）</b>：装好以后，在任何设备的 Chrome 上"添加到阅读清单"，文章就会自动存进来，在你每台设备上都能看到。<a href="https://github.com/Kris0320/signal-app/tree/main/extension" target="_blank" rel="noopener">安装方法</a></p><p>或者用书签：</p>` : ""}
            <p>把下面的按钮拖到浏览器的书签栏。以后看文章时点它，Signal 会在新标签页里开始分析。</p>
            <p><a class="mh-save__bm" href="${esc(bm)}" data-bookmarklet>存到 Signal</a></p>
          </div>
          <div class="mh-savesheet__pane" data-save-pane="ios">
            <p>用"快捷指令"做一个分享按钮：</p>
            <ol>
              <li>打开"快捷指令"App，点右上角 ＋ 新建。</li>
              <li>点底部 ⓘ，打开"在共享表单中显示"，类型只留"URL"。</li>
              <li>添加操作"URL 编码"，编码"快捷指令输入"。</li>
              <li>添加操作"文本"，填 <code>${esc(base)}</code>，后面接上一步的"URL 编码后文本"。</li>
              <li>添加操作"打开 URL"，打开上一步的"文本"。命名为"存到 Signal"。</li>
            </ol>
            <p>以后在 Safari 或其他 App 里，点"分享 → 存到 Signal"。</p>
          </div>
          <p class="mh-savesheet__note">需要登录才能看的页面和微信公众号文章暂时分析不了。</p>
        </aside>`);
      saveSheet = { box: device.querySelector(".mh-savesheet"), back: device.querySelector(".mh-savesheet").previousElementSibling };
      const tab = id => {
        saveSheet.box.querySelectorAll("[data-save-tab]").forEach(b => { b.classList.toggle("is-on", b.dataset.saveTab === id); b.setAttribute("aria-selected", String(b.dataset.saveTab === id)); });
        saveSheet.box.querySelector(".mh-savesheet__tabs").classList.toggle("is-second", id === "ios");
        saveSheet.box.querySelectorAll("[data-save-pane]").forEach(p => { p.hidden = p.dataset.savePane !== id; });
      };
      const close = () => { saveSheet.box.classList.add("hidden"); saveSheet.back.classList.add("hidden"); };
      addEventListener("keydown", e => { if (e.key === "Escape" && !saveSheet.box.classList.contains("hidden")) close(); });
      [saveSheet.box, saveSheet.back].forEach(el => el.addEventListener("click", e => {
        if (e.target.closest("[data-save-close]")) return close();
        if (e.target.closest("[data-save-back]")) { close(); return saveSheet.onBack?.(); }
        const t = e.target.closest("[data-save-tab]");
        if (t) return tab(t.dataset.saveTab);
        const bm = e.target.closest("[data-bookmarklet]");
        if (bm) {   // meant to be dragged to the bookmarks bar, not run here
          e.preventDefault();
          bm.textContent = "拖到书签栏，不要点这里";
          setTimeout(() => { bm.textContent = "存到 Signal"; }, 2200);
        }
      }));
      tab(/iPhone|iPad|iPod/.test(navigator.userAgent) ? "ios" : "pc");
    }
    saveSheet.onBack = onBack || null;
    saveSheet.box.querySelector("[data-save-back]").hidden = !onBack;
    saveSheet.back.classList.remove("hidden");
    requestAnimationFrame(() => saveSheet.box.classList.remove("hidden"));
  }

  window.SignalSaveGuide = onBack => openSaveGuide(onBack);

  // Settings (owner, 2026-12-07), behind the gear on 我的: what 我的 shows, the guide's language, which videos open
  // first. All kept on this device.
  let setSheet = null;
  const segRow = (label, attr, a, b, second) => `<div class="mh-set__row"><span>${label}</span><div class="seg${second ? " is-second" : ""}" role="radiogroup"><i class="seg__knob" aria-hidden="true"></i><button type="button" role="radio" ${attr}="${a[0]}" aria-checked="${!second}">${a[1]}</button><button type="button" role="radio" ${attr}="${b[0]}" aria-checked="${second}">${b[1]}</button></div></div>`;
  // 我的's parts, each with a grip to drag it up or down (owner, 2026-12-07). Only the grip drags, so the sheet still
  // scrolls under a finger elsewhere; arrow keys on the grip move a part too.
  const PART_LABELS = { articles: "收藏的文章", videos: "收藏的视频", later: "稍后看", events: "接下来的活动" };
  const GRIP = `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M5 8h14M5 12h14M5 16h14"/></svg>`;
  const dragRow = (k, on) => `<div class="mh-set__row mh-set__row--part" data-part="${k}"><button type="button" class="mh-set__grip" data-set-grip aria-label="拖动调整「${PART_LABELS[k]}」的位置">${GRIP}</button><label class="mh-set__lab"><span>${PART_LABELS[k]}</span><input type="checkbox" class="mh-switch" data-set-pref="${k}"${on ? " checked" : ""}></label></div>`;
  const saveOrder = group => { setPref("order", [...group.querySelectorAll("[data-part]")].map(r => r.dataset.part)); renderHome(); };
  function dragParts(box) {
    box.addEventListener("pointerdown", e => {
      const grip = e.target.closest("[data-set-grip]");
      if (!grip || e.button > 0) return;
      e.preventDefault();
      const row = grip.closest("[data-part]");
      let startY = e.clientY, moved = false;
      row.classList.add("is-dragging");
      grip.setPointerCapture(e.pointerId);
      const move = ev => {
        let dy = ev.clientY - startY;
        // Past half a neighbour, the neighbour moves to the other side (the dragged row stays put in the page, so it keeps
        // the pointer); the offset is kept so the row stays under the finger.
        for (;;) {
          const prev = row.previousElementSibling, next = row.nextElementSibling;
          if (next && dy > next.offsetHeight / 2) { const h = next.offsetHeight; row.before(next); startY += h; dy -= h; moved = true; }
          else if (prev && dy < -prev.offsetHeight / 2) { const h = prev.offsetHeight; row.after(prev); startY -= h; dy += h; moved = true; }
          else break;
        }
        row.style.transform = `translateY(${dy}px)`;
      };
      let done = false;
      const end = () => {
        if (done) return;
        done = true;
        grip.removeEventListener("pointermove", move);
        row.classList.remove("is-dragging"); row.style.transform = "";
        if (moved) saveOrder(row.parentElement);
      };
      grip.addEventListener("pointermove", move);
      grip.addEventListener("pointerup", end, { once: true });
      grip.addEventListener("pointercancel", end, { once: true });
      grip.addEventListener("lostpointercapture", end, { once: true });
    });
    box.addEventListener("keydown", e => {
      const grip = e.target.closest("[data-set-grip]");
      if (!grip || !["ArrowUp", "ArrowDown"].includes(e.key)) return;
      e.preventDefault();
      const row = grip.closest("[data-part]");
      const other = e.key === "ArrowUp" ? row.previousElementSibling : row.nextElementSibling;
      if (!other) return;
      e.key === "ArrowUp" ? other.before(row) : other.after(row);
      grip.focus();
      saveOrder(row.parentElement);
    });
  }
  function settingsHtml() {
    const p = prefs();
    let lang = "zh", tab = "";
    try { lang = localStorage.getItem("signal.guideLang.v1") === "en" ? "en" : "zh"; tab = localStorage.getItem("signal.vtab.v1") || ""; } catch {}
    return `<div class="drawer__handle" aria-hidden="true"></div>
      <div class="mh-savesheet__head"><b>设置</b><button class="icon-btn" data-set-close aria-label="关闭"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>
      <h3 class="mh-set__h">「我的」页面显示</h3>
      <div class="mh-set__group" data-set-parts>${order().map(k => dragRow(k, p[k])).join("")}</div>
      <p class="mh-set__note">按住左边的 ≡ 拖动，调整在「我的」里的顺序。关掉的部分，点顶部的数字卡或「全部」仍然能看到。</p>
      <h3 class="mh-set__h">阅读</h3>
      <div class="mh-set__group">${segRow("导读语言", "data-set-lang", ["zh", "中文"], ["en", "English"], lang === "en")}${segRow("视频页先打开", "data-set-vtab", ["latest", "最新"], ["picks", "精选"], tab === "picks")}</div>
      <p class="mh-set__note">设置只存在这台设备上。</p>`;
  }
  function openSettings() {
    const device = document.querySelector(".device");
    if (!setSheet) {
      device.insertAdjacentHTML("beforeend", `<div class="drawer-backdrop hidden" data-set-close></div><aside class="drawer drawer--tall mh-savesheet mh-settings hidden" role="dialog" aria-label="设置"></aside>`);
      setSheet = { box: device.querySelector(".mh-settings"), back: device.querySelector(".mh-settings").previousElementSibling };
      const close = () => { setSheet.box.classList.add("hidden"); setSheet.back.classList.add("hidden"); };
      addEventListener("keydown", e => { if (e.key === "Escape" && !setSheet.box.classList.contains("hidden")) close(); });
      [setSheet.box, setSheet.back].forEach(el => el.addEventListener("click", e => {
        if (e.target.closest("[data-set-close]")) return close();
        const lang = e.target.closest("[data-set-lang]");
        if (lang) { try { localStorage.setItem("signal.guideLang.v1", lang.dataset.setLang); } catch {} setSheet.box.innerHTML = settingsHtml(); return; }
        const vt = e.target.closest("[data-set-vtab]");
        if (vt) { try { localStorage.setItem("signal.vtab.v1", vt.dataset.setVtab); } catch {} setSheet.box.innerHTML = settingsHtml(); }
      }));
      dragParts(setSheet.box);
      setSheet.box.addEventListener("change", e => {
        const k = e.target.dataset?.setPref;
        if (k) { setPref(k, e.target.checked); renderHome(); }
      });
    }
    setSheet.box.innerHTML = settingsHtml();
    setSheet.back.classList.remove("hidden");
    requestAnimationFrame(() => setSheet.box.classList.remove("hidden"));
  }
  document.querySelector("[data-mine-settings]")?.addEventListener("click", openSettings);
  function render() {
    const atHome = kind === "home";
    screen.classList.toggle("is-home", atHome);
    back.classList.toggle("hidden", atHome);
    title.textContent = atHome ? "我的" : TITLES[kind];
    screen.querySelector("[data-mine-settings]")?.toggleAttribute("hidden", !atHome);   // settings belong to 我的 itself
    if (atHome) { renderHome(); return; }
    screen.classList.toggle("is-media", kind !== "events");
    screen.classList.toggle("is-empty-events", count("events") === 0);  // no grouping or clash card for nothing
    renderKinds();
    renderMedia();
  }

  screen.addEventListener("click", e => {
    const k = e.target.closest("[data-saved-kind]");
    if (k) { kind = k.dataset.savedKind; render(); scroll.scrollTop = 0; return; }
    if (e.target.closest("[data-saved-home]")) { kind = "home"; render(); scroll.scrollTop = 0; return; }
    if (e.target.closest("[data-home-paste]")) { window.SignalArticles.paste(); return; }
    if (e.target.closest("[data-save-guide]")) { openSaveGuide(); return; }
    const hev = e.target.closest("[data-home-event]");
    if (hev) { e.stopPropagation(); window.SignalEvents?.open(hev.dataset.homeEvent); return; }
    const un = e.target.closest("[data-art-save], [data-saved-unsave]");
    if (un && host.contains(un)) {
      e.stopPropagation();
      window.SignalStore.toggle(kind, un.dataset.artSave || un.dataset.savedUnsave);
      return;
    }
    const gen = e.target.closest("[data-analyse-saved]");
    if (gen) { e.stopPropagation(); window.SignalArticles.analyseSaved(gen.dataset.analyseSaved); return; }
    const drop = e.target.closest("[data-analysis-drop]");
    if (drop) { e.stopPropagation(); window.SignalArticles.dropRecent(drop.dataset.analysisDrop); return; }
    const an = e.target.closest("[data-saved-analysis]");
    if (an) { e.stopPropagation(); window.SignalArticles.openRecent(an.dataset.savedAnalysis); return; }
    const art = e.target.closest("[data-saved-art]");
    if (art) { e.stopPropagation(); window.SignalArticles.open(art.dataset.savedArt); return; }
    const vid = e.target.closest("[data-saved-video]");
    if (vid) { e.stopPropagation(); window.SignalVideos.open(vid.dataset.savedVideo); }
  }, true);

  // Back from a list (收藏的文章 …) to the overview: the button, the system back and, in a home-screen app, a right
  // swipe from the left edge, like every other page with a back button (owner, 2026-12-03; edge-back.js).
  window.SignalEdgeBack?.attach(screen, { name: "mine-list", button: () => back, active: () => kind !== "home" });

  // Long press on anything listed here (owner, 2026-12-03: there was no way to unsave from 我的): the same menu as on
  // the tabs (press-menu.js), with what fits here: 取消收藏, or 删除 for an analysis.
  window.SignalPress?.attach(screen, {
    selector: "[data-saved-art], [data-saved-video], [data-saved-analysis], [data-home-event], .saved-item[data-event]",
    actions: c => c.dataset.savedAnalysis
      ? [{ id: "drop", label: "删除", icon: "remove" }]
      : [{ id: "unsave", label: "取消收藏", icon: "saved" }],
    onAction: (c, act) => {
      const d = c.dataset;
      if (act === "drop") return window.SignalArticles.dropRecent(d.savedAnalysis);
      if (d.savedArt) window.SignalStore.toggle("articles", d.savedArt);
      else if (d.savedVideo) window.SignalStore.toggle("videos", d.savedVideo);
      else window.SignalEvents?.toggle(d.homeEvent || d.event);
      render();
    },
  });

  window.SignalStore.subscribe(() => { if (screen.classList.contains("is-active")) render(); else renderKinds(); });
  // The owner's review entry (review.js) appears once the server has recognised the owner's key.
  addEventListener("signal:review", () => { if (screen.classList.contains("is-active") && kind === "home") renderHome(); });
  addEventListener("signal:adhoc", () => { if (screen.classList.contains("is-active")) render(); else renderKinds(); });
  // Entering Saved: if the current kind is empty but another has items, start on the first one that has some.
  let wasActive = false;
  new MutationObserver(() => {
    const active = screen.classList.contains("is-active");
    if (active && !wasActive && kind !== "home" && count(kind) === 0) kind = "home";
    if (active && !wasActive) window.SignalReview?.reload?.();   // a key set since the page loaded, or new candidates
    wasActive = active;
    if (active) render();
  })
    .observe(screen, { attributes: true, attributeFilter: ["class"] });
  renderKinds();
})();
