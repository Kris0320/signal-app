// Shared by api/fulltext.js (the reading drawer) and api/tts.js (listening). Not an endpoint itself.
//
// - published(url): the published article card for a URL, or null. Only these URLs are ever fetched.
// - access(key): "full" for the owner's or a valid guest key, else "none", "bad" or "expired".
// - extract(url): the original page's title and body (Readability), fetched live; nothing is stored.
// - excerpt(html): the opening, about 500 words.
// - guidePassages(card) / originalPassages(title, html): what listening reads, passage by passage, split exactly as
//   articles.js splits it on the page, so passage k on the server is passage k on screen.

import { readFileSync } from "node:fs";
import path from "node:path";
import { timingSafeEqual, createHmac } from "node:crypto";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { parseHTML } from "linkedom";
import { Readability } from "@mozilla/readability";

let cards = null;
export function published(url) {
  if (!cards) {
    const data = JSON.parse(readFileSync(path.join(process.cwd(), "data/videos.published.json"), "utf8"));
    cards = new Map((data.videos || []).filter(v => v.kind === "article" && v.url).map(v => [v.url, v]));
  }
  return cards.get(url) || null;
}

// A source of a published topic card (data/topics.published.json) that may open in the reading drawer, or null. The
// drawer and bilingual reading treat it like a published article card (the opening for visitors, the whole text with
// a key); listening does not use it.
let topicSources = null;
export function topicSource(url) {
  if (!topicSources) {
    let data = {};
    try { data = JSON.parse(readFileSync(path.join(process.cwd(), "data/topics.published.json"), "utf8")); } catch {}
    topicSources = new Map((data.topics || []).flatMap(t => (t.sources || []).filter(s => s.drawer && s.url)
      .map(s => [s.url, { kind: "article", url: s.url, title: s.title, publisher: s.publisher, topic: t.id }])));
  }
  return topicSources.get(url) || null;
}
export const readable = url => published(url) || topicSource(url);

// A published video, named by its address on YouTube (https://www.youtube.com/watch?v=<id>) or Bilibili
// (https://www.bilibili.com/video/<bvid>). Only its guide is ever voiced (api/tts.js): our own text.
let videoCards = null;
export const videoUrl = v => (v.youtube ? `https://www.youtube.com/watch?v=${v.youtube}` : v.bvid ? `https://www.bilibili.com/video/${v.bvid}` : "");
export function publishedVideo(url) {
  if (!videoCards) {
    const data = JSON.parse(readFileSync(path.join(process.cwd(), "data/videos.published.json"), "utf8"));
    videoCards = new Map((data.videos || []).filter(v => v.kind !== "article" && videoUrl(v)).map(v => [videoUrl(v), v]));
  }
  return videoCards.get(url) || null;
}

const same = (a, b) => {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};
export function access(given) {
  if (typeof given !== "string" || !given) return "none";
  if (process.env.SIGNAL_READ_KEY && same(given, process.env.SIGNAL_READ_KEY)) return "full";
  const today = new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);  // Beijing date
  for (const entry of (process.env.SIGNAL_GUEST_KEYS || "").split(",")) {
    const [k, until] = entry.trim().split(":");
    if (k && same(given, k)) return until && today > until ? "expired" : "full";
  }
  return "bad";
}

// Open reading (owner, 2026-12-13): everyone may read the whole text of a published card's article, hear it and switch
// on the translation. SIGNAL_OPEN_READING=0 on the server takes everyone without a key back to the opening; a site
// whose author asks for it goes into EXCERPT_ONLY (host names, such as "example.com") and stays at the opening.
const EXCERPT_ONLY = [];
export function readsAll(url, given) {
  if (access(given) === "full") return true;
  if (process.env.SIGNAL_OPEN_READING === "0") return false;
  const host = new URL(url).hostname;
  return !EXCERPT_ONLY.some(h => host === h || host.endsWith(`.${h}`));
}

// The page's own publish date (owner, 2026-12-08: a pasted BBC story from yesterday came back as "2023-10-01", a date
// the model made up). Read from the page's metadata: article:published_time and similar meta tags, JSON-LD
// datePublished, then a <time datetime>. YYYY-MM-DD, or "" when the page does not say.
export function pageDate(document) {
  const ymd = v => { const m = String(v || "").match(/(\d{4})-(\d{2})-(\d{2})/); return m ? `${m[1]}-${m[2]}-${m[3]}` : ""; };
  const metas = ["article:published_time", "og:published_time", "datePublished", "date", "pubdate", "publish-date", "parsely-pub-date", "sailthru.date", "dc.date", "DC.date.issued"];
  for (const k of metas) {
    const el = document.querySelector(`meta[property="${k}"], meta[name="${k}"], meta[itemprop="${k}"]`);
    const d = ymd(el?.getAttribute("content"));
    if (d) return d;
  }
  for (const s of document.querySelectorAll('script[type="application/ld+json"]')) {
    try {
      const walk = o => {
        if (!o || typeof o !== "object") return "";
        if (Array.isArray(o)) { for (const x of o) { const d = walk(x); if (d) return d; } return ""; }
        if (o.datePublished) return ymd(o.datePublished);
        return walk(o["@graph"]) || walk(o.mainEntity);
      };
      const d = walk(JSON.parse(s.textContent));
      if (d) return d;
    } catch { /* not JSON: skip */ }
  }
  return ymd(document.querySelector("article time[datetime], time[datetime]")?.getAttribute("datetime"));
}

