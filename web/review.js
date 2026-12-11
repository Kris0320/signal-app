/* Signal · Owner review (owner's decision, 2026-12-05).
 *
 * The daily run lists candidates (videos first) in data/review/queue.json; the owner picks them here instead of in a
 * chat: 做卡 (the next daily run makes the card) or 跳过, with an optional note. Only the owner's key is accepted by
 * api/review.js, so visitors and guest keys never see this: without a key no request is made, and with any other key
 * the server answers 403 and nothing is shown. 我的 (saved.js) shows the entry through window.SignalReview.section().
 */
(() => {
  "use strict";

  const KEY_STORE = "signal.readkey.v1";   // the same key as full-text reading (articles.js)
  const key = () => { try { return localStorage.getItem(KEY_STORE) || ""; } catch { return ""; } };
  const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  let state = null;   // { items, writable } once the server has said this is the owner
  let tab = "todo";
  let panel = null;

  async function load() {
    const k = key();
    if (!k) { state = null; return; }
    try {
      const r = await fetch("/api/review", { headers: { "X-Signal-Key": k }, cache: "no-store" });
      state = r.ok ? await r.json() : null;
    } catch { /* keep what we had */ }
    dispatchEvent(new Event("signal:review"));
    if (panel && !panel.classList.contains("hidden")) draw();
  }

  const todo = () => (state?.items || []).filter(x => !x.decision && !x.done);
  const decided = () => (state?.items || []).filter(x => x.decision || x.done).sort((a, b) => String(b.decided || b.added || "").localeCompare(String(a.decided || a.added || "")));

  // The entry on 我的: only for the owner.
  // On 我的 (owner, 2026-12-06): with candidates waiting, the violet block at the top; with none, one quiet line
  // near the bottom, so an empty queue does not take the page's attention.
  function section() {
    if (!state) return "";
    const n = todo().length;
    if (!n) return `<button class="mh-quiet" data-review-open>审核 · 没有待挑选的候选${decided().length ? ` · 已决定 ${decided().length} 条` : ""}<i class="chev" aria-hidden="true"></i></button>`;
    return `<section class="mh-sec mh-review">
      <div class="mh-sec__head"><h2>审核</h2><span class="mh-review__only">只有你看得到</span></div>
      <button class="mh-review__open" data-review-open>
        <span>${n ? `<b>${n}</b> 条候选等你挑选` : "没有待挑选的候选"}</span><small>${decided().length ? `已决定 ${decided().length} 条` : ""}<i class="chev" aria-hidden="true"></i></small>
      </button>
    </section>`;
  }

  const ytId = u => (String(u).match(/[?&]v=([\w-]{11})/) || String(u).match(/youtu\.be\/([\w-]{11})/) || [])[1];
  const CAPS = { yes: "有字幕", auto: "自动字幕", none: "没有字幕", unknown: "字幕未知" };
  function row(x) {
    const id = ytId(x.url);
    const pic = x.thumb || (id ? window.SignalThumb?.(`https://i.ytimg.com/vi/${id}/maxresdefault.jpg`) || `https://i.ytimg.com/vi/${id}/mqdefault.jpg` : "");
    const meta = [x.channel, x.duration, x.published ? `${x.published} 发布` : "", CAPS[x.captions] || ""].filter(Boolean).map(esc).join(" · ");
    const status = x.done ? `已做成卡片 ${esc(x.done)}`
      : x.decision === "make" ? "已选：做卡（视频卡要在负责人电脑上读字幕，跟 Claude 说一声）"
      : x.decision === "skip" ? "已跳过" : "";
    return `<article class="rv-item" data-rv-id="${esc(x.id)}">
      ${pic ? `<a class="rv-item__pic" href="${esc(x.url)}" target="_blank" rel="noopener"><img src="${esc(pic)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.parentElement.remove()"></a>` : ""}
      <div class="rv-item__body">
        <a class="rv-item__title" href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.title)}</a>
        <small class="rv-item__meta">${meta}</small>
        ${x.why ? `<p class="rv-item__why">${esc(x.why)}</p>` : ""}
        ${status
          ? `<p class="rv-item__state${x.decision === "make" || x.done ? " is-make" : ""}">${status}${x.note ? `<span>备注：${esc(x.note)}</span>` : ""}${x.done ? "" : `<button type="button" data-rv="undo">撤销</button>`}</p>`
          : `<input class="rv-item__note" type="text" maxlength="200" placeholder="备注（可选）" aria-label="备注">
             <div class="rv-item__acts"><button type="button" data-rv="skip">跳过</button><button type="button" class="is-primary" data-rv="make">做卡</button></div>`}
      </div>
    </article>`;
  }

  function draw() {
    const list = tab === "todo" ? todo() : decided();
    panel.querySelector(".rv__tabs").innerHTML = [["todo", "待挑选", todo().length], ["done", "已决定", decided().length]]
      .map(([id, label, n]) => `<button type="button" class="saved-tab${tab === id ? " is-on" : ""}" data-rv-tab="${id}">${label}<span class="saved-tab__n">${n}</span></button>`).join("");
    panel.querySelector(".rv__warn").classList.toggle("hidden", !!state?.writable);
    panel.querySelector(".rv__list").innerHTML = list.length ? list.map(row).join("")
      : `<div class="empty"><p>${tab === "todo" ? "现在没有待挑选的候选。每日任务找到合适的视频后会列在这里。" : "还没有决定过任何候选。"}</p></div>`;
  }

  function open() {
    if (!panel) {
      document.querySelector(".device").insertAdjacentHTML("beforeend", `
        <div class="rv hidden" role="dialog" aria-label="审核候选">
          <header class="rv__head">
            <button class="icon-btn" data-rv-close aria-label="返回"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg></button>
            <h1 class="page-title">审核候选</h1>
          </header>
          <nav class="saved-tabs rv__tabs" role="tablist"></nav>
          <div class="rv__scroll">
            <p class="rv__hint">选「做卡」的，下一次每日任务会做成证据卡；「跳过」的不再出现。决定和备注会写进公开的代码仓库。</p>
            <p class="rv__warn hidden">还没有在 Vercel 设置 GITHUB_TOKEN，现在只能看，不能做决定。</p>
            <div class="rv__list"></div>
          </div>
        </div>`);
      panel = document.querySelector(".rv");
      panel.addEventListener("click", onClick);
      window.SignalEdgeBack?.attach(panel, { name: "review", button: () => panel.querySelector("[data-rv-close]"), active: () => !panel.classList.contains("hidden") });
    }
    tab = todo().length || !decided().length ? "todo" : "done";
    draw();
    panel.classList.remove("hidden");
    panel.querySelector(".rv__scroll").scrollTop = 0;
    load();   // fresh from GitHub
  }
  const close = () => { panel?.classList.add("hidden"); dispatchEvent(new Event("signal:review")); };

  async function decide(item, decision, note, btn) {
    btn.disabled = true;
    const old = btn.textContent;
    btn.textContent = "保存中…";
    try {
      const r = await fetch("/api/review", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Signal-Key": key() },
        body: JSON.stringify({ id: item, decision, note }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || r.status);
      const x = state.items.find(i => i.id === item);
      if (x) Object.assign(x, j.item);
      draw();
    } catch (e) {
      btn.disabled = false;
      btn.textContent = old;
      alertLine(btn, `没保存上：${e.message}`);
    }
  }
  function alertLine(btn, text) {
    const host = btn.closest(".rv-item__body");
    host.querySelector(".rv-item__err")?.remove();
    host.insertAdjacentHTML("beforeend", `<p class="rv-item__err">${esc(text)}</p>`);
  }

  function onClick(e) {
    if (e.target.closest("[data-rv-close]")) return close();
    const t = e.target.closest("[data-rv-tab]");
    if (t) { tab = t.dataset.rvTab; draw(); return; }
    const b = e.target.closest("[data-rv]");
    if (!b) return;
    const card = b.closest("[data-rv-id]");
    const act = b.dataset.rv;
    const note = card.querySelector(".rv-item__note")?.value || "";
    decide(card.dataset.rvId, act === "undo" ? null : act, act === "undo" ? "" : note, b);
  }

  document.addEventListener("click", e => { if (e.target.closest("[data-review-open]")) open(); });
  addEventListener("keydown", e => { if (e.key === "Escape" && panel && !panel.classList.contains("hidden")) close(); });

  window.SignalReview = { section, open, reload: load, pending: () => (state ? todo().length : 0) };
  load();
})();
