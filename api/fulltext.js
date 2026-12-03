// Reading drawer: an article's body, fetched live when it is opened (owner's decision, 2026-12-02).
//
// Everyone gets an excerpt (the opening, about 500 words) with a link to continue on the original site. The full
// body needs a key: the owner's (env SIGNAL_READ_KEY) or a guest key for interviewers (env SIGNAL_GUEST_KEYS,
// "key:YYYY-MM-DD,key2:YYYY-MM-DD", each valid through that day, Beijing time). Nothing is stored: no copy goes
// into the repo and responses are not cached by shared caches. Only article URLs on a published card are served,
// so this cannot be used as an open proxy.
//
// GET /api/fulltext?url=<article url>   optional header: X-Signal-Key: <key>

import { published, access, extract, excerpt } from "../lib/article.js";

const send = (res, status, body) => {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "private, no-store");
  res.end(JSON.stringify(body));
};

export default async function handler(req, res) {
  const key = access(req.headers["x-signal-key"]);
  const url = new URL(req.url, "http://x").searchParams.get("url") || "";
  if (!published(url)) return send(res, 404, { error: "not a published article" });
  const article = await extract(url);
  if (article.error) return send(res, article.status, { error: article.error });
  send(res, 200, {
    url,
    title: article.title,
    byline: article.byline,
    site: article.site,
    access: key === "full" ? "full" : "excerpt",
    key,  // "full", "none", "bad" or "expired", so the page can tell a guest their link has run out
    html: key === "full" ? article.html : excerpt(article.html),
  });
}