// Where a site's own page marks the article, that part is used (2026-12-13) instead of Readability's guess alone.
// On Hugging Face it took long readers' comments for the post (the Swarms post opened on a stranger's comment), so it
// is given only the post. On Latent Space and OpenAI it also left out paragraphs, quotes and footnotes inside the
// article, so there the marked part is taken whole, without the page's furniture (the drawer keeps only plain text
// tags anyway). A page that has changed and lacks the mark is read as before.
const only = (document, sel) => { const post = document.querySelector(sel); if (post) document.body.innerHTML = post.outerHTML; };
const WHOLE = { "latent.space": ".article-prose", "openai.com": "main article" };
function wholePost(document, host) {
  const post = WHOLE[host] && document.querySelector(WHOLE[host])?.cloneNode(true);
  if (!post) return "";
  const notes = document.querySelector("li[id^='citation-bottom']")?.closest("ol");
  if (notes && !post.querySelector("li[id^='citation-bottom']")) post.append(notes.cloneNode(true));
  for (const el of post.querySelectorAll("script, style, svg, button, nav, form, iframe, noscript, template, video, audio, .sr-only")) el.remove();
  // The title and date above the text (the drawer shows its own), and the sign-up box and links to other posts below it.
  post.querySelector("h1")?.remove();
  for (const el of [...post.querySelectorAll("p, time, span")]) if (/^[A-Z][a-z]+ \d{1,2}, 20\d\d$/.test(el.textContent.trim())) el.remove();
  for (const h of [...post.querySelectorAll("h2, h3, p")]) {
    const label = h.textContent.trim();
    if (!/^(Keep reading|Join the new era of work)$/.test(label)) continue;
    let box = h;
    while (box.parentElement && box.parentElement !== post && box.parentElement.textContent.trim().startsWith(label)) box = box.parentElement;
    box.remove();
  }
  return post.innerHTML;
}

// What the drawer leaves out (DROP in articles.js) goes here too. Left in, the words inside an audio player ("Your
// browser does not support…") counted as a passage here but not on screen, and every later translation and reading
// highlight was one passage off (2026-12-13, CellGemma).
const CONTROLS = "script, style, iframe, object, embed, form, input, button, select, textarea, svg, noscript, template, link, meta, video, audio, canvas";
function withoutControls(html) {
  const { document } = parseHTML(`<div id="x">${html || ""}</div>`), x = document.getElementById("x");
  x.querySelectorAll(CONTROLS).forEach(el => el.remove());
  return x.innerHTML;
}

export async function extract(url) {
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
    if (!r.ok) return { status: 502, error: `source answered ${r.status}` };
    html = await r.text();
  } catch {
    return { status: 502, error: "source unreachable" };
  }
  const { document } = parseHTML(html);
  const published = pageDate(document);   // before Readability, which changes the document
  // Lazy-loaded images keep their address in data-src; give them a real src before extraction.
  for (const img of document.querySelectorAll("img[data-src]:not([src]), img[data-src][src^='data:']")) {
    img.setAttribute("src", img.getAttribute("data-src"));
  }
  const host = new URL(url).hostname.replace(/^www\./, ""), whole = wholePost(document, host);
  if (host === "huggingface.co") only(document, ".blog-content");
  const article = new Readability(document, { keepClasses: false }).parse();
  if (article && whole) article.content = whole;
  if (article) article.content = withoutControls(article.content);
  const bodyText = (article?.content || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  if (bodyText.length < 200) return { status: 422, error: "no readable body" };  // a verification page or a stub
  return {
    title: article.title || "",
    byline: article.byline || "",
    site: article.siteName || new URL(url).hostname.replace(/^www\./, ""),
    html: article.content,
    published,
  };
}

