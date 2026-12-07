/* Signal · saved items, shared by every tab.
 *
 * One list per kind (events, articles, videos), kept in this browser's localStorage, so nothing needs an account.
 * Clearing browser data or switching phones loses it; syncing comes with accounts, later.
 * Loaded before script.js, articles.js, videos.js and saved.js; each of them reads and toggles through this.
 */
window.SignalStore = (() => {
  "use strict";
  const KEY = "signal.saved.v1";
  const KINDS = ["events", "articles", "videos", "hidden"];  // hidden: "不感兴趣", ids like "article:<id>"
  let state;
  try { state = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { state = {}; }
  for (const k of KINDS) state[k] = Array.isArray(state[k]) ? state[k] : [];

  const subs = new Set();
  const persist = () => {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* private mode: keep in memory only */ }
    subs.forEach(fn => { try { fn(); } catch (e) { console.error(e); } });
  };

  return {
    has: (kind, id) => state[kind].some(x => x.id === id),
    /** One entry ({id, t, meta?}), or undefined. */
    get: (kind, id) => state[kind].find(x => x.id === id),
    /** Newest first: [{id, t}] */
    list: kind => [...state[kind]].sort((a, b) => b.t - a.t),
    /** Returns true when the item is now saved. */
    // meta: what is needed to show an item that is not in the site's own data (a 最新 video: title, channel, date).
    toggle(kind, id, meta) {
      const i = state[kind].findIndex(x => x.id === id);
      if (i >= 0) state[kind].splice(i, 1);
      else state[kind].push(meta ? { id, t: Date.now(), meta } : { id, t: Date.now() });
      persist();
      return i < 0;
    },
    subscribe: fn => subs.add(fn),
  };
})();

/* Stable ids for content items (the data files have no id field). */
window.SignalIds = {
  article: a => a.url || a.embed || `title:${a.title}`,
  video: v => (v.youtube ? `yt:${v.youtube}` : v.bvid ? `bv:${v.bvid}` : `title:${v.title}`),
};
