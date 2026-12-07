// Videos · 最新 (owner, 2026-12-07): the latest videos from the owner-approved first-hand AI channels
// (scripts/videos/feed-channels.json), so the Videos tab opens on something new at once. Read from YouTube's public
// channel feeds (no key, no account): only each video's id, title, channel and date, never the video itself; the
// page plays it with YouTube's own player. Shared caches keep the answer for half an hour.
//
// GET /api/feed -> { made, videos: [{ id, title, channel, group, published }] }

import { readFileSync } from "node:fs";
import path from "node:path";

const DAYS = 21;    // how far back
const MAX = 60;     // how many at most
const PER = 8;     // at most this many from one channel, so a busy one does not fill the list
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
    return { id: tag(e, "yt:videoId"), title: unxml(tag(e, "title")), published: tag(e, "published"), link };
  }).filter(v => v.id && !/\/shorts\//.test(v.link) && (ch.filter !== "ai" || AI.test(v.title)))
    .map(({ id, title, published }) => ({ id, title, published, channel: ch.name, group: ch.group }));
}

async function fetchFeed(ch) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 6000);
  try {
    const r = await fetch(`https://www.youtube.com/feeds/videos.xml?channel_id=${ch.channel_id}`, { signal: ctl.signal });
    return r.ok ? parseFeed(await r.text(), ch) : [];
  } catch { return []; }   // one slow or missing channel never holds up the rest
  finally { clearTimeout(timer); }
}

export async function latest(get = fetchFeed) {
  const since = Date.now() - DAYS * 864e5;
  const all = (await Promise.all(list().map(get))).flat()
    .filter(v => Date.parse(v.published) >= since)
    .sort((a, b) => Date.parse(b.published) - Date.parse(a.published));
  const seen = {};
  return all.filter(v => (seen[v.channel] = (seen[v.channel] || 0) + 1) <= PER).slice(0, MAX);
}

export default async function handler(req, res) {
  const videos = await latest();
  res.statusCode = videos.length ? 200 : 502;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", videos.length ? "public, s-maxage=1800, stale-while-revalidate=86400" : "no-store");
  res.end(JSON.stringify({ made: new Date().toISOString(), videos }));
}
