// Listening with a natural voice (owner's choice, 2026-12-03): Google Cloud Text-to-Speech, Chirp 3 HD voices.
//
// The page never sends text to speak. It names a published article, what to read and which passage:
//   GET /api/tts?url=<article url>&kind=zh&k=<n>    passage n of our Chinese guide (summary + section guide).
//                                                    Our own text: anyone may listen, and the CDN keeps the audio.
//   GET /api/tts?url=<article url>&kind=en&k=<n>    passage n of the English original: the same text the
//                                                    reading drawer shows (the whole text, readsAll in
//                                                    lib/article.js). A daily limit per address without a key.
//                                                    Never cached or stored.
//   GET /api/tts?url=<video address>&kind=zh&k=<n> passage n of a published video's Chinese guide (summary + 分段导读),
//                                                    for when its video cannot play (owner, 2026-12-04). Cached as above.
//   GET /api/tts?url=<video address>&kind=en&k=<n> quote n of the short English quotes the video's card shows (听原话).
//   GET /api/tts?probe=1                             { ready } — whether a voice key is set up.
//   GET /api/tts?voices=cmn-CN                       the Chirp 3 HD voice names for a language.
// The server rebuilds the passage itself (lib/article.js), so this cannot be used to voice arbitrary text, and the
// cost is bounded by the published cards. Pasted articles (own=1): the guide only with our server's signature on
// each passage (POST { text, sig }), the original rebuilt from its address; a daily limit per address. Env: GOOGLE_TTS_KEY (an API key restricted to the Text-to-Speech API);
// optional GOOGLE_TTS_VOICE_ZH / GOOGLE_TTS_VOICE_EN to change voices.

import { redis, REDIS_URL, REDIS_TOKEN } from "../lib/redis.js";
import { topicSource, published, publishedVideo, videoGuidePassages, videoQuotePassages, access, readsAll, extract, excerpt, guidePassages, originalPassages, publicUrl, dailyLimit, voiceSigOk } from "../lib/article.js";

const VOICES = {
  zh: { languageCode: "cmn-CN", name: process.env.GOOGLE_TTS_VOICE_ZH || "cmn-CN-Chirp3-HD-Aoede" },
  en: { languageCode: "en-US", name: process.env.GOOGLE_TTS_VOICE_EN || "en-US-Chirp3-HD-Aoede" },
};
// A video's quotes (听原话) are read by a male voice, distinct from the narrator who reads guides (owner, 2026-12-04:
// the speakers in the videos so far are men, and the quotes read like someone else speaking). It is a reading voice,
// not an imitation of the person quoted.
const QUOTE_VOICE = { languageCode: "en-US", name: process.env.GOOGLE_TTS_VOICE_QUOTES || "en-US-Chirp3-HD-Charon" };
const MAX_BYTES = 4000;  // the API takes up to 5000 bytes of text per request

const json = (res, status, body) => {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "private, no-store");
  res.end(JSON.stringify(body));
};

// The original's passages (whole text or opening), kept briefly in this function's memory so one article is not
// fetched once per passage.
const recent = new Map();  // url + part -> { at, passages }
async function originalOf(url, full) {
  const id = `${full ? "full" : "opening"} ${url}`;
  const hit = recent.get(id);
  if (hit && Date.now() - hit.at < 10 * 60e3) return hit.passages;
  const article = await extract(url);
  if (article.error) return article;
  const passages = originalPassages(article.title, full ? article.html : excerpt(article.html));
  recent.set(id, { at: Date.now(), passages });
  if (recent.size > 40) recent.delete(recent.keys().next().value);
  return passages;
}

// The voice refuses very long sentences, and Chinese clauses joined by "；" or "：" count as one. For the audio only
// (the page's text is unchanged), end those clauses with a full stop, and break a still-long sentence at a comma.
const MAX_SENTENCE = { zh: 60, en: 280 };
function speakable(text, kind) {
  let t = kind === "zh" ? text.replace(/[；：]/g, "。") : text.replace(/;\s+/g, ". ");
  const end = kind === "zh" ? /(?<=[。！？])/ : /(?<=[.!?])\s+/;
  const comma = kind === "zh" ? "，" : ", ";
  return t.split(end).map(sentence => {
    let out = "", rest = sentence;
    while (rest.length > MAX_SENTENCE[kind]) {
      const cut = rest.lastIndexOf(comma, MAX_SENTENCE[kind]);
      if (cut <= 0) break;
      out += rest.slice(0, cut) + (kind === "zh" ? "。" : ". ");
      rest = rest.slice(cut + comma.length);
    }
    return out + rest;
  }).join(kind === "zh" ? "" : " ");
}

// Long passages go to the API in sentence-sized parts; MP3 frames simply join.
function parts(text) {
  const out = [];
  let buf = "";
  for (const s of text.split(/(?<=[。！？；.!?;])\s*/)) {
    if (buf && Buffer.byteLength(buf + s) > MAX_BYTES) { out.push(buf); buf = ""; }
    buf += (buf ? " " : "") + s;
  }
  if (buf.trim()) out.push(buf);
  return out;
}

