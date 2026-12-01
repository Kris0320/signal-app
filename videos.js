/* Signal · Videos tab (PRD §6.3, docs/plan-videos-tab.md).
 *
 * Step 2 skeleton: hidden entry, header, and a plain list of this week's videos. The one-per-screen feed,
 * timeline and evidence sheet come in step 3. Kept apart from script.js so the events app is untouched:
 * script.js already switches any section.screen by its data-screen and any .nav-btn by its data-nav.
 */
(() => {
  "use strict";

  // ----------------------------------------------------------
  // Hidden entry: ?videos=1 shows the tab on this device, ?videos=0 hides it again.
  // ----------------------------------------------------------
  const FLAG = "signal.videos";
  const store = (() => { try { localStorage.getItem(FLAG); return localStorage; } catch { return null; } })();
  const param = new URLSearchParams(location.search).get("videos");
  if (store && param === "1") store.setItem(FLAG, "1");
  if (store && param === "0") store.removeItem(FLAG);
  const enabled = param === "1" || (param !== "0" && store?.getItem(FLAG) === "1");
  const navBtn = document.getElementById("nav-videos");
  const screen = document.querySelector('.screen--videos');
  if (!enabled || !navBtn || !screen) return;
  navBtn.classList.remove("hidden");

  const $ = sel => screen.querySelector(sel);
  const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  // ----------------------------------------------------------
  // Data: the git-ignored local export if present (dev only), else the public sample.
  // ----------------------------------------------------------
  let data = null;
  async function load() {
    for (const url of ["data/videos.local.json", "data/videos.sample.json"]) {
      try {
        const res = await fetch(url, { cache: "no-cache" });
        if (res.ok) return await res.json();
      } catch { /* try the next one */ }
    }
    return { sample: true, videos: [] };
  }

  // ----------------------------------------------------------
  // Formatting (PRD §6.2: whole months, counted on the display day)
  // ----------------------------------------------------------
  const mmss = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  function monthsAgo(iso, today = new Date()) {
    const [y, m, d] = iso.split("-").map(Number);
    let months = (today.getFullYear() - y) * 12 + (today.getMonth() + 1 - m);
    if (today.getDate() < d) months -= 1;
    return months;
  }
  const agoText = n => (n < 1 ? "不到 1 个月前" : `${n} 个月前`);
  const viewsText = v => (v == null ? "" : v >= 10000 ? `${+(v / 10000).toFixed(1)}万播放` : `${v}播放`);

  // ----------------------------------------------------------
  // Render (skeleton: a list; replaced by the feed in step 3)
  // ----------------------------------------------------------
  function render() {
    const vids = data.videos || [];
    $("#videos-count").textContent = vids.length ? `${vids.length} 条` : "";
    const feed = $("#videos-feed");
    if (!vids.length) {
      feed.innerHTML = `<p class="vempty">这周还没有精选视频。</p>`;
      return;
    }
    feed.innerHTML =
      (data.sample ? `<p class="vsample">示例数据，只用来展示界面</p>` : "") +
      vids.map(v => {
        const months = v.published ? monthsAgo(v.published) : null;
        const promo = (v.promotion || []).filter(p => p.kind === "promo").length;
        return `<article class="vrow">
          <h2 class="vrow__title">${esc(v.title)}</h2>
          <div class="vrow__meta">${esc(v.publisher)} · ${v.duration_s ? mmss(v.duration_s) : ""} · ${esc(viewsText(v.views))}${months != null ? ` · ${agoText(months)}` : ""}${promo ? ` <span class="vchip">推广 ${promo}</span>` : ""}</div>
        </article>`;
      }).join("");
  }

  // ----------------------------------------------------------
  // Header actions
  // ----------------------------------------------------------
  $("[data-videos-back]").addEventListener("click", () => {
    document.querySelector('.nav-btn[data-nav="feed"]')?.click();  // script.js handles the switch
  });
  const toast = $("#videos-toast");
  screen.querySelectorAll("[data-soon]").forEach(b => b.addEventListener("click", () => {
    toast.textContent = `「${b.dataset.soon}」还没开放`;
    toast.classList.remove("hidden");
    clearTimeout(toast._t);
    toast._t = setTimeout(() => toast.classList.add("hidden"), 1600);
  }));

  // Load data the first time the screen is shown.
  new MutationObserver(async () => {
    if (!screen.classList.contains("is-active") || data) return;
    data = await load();
    render();
  }).observe(screen, { attributes: true, attributeFilter: ["class"] });
})();
