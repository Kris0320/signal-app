// 存到 Signal (owner's decision, 2026-12-06; docs/plan-save-sync.md).
//
// Sends links to Signal's api/saved.js, which keeps them in 稍后看 on all the owner's devices (owner, 2026-12-06: saving
// only, with the title; the guide is made in Signal when the owner asks):
// - every article newly added to Chrome's reading list (on any device: Chrome syncs the list to this computer);
//   what was in the list before the extension was installed is left alone;
// - the current page, when the toolbar button is pressed.
// The owner's read key is entered on the options page and kept only in this extension's local storage.
// The extension reads the reading list; it never marks, changes or removes entries.

const DEFAULT_BASE = "https://signal.wuqihang.com";
const get = keys => chrome.storage.local.get(keys);
const set = obj => chrome.storage.local.set(obj);

async function settings() {
  const s = await get(["key", "base", "watch", "since", "seen", "queue", "pausedUntil"]);
  return {
    key: s.key || "", base: (s.base || DEFAULT_BASE).replace(/\/+$/, ""), watch: s.watch !== false,
    since: s.since || Date.now(), seen: s.seen || [], queue: s.queue || [], pausedUntil: s.pausedUntil || 0,
  };
}

function badge(text, color = "#6A3DFF", ms = 4000) {
  chrome.action.setBadgeBackgroundColor({ color });
  chrome.action.setBadgeText({ text });
  if (ms) setTimeout(() => chrome.action.setBadgeText({ text: "" }), ms);
}

// The first run starts from now: older reading-list entries are not analysed.
chrome.runtime.onInstalled.addListener(async ({ reason }) => {
  if (reason === "install") {
    const all = await chrome.readingList.query({});
    await set({ since: Date.now(), seen: all.map(e => e.url).slice(-1000) });
    chrome.runtime.openOptionsPage();
  }
  chrome.alarms.create("reconcile", { periodInMinutes: 15 });
});
chrome.runtime.onStartup.addListener(() => { chrome.alarms.create("reconcile", { periodInMinutes: 15 }); reconcile(); });
chrome.alarms.onAlarm.addListener(a => { if (a.name === "reconcile") reconcile(); });

chrome.readingList.onEntryAdded.addListener(entry => enqueue(entry.url, "reading-list", false, entry.title));
chrome.action.onClicked.addListener(tab => { if (tab?.url) enqueue(tab.url, "button", true, tab.title); });

// Entries that arrived while Chrome was closed or the worker was asleep.
async function reconcile() {
  const s = await settings();
  if (!s.watch) return;
  const entries = await chrome.readingList.query({});
  const seen = new Set(s.seen), queued = new Set(s.queue.map(q => q.url));
  for (const e of entries) if (e.creationTime >= s.since && !seen.has(e.url) && !queued.has(e.url)) await enqueue(e.url, "reading-list", false, e.title);
  run();
}

async function enqueue(url, source, now = false, title = "") {
  if (!/^https?:\/\//.test(url)) { if (source === "button") badge("×", "#B3261E"); return; }
  const s = await settings();
  if (source === "reading-list" && !s.watch) return;
  if (s.queue.some(q => q.url === url)) return;
  await set({ queue: [...s.queue, { url, source, title: String(title || "").slice(0, 200), tries: 0 }] });
  if (now) badge("…", "#6A3DFF", 0);
  run();
}

let running = false;
async function run() {
  if (running) return;
  running = true;
  try {
    for (;;) {
      const s = await settings();
      const job = s.queue[0];
      if (!job) break;
      if (!s.key) { badge("!", "#B3261E", 0); break; }   // no key yet: the options page asks for it
      if (Date.now() < s.pausedUntil) break;
      let r = null;
      try {
        r = await fetch(`${s.base}/api/saved`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-Signal-Key": s.key },
          body: JSON.stringify({ url: job.url, source: job.source, title: job.title || "" }),
        });
      } catch { /* offline: try again later */ }
      const rest = (await settings()).queue.filter(q => q.url !== job.url);
      if (r && r.status === 403) { badge("!", "#B3261E", 0); break; }   // wrong key: keep the queue
      if (r && r.status === 429) { await set({ pausedUntil: Date.now() + 6 * 3600e3 }); break; }   // today's limit (200 saves)
      // Network or server trouble (not an article that cannot be read, which the server records as 502): up to
      // three tries, on later runs; then it is given up.
      const trouble = !r || (r.status >= 500 && r.status !== 502);
      if (trouble && job.tries < 2) {
        await set({ queue: [...rest, { ...job, tries: job.tries + 1 }] });
        break;
      }
      // Saved (or a link the server refuses, e.g. not a public page).
      const seen = [...(await settings()).seen, job.url].slice(-1000);
      await set({ queue: rest, seen });
      if (job.source === "button") badge(r?.ok ? "✓" : "×", r?.ok ? "#1E8E3E" : "#B3261E");
    }
  } finally {
    running = false;
  }
}

// The options page asks to test the key.
chrome.runtime.onMessage.addListener((msg, _, reply) => {
  if (msg?.type === "test") {
    settings().then(s => fetch(`${s.base}/api/saved`, { headers: { "X-Signal-Key": s.key } }))
      .then(r => reply({ status: r.status })).catch(() => reply({ status: 0 }));
    return true;
  }
  if (msg?.type === "run") { badge(""); run(); }
});
