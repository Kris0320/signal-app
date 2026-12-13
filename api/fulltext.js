// Reading drawer: an article's body, fetched live when it is opened (owner's decision, 2026-12-02).
//
// Everyone gets an excerpt (the opening, about 500 words) with a link to continue on the original site. The full
// body needs a key: the owner's (env SIGNAL_READ_KEY) or a guest key for interviewers (env SIGNAL_GUEST_KEYS,
// "key:YYYY-MM-DD,key2:YYYY-MM-DD", each valid through that day, Beijing time). Nothing is stored: no copy goes
// into the repo and responses are not cached by shared caches. Only article URLs on a published card are served,
// so this cannot be used as an open proxy.
//
// Trial (owner, 2026-12-13): with SIGNAL_OPEN_READING=1 on the server, visitors get the whole text too. Off by default.
//
// Sources of a published topic card (data/topics.published.json, "drawer": true) are served the same way.
//
// GET /api/fulltext?url=<article url>   optional header: X-Signal-Key: <key>

import { readable, access, extract, excerpt, publicUrl, dailyLimit } from "../lib/article.js";

const send = (res, status, body) => {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "private, no-store");
  res.end(JSON.stringify(body));
};

// Articles a reader pasted (api/analyze.js) are read in reader mode (owner's decision, 2026-12-03): the reader brought
// the article to read it themselves, like a browser's reader view or a read-later app, so they get the whole text.
// Only public pages (no login, no paywall bypass), nothing stored, no shareable address, a daily limit per address.
// Published cards keep the excerpt rule for visitors: those Signal picks and shows to everyone.
const overLimit = dailyLimit("reader", 40);

export default async function handler(req, res) {
  const key = access(req.headers["x-signal-key"]);
  const q = new URL(req.url, "http://x").searchParams;
  const url = q.get("url") || "";
  const own = !readable(url);
  if (own) {
    if (q.get("own") !== "1" || !(await publicUrl(url))) return send(res, 404, { error: "not a published article" });
    if (key !== "full" && overLimit(req)) return send(res, 429, { error: "today's reading limit" });
  }
  const article = await extract(url);
  if (article.error) return send(res, article.status, { error: article.error });
  const full = own || key === "full" || process.env.SIGNAL_OPEN_READING === "1";
  send(res, 200, {
    url,
    title: article.title,
    byline: article.byline,
    site: article.site,
    access: full ? "full" : "excerpt",
    key,  // "full", "none", "bad" or "expired", so the page can tell a guest their link has run out
    html: full ? article.html : excerpt(article.html),
  });
}
