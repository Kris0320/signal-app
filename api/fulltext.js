// Full text for the owner's private reading drawer (owner's decision, 2026-12-02).
//
// When the owner opens an article in Signal, this fetches the original page live, extracts the body with
// Readability and returns it. Nothing is stored: no copy goes into the repo, and the response is not cached by
// any shared cache. Only someone with the read key (env SIGNAL_READ_KEY) gets a response, and only for article
// URLs that are on a published card, so it cannot be used as an open proxy.
//
// GET /api/fulltext?url=<article url>   header: X-Signal-Key: <key>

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

function keyOk(given) {
  const want = process.env.SIGNAL_READ_KEY || "";
  if (!want || typeof given !== "string") return false;
  const a = Buffer.from(given), b = Buffer.from(want);
  return a.length === b.length && timingSafeEqual(a, b);
}

const send = (res, status, body) => {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "private, no-store");
  res.end(JSON.stringify(body));
};

export default async function handler(req, res) {
  if (!process.env.SIGNAL_READ_KEY) return send(res, 503, { error: "not configured" });
  if (!keyOk(req.headers["x-signal-key"])) return send(res, 401, { error: "bad key" });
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
    html: article.content,
  });
}
