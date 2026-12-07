// README screenshot boards in one command (owner, 2026-12-07: redrawing them by hand took most of a day).
//
//   node scripts/readme/shoot.mjs                  all boards in boards.json
//   node scripts/readme/shoot.mjs board-mine       one or more boards
//   SHOOT_PROXY=http://127.0.0.1:7897 node ...     when pictures from outside sites need a proxy to load
//
// For each board: starts the local site with sample data (server.mjs), runs the board's steps in headless Chrome at
// phone size, takes its shots, lays them out on the grey board with numbered captions (Chinese and English), writes
// assets/screenshots/<board>-<hash>.<zh|en>.jpg, points both READMEs at the new files and removes the old ones.
// Look at the result, then commit. scripts/readme/check.mjs lists boards whose pages changed since they were made.
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, readdirSync, unlinkSync, mkdtempSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { start, reset, KEY } from "./server.mjs";

const HERE = fileURLToPath(new URL(".", import.meta.url));
const ROOT = join(HERE, "../..");
const OUT = join(ROOT, "assets/screenshots");
const CHROME = process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const PORT = 8091, BASE = `http://127.0.0.1:${PORT}`;
const config = JSON.parse(readFileSync(join(HERE, "boards.json"), "utf8")).boards;
const wanted = process.argv.slice(2).filter(a => !a.startsWith("-"));
const names = wanted.length ? wanted : Object.keys(config);
for (const n of names) if (!config[n]) { console.error(`no board named ${n}`); process.exit(1); }
const sleep = ms => new Promise(r => setTimeout(r, ms));

// ---------- Chrome over the DevTools protocol ----------
const server = await start(PORT);
const profile = mkdtempSync(join(tmpdir(), "signal-boards-"));
const chrome = spawn(CHROME, ["--headless=new", "--remote-debugging-port=9399", "--no-first-run", "--no-default-browser-check",
  `--user-data-dir=${profile}`, "--hide-scrollbars", "--allow-file-access-from-files", "--autoplay-policy=no-user-gesture-required",
  ...(process.env.SHOOT_PROXY ? [`--proxy-server=${process.env.SHOOT_PROXY}`, "--proxy-bypass-list=127.0.0.1"] : []), "about:blank"], { stdio: "ignore" });
