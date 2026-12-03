// Picture relay (owner's decision, 2026-12-03): on some networks one image host is out of reach (a VPN that cannot
// reach Hugging Face's CDN, say) while everything else loads. The page first loads a card's picture straight from
// its site, as always; only when that fails does it ask for the same picture here, and this function fetches it live
// and passes it on. Nothing is stored: no copy in the repo, and shared caches are told not to keep it (only the
// visitor's own browser may, for an hour). Only pictures named on a published card are relayed, so this is not an
// open proxy.
//
// GET /api/img?u=<picture url>

import { readFileSync } from "node:fs";
import path from "node:path";

let allowed = null;
function isPublished(u) {
  if (!allowed) {
    const data = JSON.parse(readFileSync(path.join(process.cwd(), "data/videos.published.json"), "utf8"));
    allowed = new Set((data.videos || []).flatMap(v => [v.cover, v.avatar]).filter(Boolean));
  }
  return allowed.has(u);
}

const MAX = 8 * 1024 * 1024;

export default async function handler(req, res) {
  const u = new URL(req.url, "http://x").searchParams.get("u") || "";
  const fail = (status, why) => { res.statusCode = status; res.setHeader("Cache-Control", "no-store"); res.end(why); };
  if (!isPublished(u)) return fail(404, "not a published picture");
  try {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 8000);
    const r = await fetch(u, { signal: ctl.signal, headers: { "User-Agent": "Mozilla/5.0 (compatible; SignalPreview/1.0)", Accept: "image/*" } });
    clearTimeout(timer);
    const type = r.headers.get("content-type") || "";
    if (!r.ok || !type.startsWith("image/")) return fail(502, "source did not answer with a picture");
    const body = Buffer.from(await r.arrayBuffer());
    if (body.length > MAX) return fail(413, "picture too large");
    res.statusCode = 200;
    res.setHeader("Content-Type", type);
    res.setHeader("Cache-Control", "private, max-age=3600");   // the visitor's browser only; never a shared cache
    res.end(body);
  } catch {
    fail(504, "source unreachable");
  }
}
