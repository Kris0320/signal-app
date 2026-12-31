// Videos · 最新 (owner, 2026-12-07): the latest videos from the owner-approved first-hand AI channels
// (scripts/videos/feed-channels.json), so the Videos tab opens on something new at once. Read from YouTube's public
// channel feeds (no key, no account): only each video's id, title, channel and date, never the video itself; the
// page plays it with YouTube's own player. Shared caches keep the answer for half an hour.
//
// GET /api/feed -> { made, videos: [{ id, title, channel, group, published }] }

import { readFileSync } from "node:fs";
import path from "node:path";
import { redis, REDIS_URL, REDIS_TOKEN } from "../lib/redis.js";

const DAYS = 21;    // how far back
const MAX = 60;     // how many at most
const PER = 8;     // at most this many from one channel, so a busy one does not fill the list
const FEED_KEY = "feed:ch:v1";
// Mixed channels (marked "filter": "ai"): keep a video only when its title is about AI.
const AI = /\bAI\b|A\.I\.|artificial intelligence|\bLLMs?\b|\bGPT|OpenAI|Anthropic|Claude|Gemini|DeepMind|Llama|Nvidia|chips?\b|data cent(er|re)s?|\bagents?\b|\bmodels?\b|robot|superintelligen|AGI\b|Copilot|machine learning|neural/i;

let channels = null;
const list = () => (channels ??= JSON.parse(readFileSync(path.join(process.cwd(), "scripts/videos/feed-channels.json"), "utf8")).channels);

const unxml = s => String(s || "").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'");
const tag = (xml, name) => (xml.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`)) || [])[1] || "";

// One channel's feed, parsed: shorts and (for mixed channels) non-AI titles dropped.
export function parseFeed(xml, ch) {
  return [...String(xml).matchAll(/<entry>([\s\S]*?)<\/entry>/g)].map(m => {
    const e = m[1];
    const link = (e.match(/<link rel="alternate" href="([^"]+)"/) || [])[1] || "";
    return { id: tag(e, "yt:videoId"), title: unxml(tag(e, "title")), published: tag(e, "published"), link, desc: unxml(tag(e, "media:description")).slice(0, 500) };
  }).filter(v => v.id && !/\/shorts\//.test(v.link) && (ch.filter !== "ai" || AI.test(v.title)))
    .map(({ id, title, published, desc }) => ({ id, title, published, channel: ch.name, group: ch.group, desc }));   // desc: only for the daily pick (api/daily.js)
}

async function fetchOnce(ch) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 6000);
  try {
    const r = await fetch(`https://www.youtube.com/feeds/videos.xml?channel_id=${ch.channel_id}`, {
      signal: ctl.signal,
      headers: { "User-Agent": "Mozilla/5.0 (compatible; Signal/1.0)", Accept: "application/atom+xml, application/xml, text/xml" },
    });
    return r.ok ? parseFeed(await r.text(), ch) : null;
  } catch { return null; }   // one slow or missing channel never holds up the rest
  finally { clearTimeout(timer); }
}

async function fetchFeed(ch) {
  const first = await fetchOnce(ch);
  if (first !== null) return first;
  await new Promise(r => setTimeout(r, 300));
  return fetchOnce(ch);
}

function merge(items) {
  const since = Date.now() - DAYS * 864e5;
  const all = items.filter(v => Date.parse(v.published) >= since)
    .sort((a, b) => Date.parse(b.published) - Date.parse(a.published));
  const seen = {};
  return all.filter(v => (seen[v.channel] = (seen[v.channel] || 0) + 1) <= PER).slice(0, MAX);
}

export async function latest(get = fetchFeed, { cached = false } = {}) {
  const chs = list();
  const useStore = get === fetchFeed && !!(REDIS_URL && REDIS_TOKEN);
  const readStore = async () => {
    if (!useStore) return null;
    try { const raw = await redis(["GET", FEED_KEY]); return raw ? JSON.parse(raw) : null; }
    catch { return null; }
  };
  if (cached && useStore) {
    const saved = await readStore();
    if (saved) return merge(chs.flatMap(ch => saved[ch.channel_id] || []));
  }
  const [saved, got] = await Promise.all([readStore(), Promise.all(chs.map(get))]);
  const next = {};
  let anyLive = false;
  for (let i = 0; i < chs.length; i++) {
    const cid = chs[i].channel_id;
    if (Array.isArray(got[i])) { next[cid] = got[i]; anyLive = true; }
    else if (saved?.[cid]) next[cid] = saved[cid];
  }
  if (useStore && anyLive) {
    try { await redis(["SET", FEED_KEY, JSON.stringify(next), "EX", 7 * 86400]); } catch {}
  }
  return merge(Object.values(next).flat());
}

export default async function handler(req, res) {
  const videos = (await latest()).map(({ desc, ...v }) => v);
  const channels = new Set(videos.map(v => v.channel)).size;
  res.statusCode = videos.length ? 200 : 502;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  // Never lock an incomplete cold-start response into the 30-minute CDN cache.
  const cache = !videos.length ? "no-store" : channels < 5 ? "public, s-maxage=15, stale-while-revalidate=60" : "public, s-maxage=1800, stale-while-revalidate=86400";
  res.setHeader("Cache-Control", cache);
  res.end(JSON.stringify({ made: new Date().toISOString(), videos }));
}