let targets;
for (let k = 0; k < 60 && !targets; k++) { try { targets = await (await fetch("http://127.0.0.1:9399/json")).json(); } catch { await sleep(250); } }
const ws = new WebSocket(targets.find(t => t.type === "page").webSocketDebuggerUrl);
await new Promise(r => ws.addEventListener("open", r, { once: true }));
let id = 0; const wait = new Map();
ws.addEventListener("message", e => { const m = JSON.parse(e.data); if (m.id && wait.has(m.id)) { wait.get(m.id)(m); wait.delete(m.id); } });
const send = (method, params = {}) => new Promise(r => { const i = ++id; wait.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const js = async expr => {
  const r = await send("Runtime.evaluate", { expression: `(async () => { return (${expr}); })()`, awaitPromise: true, returnByValue: true });
  if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || "page script failed");
  return r.result?.result?.value;
};
const phone = () => send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
await send("Page.enable");
await send("Emulation.setTimezoneOverride", { timezoneId: "Asia/Shanghai" });

const quiet = `["signal.videoHint.v1","signal.miniHint.v1","signal.pressHint.v1","signal.chapterHint.v1"].forEach(k => localStorage.setItem(k, "1"))`;
const later = (item, fresh) => {
  const card = item.card ? JSON.parse(readFileSync(join(HERE, "fixtures", item.card), "utf8")) : null;
  const body = card ? { url: item.url, card, source: "paste" } : { url: item.url, title: item.title, source: "button" };
  const h = `{ "Content-Type": "application/json", "X-Signal-Key": ${JSON.stringify(KEY)} }`;
  const drop = card ? `const l = await (await fetch("/api/saved", { headers: ${h} })).json(); for (const it of l.items || []) if (it.url.replace(/\\/$/, "") === ${JSON.stringify(item.url)}.replace(/\\/$/, "")) await fetch("/api/saved?id=" + it.id, { method: "DELETE", headers: ${h} });` : "";
  return `(async () => { ${drop} return fetch("/api/saved", { method: "POST", headers: { "Content-Type": "application/json", "X-Signal-Key": ${JSON.stringify(KEY)} }, body: ${JSON.stringify(JSON.stringify(body))} }).then(r => r.status); })()`;
};

// ---------- the steps ----------
async function runScript(board, frames) {
  await phone();
  for (const step of board.script) {
    if (step.open) {
      if (step.fresh) { reset(); await send("Storage.clearDataForOrigin", { origin: BASE, storageTypes: "all" }); }
      // A fresh query each time, so going back to the same page is a real load (a hash alone would not reload it).
      await send("Page.navigate", { url: `${BASE}${step.open}${step.open.includes("?") ? "&" : "?"}t=${Date.now()}${step.key ? `#readkey=${KEY}` : ""}` });
      await sleep(3000);
      await js(quiet);
      if (step.fresh) { await send("Page.reload"); await sleep(3500); }
    } else if (step.seed) {
      const s = step.seed;
      if (s.events) {   // first: toggling an event writes the whole saved store, which the lines below then extend
        await js(`document.querySelector('.nav-btn[data-nav="feed"]').click()`); await sleep(3500);
        await js(`[...document.querySelectorAll("#feed-list .event-card")].slice(0, ${s.events}).forEach(c => window.SignalEvents.toggle(c.dataset.event))`);
        await sleep(300);
      }
      await js(`(async () => {
        const t = Date.now();
        const arts = (await window.SignalArticles.all()).filter(a => !a.topic).slice(0, ${s.articles || 0});
        const vids = (await window.SignalVideos.all()).filter(v => v.youtube).slice(0, ${s.videos || 0});
        const had = JSON.parse(localStorage.getItem("signal.saved.v1") || "{}");
        localStorage.setItem("signal.saved.v1", JSON.stringify({ ...had, articles: arts.map((a, i) => ({ id: window.SignalIds.article(a), t: t - i * 1000 })), videos: vids.map((v, i) => ({ id: window.SignalIds.video(v), t: t - i * 1000 })), hidden: had.hidden || [], events: had.events || [] }));
        localStorage.setItem("signal.vguides.v1", ${JSON.stringify(JSON.stringify(s.vguides || []))});
        return 1; })()`);
      for (const item of s.later || []) { await js(later(item)); await sleep(150); }
      await send("Page.reload"); await sleep(4000);
    } else if (step.post) { await js(later(step.post)); }
    else if (step.nav) { await js(`document.querySelector('.nav-btn[data-nav="${step.nav}"]').click()`); }
    else if (step.click) { await js(`document.querySelector(${JSON.stringify(step.click)}).click()`); }
    else if (step.js) { await js(step.js); }
    else if (step.wait) { await sleep(step.wait); }
    else if (step.shot) {
      const r = await send("Page.captureScreenshot", { format: "jpeg", quality: 92 });
      const file = join(frames, `${step.shot}.jpg`);
      writeFileSync(file, Buffer.from(r.result.data, "base64"));
      console.log(`  shot ${step.shot}`);
    }
  }
}

// ---------- the board: grey, phones 500 px wide, a desktop picture 1500 px wide, numbered captions ----------
const PW = 500, PH = Math.round(PW * 1688 / 780), GAP = 70, PAD = 90, DW = 1500;
const NUM = "①②③④⑤⑥⑦⑧";
function boardHtml(board, frames, lang) {
  const zh = lang === "zh";
  const font = zh ? `"PingFang SC","IBM Plex Sans",sans-serif` : `"IBM Plex Sans","Helvetica Neue","PingFang SC",sans-serif`;
  const width = PAD * 2 + Math.max(...board.rows.map(row => row.reduce((w, it) => w + (it.startsWith("static:") ? DW : PW), 0) + GAP * (row.length - 1)));
  let n = 0;
  const rows = board.rows.map(row => `<div class="row">${row.map(it => {
    const isStatic = it.startsWith("static:");
    const src = isStatic ? join(HERE, "static", it.slice(7)) : join(frames, `${it}.jpg`);
    return `<figure class="${isStatic ? "d" : "p"}"><img src="file://${src}"><figcaption><span class="n">${NUM[n++]}</span>${board.caps[lang][it] || ""}</figcaption></figure>`;
  }).join("")}</div>`).join("");
  return { width, html: `<!doctype html><meta charset="utf-8"><style>
    html,body{margin:0;background:#EEEFF2}
    .b{width:${width}px;box-sizing:border-box;padding:${PAD}px ${PAD}px ${PAD - 30}px}
    .row{display:flex;gap:${GAP}px;justify-content:center;align-items:flex-start}
    .row+.row{margin-top:80px}
    figure{margin:0}
    .p{width:${PW}px} .p img{width:${PW}px;height:${PH}px;object-fit:cover;object-position:top;border-radius:46px}
    .d{width:${DW}px} .d img{width:${DW}px;border-radius:22px}
    img{display:block;outline:2px solid #D6D7DC;outline-offset:-2px;box-shadow:0 14px 40px rgba(60,62,75,.22)}
    figcaption{margin:50px -32px 0;text-align:center;font:400 34px/1.5 ${font};color:#3C3C43;word-break:keep-all;text-wrap:balance}
    .n{color:#6A3DFF;margin-right:.3em}
  </style><div class="b">${rows}</div>` };
}
async function render(name, board, frames, lang) {
  const { width, html } = boardHtml(board, frames, lang);
  const page = join(frames, `board.${lang}.html`);
  writeFileSync(page, html);
  await send("Emulation.setDeviceMetricsOverride", { width, height: 4000, deviceScaleFactor: 1, mobile: false });
  await send("Page.navigate", { url: `file://${page}` });
  await sleep(1500);
  const h = await js(`Math.ceil(document.querySelector(".b").getBoundingClientRect().height)`);
  const r = await send("Page.captureScreenshot", { format: "jpeg", quality: 82, clip: { x: 0, y: 0, width, height: h, scale: 1 } });
  const bytes = Buffer.from(r.result.data, "base64");
  const file = `${name}-${createHash("sha1").update(bytes).digest("hex").slice(0, 8)}.${lang}.jpg`;
  // The old pictures of this board go; the READMEs point at the new one (a new name, so GitHub shows it at once).
  const old = new RegExp(`^${name}(?:-v\\d+|-[0-9a-f]{8})?\\.${lang}\\.jpg$`);
  for (const f of readdirSync(OUT)) if (old.test(f) && f !== file) unlinkSync(join(OUT, f));
  writeFileSync(join(OUT, file), bytes);
  for (const readme of ["README.md", "README.en.md"]) {
    const p = join(ROOT, readme);
    if (!existsSync(p)) continue;
    const s = readFileSync(p, "utf8");
    const t = s.replace(new RegExp(`assets/screenshots/${name}(?:-v\\d+|-[0-9a-f]{8})?\\.${lang}\\.jpg`, "g"), `assets/screenshots/${file}`);
    if (t !== s) writeFileSync(p, t);
  }
  console.log(`  ${file} (${width}x${h})`);
}

try {
  for (const name of names) {
    console.log(name);
    const frames = mkdtempSync(join(tmpdir(), `${name}-`));
    await runScript(config[name], frames);
    for (const lang of ["zh", "en"]) await render(name, config[name], frames, lang);
  }
} finally {
  ws.close(); chrome.kill(); server.close();
}
