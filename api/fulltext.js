// Reading drawer: an article's body, fetched live when it is opened (owner's decision, 2026-12-02).
//
// Everyone gets an excerpt (the opening, about 500 words) with a link to continue on the original site. The full
// body needs a key: the owner's (env SIGNAL_READ_KEY) or a guest key for interviewers (env SIGNAL_GUEST_KEYS,
// "key:YYYY-MM-DD,key2:YYYY-MM-DD", each valid through that day, Beijing time). Nothing is stored: no copy goes
// into the repo and responses are not cached by shared caches. Only article URLs on a published card are served,
// so this cannot be used as an open proxy.
//
// GET /api/fulltext?url=<article url>   optional header: X-Signal-Key: <key>

import { readFileSync } from "node:fs";
import path from "node:path";
import { timingSafeEqual } from "node:crypto";
import { parseHTML } from "linkedom";
import { Readability } from "@mozilla/readability";

let allowed = null;
function allowedUrls() {
  if (!allowed) {
    const data = JSON.parse(readFileSync(path.join(process.cwd(), "data/videos.published.json"), "utf8"));
    allowed = new Set((data.videos || []).filter(v => v.kind === "article" && v.url).map(v => v.url));
  }
  return allowed;
}

const same = (a, b) => {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};
// "full" for a valid key, else why not: "none", "bad" or "expired".
function access(given) {
  if (typeof given !== "string" || !given) return "none";
  if (process.env.SIGNAL_READ_KEY && same(given, process.env.SIGNAL_READ_KEY)) return "full";
  const today = new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);  // Beijing date
  for (const entry of (process.env.SIGNAL_GUEST_KEYS || "").split(",")) {
    const [k, until] = entry.trim().split(":");
    if (k && same(given, k)) return until && today > until ? "expired" : "full";
  }
  return "bad";
}

// The opening of the body: whole top-level blocks until about 500 words (a CJK character counts as half a word).
const EXCERPT_WORDS = 500;
function excerpt(html) {
  const { document } = parseHTML(`<div id="x">${html}</div>`);
  const count = t => (t.match(/[A-Za-z0-9'’-]+/g) || []).length + (t.match(/[\u3400-\u9fff]/g) || []).length / 2;
  const out = [];
  let words = 0, done = false;
  // Walk the blocks in order; a block too big to take whole (a wrapper) is opened and walked in turn.
  const walk = parent => {
    for (const el of [...parent.children]) {
      if (done) return;
      const n = count(el.textContent || "");
      if (words + n <= EXCERPT_WORDS * 1.3) { out.push(el.outerHTML); words += n; }
      else if (el.children.length) walk(el);
      else { if (!words) out.push(el.outerHTML); done = true; }
      if (words >= EXCERPT_WORDS) done = true;
    }
  };
  walk(document.getElementById("x"));
  return out.join("\n");
}

const send = (res, status, body) => {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "private, no-store");
  res.end(JSON.stringify(body));
};

export default async function handler(req, res) {
  const key = access(req.headers["x-signal-key"]);
  const url = new URL(req.url, "http://x").searchParams.get("url") || "";
  if (!allowedUrls().has(url)) return send(res, 404, { error: "not a published article" });

  let html;
  try {
    const r = await fetch(url, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36",
        "Accept": "text/html,application/xhtml+xml",
        "Accept-Language": "en,zh;q=0.8",
      },
      redirect: "follow",
      signal: AbortSignal.timeout(12000),
    });
    if (!r.ok) return send(res, 502, { error: `source answered ${r.status}` });
    html = await r.text();
  } catch (e) {
    return send(res, 502, { error: "source unreachable" });
  }

  const { document } = parseHTML(html);
  // Lazy-loaded images keep their address in data-src; give them a real src before extraction.
  for (const img of document.querySelectorAll("img[data-src]:not([src]), img[data-src][src^='data:']")) {
    img.setAttribute("src", img.getAttribute("data-src"));
  }
  const article = new Readability(document, { keepClasses: false }).parse();
  const bodyText = (article?.content || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  if (bodyText.length < 200) {  // a verification page or a stub (WeChat often answers servers this way)
    return send(res, 422, { error: "no readable body" });
  }
  send(res, 200, {
    url,
    title: article.title || "",
    byline: article.byline || "",
    site: article.siteName || new URL(url).hostname.replace(/^www\./, ""),
    access: key === "full" ? "full" : "excerpt",
    key,  // "full", "none", "bad" or "expired", so the page can tell a guest their link has run out
    html: key === "full" ? article.content : excerpt(article.content),
  });
}