// The opening of the body: whole top-level blocks until about 500 words (a CJK character counts as half a word).
const EXCERPT_WORDS = 500;
export function excerpt(html) {
  const { document } = parseHTML(`<div id="x">${html}</div>`);
  const count = t => (t.match(/[A-Za-z0-9'’-]+/g) || []).length + (t.match(/[㐀-鿿]/g) || []).length / 2;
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

// Same as articles.js guidePassages / originalPassages.
const strip = t => String(t || "").replace(/\{[at]:[^}]*\}/g, "").replace(/（§?[^）]*）\s*$/, "").replace(/\*\*/g, "").replace(/\s+/g, " ").trim();
const CJK = /[㐀-鿿]/;
export function guidePassages(a) {
  const out = [];
  const sum = (a.summary || []).map(x => x.text).join("");
  if (sum) out.push(sum);
  if (a.sections?.length) a.sections.forEach((s, k) => out.push(`${CJK.test(s.h) ? s.h : `第 ${k + 1} 节`}：${strip(s.text)}`));
  else (a.content || []).filter(e => typeof e === "string").forEach(e => out.push(strip(e)));
  return out.filter(Boolean);
}
// A video's guide as it is read aloud (videos.js builds the same list): the summary, then one passage per segment
// (segment guide, 分段导读), or the content entries when it has no segments.
export function videoGuidePassages(v) {
  const out = [];
  const sum = (v.summary || []).map(x => x.text).join("");
  if (sum) out.push(strip(sum));
  if (v.segments?.length) v.segments.forEach(s => out.push(`${strip(s.h)}：${strip(s.text)}`));
  else (v.content || []).filter(e => typeof e === "string").forEach(e => out.push(strip(e)));
  return out.filter(Boolean);
}
// A video's key quotes as they are read aloud (videos.js builds the same list): the original words inside 「」 of each
// quote on the card, in the order they are said. Only the short quotes the card already shows, never a transcript.
export function videoQuotePassages(v) {
  return (v.quotes || []).map(q => {
    const m = String(q).match(/「([^」]+)」/), t = String(q).match(/\{t:(\d+)\}/);
    return m ? { text: m[1].trim(), t: t ? Number(t[1]) : null } : null;
  }).filter(Boolean).sort((a, b) => (a.t ?? 1e9) - (b.t ?? 1e9));
}
// Many pages start their body with the title again; the drawer shows the title once (owner, 2026-12-06), so a first
// heading that repeats it is dropped, here and in articles.js alike, so passage k stays passage k.
export const sameTitle = (a, b) => {
  const n = s => String(s || "").replace(/[\u2010-\u2015\u2212]/g, "-").replace(/\s+/g, " ").trim().toLowerCase();
  return !!n(a) && n(a) === n(b);
};
export function originalPassages(title, html) {
  const { document } = parseHTML(`<div id="x">${html}</div>`);
  const els = [...document.getElementById("x").querySelectorAll("h1, h2, h3, h4, h5, h6, p, li, blockquote, figcaption")]
    .filter(el => !((el.tagName === "LI" || el.tagName === "BLOCKQUOTE") && el.querySelector("p")))  // as li:not(:has(p))
    .filter(el => (el.textContent || "").trim());
  if (els[0] && /^H[1-4]$/.test(els[0].tagName) && sameTitle(els[0].textContent, title)) els.shift();
  const blocks = els.map(el => (el.textContent || "").replace(/\s+/g, " ").trim()).filter(Boolean);
  return [title, ...blocks].filter(Boolean);
}

// Only public web addresses: no local or private networks (used for articles a reader pastes).
const PRIVATE = [/^127\./, /^10\./, /^192\.168\./, /^172\.(1[6-9]|2\d|3[01])\./, /^169\.254\./, /^0\./, /^::1$/, /^f[cd]/i, /^fe80/i];
export async function publicUrl(raw) {
  let u;
  try { u = new URL(String(raw || "").trim()); } catch { return null; }
  if (!/^https?:$/.test(u.protocol) || u.username || u.password) return null;
  if (/^(localhost|.*\.local|.*\.internal)$/i.test(u.hostname)) return null;
  try {
    const addrs = isIP(u.hostname) ? [{ address: u.hostname }] : await lookup(u.hostname, { all: true });
    if (!addrs.length || addrs.some(a => PRIVATE.some(p => p.test(a.address)))) return null;
  } catch { return null; }
  return u;
}

// A light daily limit per address, kept in this server instance's memory only (nothing stored). Instances restart
// often, so it is a brake, not a wall.
export function dailyLimit(name, max) {
  const seen = new Map();   // "date|address" -> count
  return req => {
    const ip = String(req.headers["x-forwarded-for"] || req.socket?.remoteAddress || "").split(",")[0].trim() || "?";
    const day = new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
    const k = `${day}|${ip}`;
    const n = (seen.get(k) || 0) + 1;
    seen.set(k, n);
    if (seen.size > 5000) for (const key of seen.keys()) if (!key.startsWith(day)) seen.delete(key);
    return n > max;
  };
}

// Zhipu's free models, tried in order (owner, 2026-12-05: glm-4-flash-250414 answered 1305 "too busy" for hours).
// When one is overloaded (429) or not open to this account (400), the next is tried. The newer ones can think before
// answering; a card or a translation does not need that, so it is switched off for them. ZHIPU_MODEL, if set, goes
// first.
export const ZHIPU_MODELS = [...new Set([process.env.ZHIPU_MODEL, "glm-4-flash-250414", "glm-4.7-flash", "glm-4.5-flash", "glm-4-flash"].filter(Boolean))];
export const zhipuThinks = model => /^glm-(4\.[5-9]|[5-9])/i.test(model);

// A signature on text our own server wrote (a pasted article's guide), so the voice will read it and nothing else.
export function voiceSig(text) {
  const key = process.env.GOOGLE_TTS_KEY || "";
  return key ? createHmac("sha256", `signal-voice|${key}`).update(String(text)).digest("hex").slice(0, 32) : "";
}
export const voiceSigOk = (text, sig) => !!sig && same(String(sig), voiceSig(text));