async function synthesize(text, kind, voice = VOICES[kind]) {
  const audio = [];
  for (const part of parts(speakable(text, kind))) {
    const r = await fetch(`https://texttospeech.googleapis.com/v1/text:synthesize?key=${encodeURIComponent(process.env.GOOGLE_TTS_KEY)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ input: { text: part }, voice, audioConfig: { audioEncoding: "MP3" } }),
      signal: AbortSignal.timeout(20000),
    });
    if (!r.ok) {
      const detail = await r.json().then(j => j.error?.message).catch(() => "");
      throw new Error(`voice service answered ${r.status}${detail ? `: ${detail}` : ""}`);
    }
    const { audioContent } = await r.json();
    audio.push(Buffer.from(audioContent, "base64"));
  }
  return Buffer.concat(audio);
}

// A video of the daily stream (api/daily.js): its write-up, in the shape of a published video's guide.
async function dailyVideo(url) {
  const id = (url.match(/^https:\/\/www\.youtube\.com\/watch\?v=([\w-]{11})$/) || [])[1];
  if (!id || !REDIS_URL || !REDIS_TOKEN) return null;
  try {
    const d = JSON.parse(await redis(["GET", `vd1:${id}`]));
    return d && { summary: [{ text: d.lead }], segments: d.sections };
  } catch { return null; }
}

const overLimit = dailyLimit("voice", 400);   // passages a visitor may have voiced per day: pasted articles and English originals

export default async function handler(req, res) {
  const q = new URL(req.url, "http://x").searchParams;
  if (q.get("probe")) return json(res, 200, { ready: !!process.env.GOOGLE_TTS_KEY });
  // The Chirp 3 HD voices available for a language, to choose GOOGLE_TTS_VOICE_ZH / _EN. Names only.
  if (q.get("voices") && process.env.GOOGLE_TTS_KEY) {
    const lang = q.get("voices").replace(/[^A-Za-z-]/g, "");
    const r = await fetch(`https://texttospeech.googleapis.com/v1/voices?languageCode=${lang}&key=${encodeURIComponent(process.env.GOOGLE_TTS_KEY)}`);
    const j = await r.json().catch(() => ({}));
    return json(res, r.ok ? 200 : 502, { voices: (j.voices || []).map(v => v.name).filter(n => /Chirp3-HD/.test(n)), error: j.error?.message });
  }
  if (!process.env.GOOGLE_TTS_KEY) return json(res, 503, { error: "not configured" });
  const url = q.get("url") || "", kind = q.get("kind"), k = Number(q.get("k"));
  // A topic card's source (data/topics.published.json, "drawer": true) is voiced like a published article's original;
  // its guide is the topic's, which this server does not voice.
  const card = published(url) || (kind === "en" ? topicSource(url) : null), video = card ? null : publishedVideo(url) || (kind === "zh" ? await dailyVideo(url) : null);
  if (!VOICES[kind] || !Number.isInteger(k) || k < 0) return json(res, 404, { error: "no such passage" });
  let passages, text;
  if (video) {   // a published video: its Chinese guide, or (en) the short quotes its card shows
    text = kind === "zh" ? videoGuidePassages(video)[k] : videoQuotePassages(video)[k]?.text;
  } else if (card) {
    if (kind === "zh") passages = guidePassages(card);
    else {
      const given = req.headers["x-signal-key"];
      if (access(given) !== "full" && overLimit(req)) return json(res, 429, { error: "today's listening limit" });
      passages = await originalOf(url, readsAll(url, given));
      if (passages.error) return json(res, passages.status || 502, { error: passages.error });
    }
    text = passages[k];
  } else {
    // A pasted article (owner, 2026-12-03). Its guide is text our server wrote, read only with our signature on it
    // (POST { text, sig }); its original is rebuilt here from the address, as the reading drawer shows it in reader
    // mode. A daily limit per address bounds the cost.
    if (q.get("own") !== "1") return json(res, 404, { error: "no such passage" });
    if (overLimit(req)) return json(res, 429, { error: "today's listening limit" });
    if (kind === "zh") {
      let body = req.body;
      if (typeof body === "string") { try { body = JSON.parse(body); } catch { body = {}; } }
      if (!body?.text || String(body.text).length > 1500 || !voiceSigOk(body.text, body.sig)) return json(res, 403, { error: "unsigned text" });
      text = String(body.text);
    } else {
      if (!(await publicUrl(url))) return json(res, 404, { error: "no such passage" });
      passages = await originalOf(url, true);
      if (passages.error) return json(res, passages.status || 502, { error: passages.error });
      text = passages[k];
    }
  }
  if (!text) return json(res, 404, { error: "no such passage" });

  try {
    const audio = await synthesize(text, kind, video && kind === "en" ? QUOTE_VOICE : VOICES[kind]);
    res.statusCode = 200;
    res.setHeader("Content-Type", "audio/mpeg");
    res.setHeader("Content-Length", audio.length);
    // The guide is our own text: let the CDN keep it (the page adds a hash of the text to the URL, so an edited
    // guide gets new audio). The original is never kept.
    res.setHeader("Cache-Control", (kind === "zh" && card) || video ? "public, max-age=86400, s-maxage=31536000, immutable" : "private, no-store");
    res.end(audio);
  } catch (e) {
    json(res, 502, { error: String(e.message || e) });
  }
}
