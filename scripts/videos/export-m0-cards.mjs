// Export the hand-made M0 video cards, M0.6 YouTube cards and M0.7 English samples into the feed's data format, for local development only.
//
// Reads the private, git-ignored material in research/m0-cards/, m0.6-youtube/ and m0.7-english/ (the M0.5 Chinese
// articles in m0-articles/ are no longer exported),
// and writes
// data/videos.local.json (one list; the page shows videos and articles in two tabs),
// which is also git-ignored. Never commit the output: it quotes real creators and is not reviewed.
// The format is described in docs/plan-videos-tab.md §5; data/videos.sample.json is a public example.
//
// Usage: node scripts/videos/export-m0-cards.mjs [card numbers...]   (default: all cards)

import { readFileSync, writeFileSync, existsSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const CARDS_DIR = path.join(ROOT, "research/m0-cards");
const YOUTUBE = path.join(ROOT, "research/m0.6-youtube/cards.md");
const ENGLISH = path.join(ROOT, "research/m0.7-english/cards.md");
// Daily cards (PRD v1.2): tracked in the repo, one file per day (content/daily/YYYY-MM-DD.md), written by the
// scheduled daily run (docs/daily-routine.md). Card text only; source texts are never committed.
const DAILY_DIR = path.join(ROOT, "content/daily");  // English post, blog and podcast for the Articles tab
const FORMATS = { "帖子": "post", "博客": "blog", "长文": "blog", "播客": "podcast" };
const OUT = path.join(ROOT, "data/videos.local.json");
// Published copy, tracked in git and served on the public site (owner's decision, 2026-12-02). Same content as the
// local export, so the public site matches the local preview. Transcripts, article copies and review logs stay in
// research/ and are never published.
const PUBLISHED = path.join(ROOT, "data/videos.published.json");

const SECTIONS = {
  "基本信息": "info", "类型": "type", "提到的工具": "tools", "提到的工具和概念": "tools",
  "具体内容": "content", "关键原话": "quotes", "推广信息": "promotion", "出处": "provenance", "适合谁": "audience",
  "导读": "summary", "注意": "note", "形式": "form", "全文翻译": "translation", "分节导读": "sections", "分段导读": "segments", "名词解释": "terms", "领域": "domains",  // article cards keep the guide summary and notes inside the card
};
const PROVENANCE = ["给了可查的出处", "提到了但查不到", "没给出处", "不适用"];
// Domains (owner, 2026-12-11): what an item is about, one or two per card, for the list's filter. Fixed list; a
// description, never a verdict. Keep in step with api/analyze.js and scripts/daily/check-card.mjs.
const DOMAINS = ["模型研究", "AI 编程与智能体", "产品与设计", "硬件与算力", "机器人", "商业与行业", "政策与安全"];
const NO_ADS = /无广|不含任何商业推广|无任何商业推广|不是广告|没有对任何一方的商业偏好/;

// Bilibili and YouTube timestamp links become {t:seconds}; the "原视频" link is dropped; [corrections] and **bold** stay.
const inline = s => s
  .replace(/\s*·?\s*\[原视频\]\(https:\/\/www\.(bilibili\.com\/video\/BV\w+|youtube\.com\/watch\?v=[\w-]+)\)/g, "")
  .replace(/\[(\d\d):(\d\d)\]\(https:\/\/www\.bilibili\.com\/video\/BV\w+\?t=(\d+)\)/g, "{t:$3}")
  .replace(/\(?\[(\d+):(\d\d)\]\(https:\/\/www\.youtube\.com\/watch\?v=[\w-]+&t=(\d+)s\)\)?/g, "{t:$3}")
  .trim();

const seconds = t => t.split(":").map(Number).reduce((a, n) => a * 60 + n, 0);  // m:ss or h:mm:ss
const views = s => { const m = s.match(/([\d.]+)\s*(万)?\s*播放/); return m ? Math.round(parseFloat(m[1]) * (m[2] ? 10000 : 1)) : null; };

function tableRows(rows) {
  // A small table (e.g. numbers and who said them) becomes one entry per row: first cell, other cells in brackets.
  const cells = rows.filter(r => !/^\|[\s\-|]+\|$/.test(r)).map(r => r.trim().replace(/^\||\|$/g, "").split("|").map(c => inline(c.trim())));
  const [head, ...body] = cells;
  return body.map(r => {
    const times = r.filter(c => /^(\{t:\d+\}[–、\s]*)+$/.test(c));
    const rest = r.map((c, i) => [head[i], c]).filter(([, c]) => !times.includes(c));
    const [first, ...others] = rest;
    return `${first[1]}${others.length ? `（${others.map(([h, c]) => `${h}：${c}`).join("；")}）` : ""} ${times.join(" ")}`.trim();
  });
}

function parseCard(part) {
  const id = part.match(/^## (D\d{8}-\d+|[AYE]?\d+)\./)[1];  // "3" Bilibili, "A2" article, "Y1" YouTube, "E1" sample, "D20261203-1" daily
  const n = /^\d+$/.test(id) ? Number(id) : id;
  const title = part.split("\n", 1)[0].replace(/^## (?:D\d{8}-\d+|[AYE]?\d+)\.\s*/, "");
  const body = part.split("\n").slice(1).join("\n").split("\n---")[0];
  const card = { n, title, fields: {}, notes: [] };
  let cur = null, table = [];
  const push = entry => (card.fields[cur] = card.fields[cur] || []).push(entry);
  const flushTable = () => { if (table.length) { tableRows(table).forEach(push); table = []; } };

  for (const raw of body.split("\n")) {
    const line = raw.trimEnd();
    const note = line.match(/^\*\*(注意：[^*]*)\*\*/);  // a trailing "见审核记录" pointer is private and dropped
    if (note) { flushTable(); card.notes.push(note[1]); continue; }
    const head = line.match(/^\*\*([^*]+)\*\*(（[^）]*）)?(：(.*))?$/);
    if (head && SECTIONS[head[1]]) {
      flushTable(); cur = SECTIONS[head[1]];
      if (head[4]) push(cur === "info" ? head[4] : { p: inline(head[4]) });
      continue;
    }
    if (!cur || !line.trim() || line.startsWith("> ")) { flushTable(); continue; }  // "> " is the fixed >12-month notice, computed at display
    if (line.startsWith("|")) { table.push(line); continue; }
    flushTable();
    const item = line.match(/^(?:-|\d+\.)\s+(.*)/);
    push(item ? inline(item[1]) : { p: inline(line) });
  }
  flushTable();
  return card;
}

function summaries() {
  // Timestamped summaries (written for the prototype) win; plain ones are the fallback.
  const out = {};
  const plain = path.join(CARDS_DIR, "summaries.md");
  if (existsSync(plain)) for (const part of readFileSync(plain, "utf8").split(/\n(?=## \d+\. )/).slice(1)) {
    const n = Number(part.match(/^## (\d+)\./)[1]);
    const text = part.split("\n").slice(2).filter(l => l.trim() && !l.startsWith("---")).join("");
    out[n] = text.split(/(?<=。)/).filter(Boolean).map(t => ({ text: t.trim(), t: [] }));
  }
  const ts = path.join(CARDS_DIR, "summaries-ts.md");
  if (existsSync(ts)) for (const part of readFileSync(ts, "utf8").split(/\n(?=## \d+\.)/).slice(1)) {
    const n = Number(part.match(/^## (\d+)\./)[1]);
    out[n] = part.split("\n").filter(l => l.startsWith("- ")).map(l => {
      const t = [...l.matchAll(/\?t=(\d+)\)/g)].map(m => Number(m[1]));
      return { text: l.slice(2).replace(/\s*\[\d\d:\d\d\]\([^)]+\)/g, "").trim(), t };
    });
  }
  return out;
}

// Term explanations (owner, 2026-12-11): background the reader may lack, written by AI, not from the source;
// the page marks each term where the card uses it and shows the explanation apart from the evidence.
const termsOf = (f, text) => (f.terms ? { terms: f.terms.map(text).map(e => {
  const i = e.indexOf("：");
  return i > 0 ? { term: e.slice(0, i).trim(), explain: e.slice(i + 1).trim() } : null;
}).filter(Boolean) } : {});

function toVideo(card, sums) {
  const f = card.fields;
  const info = (f.info || [""])[0];
  const [publisher, duration, date, viewText] = info.split(/\s*·\s*/);
  const youtube = (info.match(/youtube\.com\/watch\?v=([\w-]+)/) || [])[1] || null;
  const bvid = youtube ? null : (readFileSync(path.join(CARDS_DIR, "cards.md"), "utf8").split(/\n(?=## \d+\. )/)
    .find(p => p.startsWith(`## ${card.n}.`)).match(/video\/(BV\w+)/) || [])[1] || null;
  const text = e => (typeof e === "string" ? e : e.p);
  const prov = (f.provenance || []).map(text);
  const value = PROVENANCE.find(v => (prov[0] || "").startsWith(v)) || null;
  return {
    bvid,
    ...(youtube ? { youtube } : {}),
    title: card.title,
    publisher,
    duration_s: duration ? seconds(duration) : null,
    published: (date || "").slice(0, 10),
    views: views(viewText || ""),
    summary: f.summary  // YouTube cards keep the guide summary in the card
      ? f.summary.map(text).map(s => ({ text: s.replace(/\s*\{t:\d+\}/g, "").trim(), t: [...s.matchAll(/\{t:(\d+)\}/g)].map(m => Number(m[1])) }))
      : sums[card.n] || [],
    type: text((f.type || [""])[0]),
    // Segment guide: the video's chapters (the creator's own, when the description lists them), each with a start
    // time and one or two Chinese sentences in our own words. Facts are grouped under them by their first timestamp.
    ...(f.segments ? { segments: f.segments.map(text).map(e => {
      const m = e.match(/^\{t:(\d+)\}\s*([^：]+)：(.*)$/);
      return m ? { t: Number(m[1]), h: m[2].trim(), text: m[3].trim() } : { t: null, h: "", text: e };
    }) } : {}),
    tools: (f.tools || []).map(text),
    content: (f.content || []).map(e => (typeof e === "string" ? e : { p: e.p })),
    quotes: (f.quotes || []).map(text),
    promotion: (f.promotion || []).flatMap(e => {
      const s = text(e);
      return /没有推广信息/.test(s) ? [] : [{ text: s, kind: NO_ADS.test(s) ? "no_ads" : "promo" }];
    }),
    provenance: { value, detail: [prov[0] && value ? prov[0].slice(value.length).replace(/^[。：:\s]+/, "") : prov[0], ...prov.slice(1)].filter(Boolean) },
    audience: (f.audience || []).map(text),
    ...termsOf(f, text),
    notes: [...card.notes, ...(f.note || []).map(text).map(n => `注意：${n}`)],
  };
}

// An article card: {a:phrase} marks stay in the text and become "原文 ↗" links that jump to that sentence (PRD §6.4).
const words = s => { const m = String(s || "").match(/(\d+)\s*词/); return m ? Number(m[1]) : null; };
const DROPPED = new Set();  // cards whose full translation was not allowed (reported by check())

function toArticle(card) {
  const f = card.fields;
  const text = e => (typeof e === "string" ? e : e.p);
  const info = (f.info || [""])[0];
  const [who, platform, date, length] = info.split(/\s*·\s*/);
  const link = label => (info.match(new RegExp(`\\[${label}\\]\\((https?:[^)]+)\\)`)) || [])[1] || null;
  const url = link("原文");
  const format = FORMATS[text((f.form || [""])[0])] || "article";  // M0.5 cards have no 形式 line
  const audio = link("音频");
  const cover = link("封面");  // the page's own share image (og:image), linked, never copied
  const avatar = link("头像");  // a post author's profile picture, as the platform's embed shows it
  const youtube = ((link("原视频") || "").match(/v=([\w-]+)/) || [])[1] || null;
  const prov = (f.provenance || []).map(text);
  const value = PROVENANCE.find(v => (prov[0] || "").startsWith(v)) || null;
  return {
    kind: "article",
    format,
    url,
    ...(format === "post" ? { embed: url } : {}),  // shown with X's official embed
    // Full translation: only for a post of 300 words or fewer, shown next to the embedded original (PRD 6.4).
    ...(format === "post" && f.translation && words(length) != null && words(length) <= 300
      ? { translation: f.translation.map(text) } : (f.translation && DROPPED.add(card.n), {})),
    ...(audio ? { audio, duration_s: /^\d+:\d\d(:\d\d)?$/.test(length || "") ? length.split(":").reduce((a, b) => a * 60 + Number(b), 0) : null } : {}),
    ...(youtube ? { youtube } : {}),
    ...(cover ? { cover } : {}),
    ...(avatar ? { avatar } : {}),
    title: card.title,
    publisher: (who || "").replace(/（[^）]*）$/, ""),  // account name only; a byline is not the publisher
    platform,
    length: (length || "").replace(/^正文/, ""),
    published: (date || "").slice(0, 10),
    summary: (f.summary || []).map(text).map(s => ({
      text: s.replace(/\s*\{[at]:[^}]*\}/g, "").trim(),
      a: [...s.matchAll(/\{a:([^}]*)\}/g)].map(m => m[1]),
      t: [...s.matchAll(/\{t:(\d+)\}/g)].map(m => Number(m[1])),
    })),
    type: text((f.type || [""])[0]),
    ...(f.domains ? { domains: text(f.domains[0]).split(/[、,，]\s*/).map(x => x.trim()).filter(x => DOMAINS.includes(x)).slice(0, 2) } : {}),
    // Section guide: one or two sentences per section of the original, in our own words, each with an anchor.
    ...(f.sections ? { sections: f.sections.map(text).map(e => {
      const i = e.indexOf("：");
      return { h: i > 0 ? e.slice(0, i) : "", text: i > 0 ? e.slice(i + 1) : e };
    }) } : {}),
    tools: (f.tools || []).map(text).flatMap(s => s.split("、")),
    // Term explanations (owner, 2026-12-11): background the reader may lack, written by AI, not from the source;
    // the page marks each term where the card uses it and shows the explanation apart from the evidence.
    ...termsOf(f, text),
    content: (f.content || []).map(e => (typeof e === "string" ? e : { p: e.p })),
    quotes: (f.quotes || []).map(text),
    promotion: (f.promotion || []).flatMap(e => {
      const s = text(e);
      return /没有推广信息/.test(s) ? [] : [{ text: s, kind: NO_ADS.test(s) ? "no_ads" : "promo" }];
    }),
    provenance: { value, detail: [prov[0] && value ? prov[0].slice(value.length).replace(/^[。：:\s]+/, "") : prov[0], ...prov.slice(1)].filter(Boolean) },
    audience: (f.audience || []).map(text),
    notes: (f.note || []).map(text).map(n => `注意：${n}`),
  };
}

function check(v) {
  // Problems worth fixing in the card before it could be published (PRD §6 and §8).
  const warn = [];
  if (v.kind === "article") {
    const missing = ["url", "publisher", "platform", "published", "type"].filter(k => !v[k]);
    if (missing.length) warn.push(`missing ${missing.join(", ")}`);
    if (!v.provenance.value) warn.push("provenance is not one of the four values");
    if (!v.summary.length) warn.push("no summary");
    if (v.format === "post") {  // the post is shown whole above the card; no anchors needed
      if (DROPPED.has(v.n)) warn.push("translation dropped: post is over 300 words or has no word count");
      return warn;
    }
    const mark = v.format === "podcast" ? /\{t:\d+\}/ : /\{a:[^}]+\}/;
    const what = v.format === "podcast" ? "timestamp" : "anchor";
    if (v.summary.length && v.summary.some(s => !(v.format === "podcast" ? s.t : s.a).length)) warn.push(`summary sentences without ${what === "anchor" ? "an" : "a"} ${what}`);
    const facts = [...v.content.map(e => (typeof e === "string" ? e : "")), ...v.quotes].filter(Boolean);
    const loose = facts.filter(s => !mark.test(s));
    if (loose.length) warn.push(`${loose.length} fact(s) without ${what === "anchor" ? "an" : "a"} ${what}`);
    return warn;
  }
  const missing = ["publisher", "duration_s", "published", "type"].filter(k => !v[k]);
  if (missing.length) warn.push(`missing ${missing.join(", ")}`);
  if (!v.provenance.value) warn.push("provenance is not one of the four values");
  if (!v.summary.length) warn.push("no summary");
  else if (v.summary.some(s => !s.t.length)) warn.push("summary sentences without timestamps");
  const facts = [...v.content.map(e => (typeof e === "string" ? e : "")), ...v.quotes].filter(Boolean);
  const untimed = facts.filter(s => !/\{t:\d+\}/.test(s) && !/^(视频|文字稿里)?没有/.test(s));  // "the video has no X" needs no timestamp
  if (untimed.length) warn.push(`${untimed.length} fact(s) without a timestamp`);
  return warn;
}

// Local (research/ present): rebuild everything. Cloud (no research/): keep the published hand-made items as they
// are and rebuild only the daily ones, so a scheduled run never drops what it cannot see.
const LOCAL = !process.env.SIGNAL_CLOUD && existsSync(path.join(CARDS_DIR, "cards.md"));  // SIGNAL_CLOUD=1 to test cloud mode
const md = LOCAL ? readFileSync(path.join(CARDS_DIR, "cards.md"), "utf8") : "";
const daily = existsSync(DAILY_DIR)
  ? readdirSync(DAILY_DIR).filter(f => /^\d{4}-\d{2}-\d{2}\.md$/.test(f)).sort().reverse()  // newest day first
    .flatMap(f => readFileSync(path.join(DAILY_DIR, f), "utf8").split(/\n(?=## D\d{8}-\d+\. )/)
      .filter(p => /^## D\d{8}-\d+\. /.test(p))  // a header line before the first card is optional
      .map(parseCard).map(c => ({ n: c.n, issue: f.slice(0, 10), ...toArticle(c) })))
  : [];
const wanted = process.argv.slice(2).map(Number);
const sums = summaries();
const yts = existsSync(YOUTUBE)  // YouTube first (PRD v1.1), then the Bilibili cards kept for usability tests
  ? readFileSync(YOUTUBE, "utf8").split(/\n(?=## Y\d+\. )/).slice(1).map(parseCard).map(c => ({ n: c.n, ...toVideo(c, sums) }))
    .sort((a, b) => String(b.published).localeCompare(String(a.published)))  // newest picks first (owner, 2026-12-11)
  : [];
const vids = md.split(/\n(?=## \d+\. )/).slice(1).map(parseCard)
  .filter(c => !wanted.length || wanted.includes(c.n))
  .map(c => ({ n: c.n, ...toVideo(c, sums) }));
// The Chinese articles (M0.5, A1 to A3) are no longer published (owner, 2026-12-06): Signal is English first-hand
// content with a Chinese guide, and the usability test does not use them. Their cards stay in research/m0-articles/.
const isChineseArticle = v => /^A\d+$/.test(String(v.n));
const engl = existsSync(ENGLISH)  // English first in the Articles tab (PRD v1.1); the Chinese ones stay for usability tests
  ? readFileSync(ENGLISH, "utf8").split(/\n(?=## E\d+\. )/).slice(1).map(parseCard).map(c => ({ n: c.n, ...toArticle(c) }))
  : [];
const prev = existsSync(PUBLISHED) ? JSON.parse(readFileSync(PUBLISHED, "utf8")).videos || [] : [];
const keep = prev.filter(v => !String(v.n).startsWith("D"));
const videos = LOCAL
  ? [...yts, ...vids, ...daily, ...engl]  // articles are told apart by kind: "article"; daily ones first
  : [...keep.filter(v => v.kind !== "article"), ...daily, ...keep.filter(v => v.kind === "article" && !isChineseArticle(v))];

for (const v of videos) {
  const w = check(v);
  console.log(`card ${String(v.n).padStart(2)}  ${w.length ? "warn: " + w.join("; ") : "ok"}`);
}
const doc = JSON.stringify({
  format: "signal-videos/1", sample: false,
  note: "Evidence cards: hand-made ones exported from research/ (M0 to M0.7) and daily ones from content/daily/ (written by the scheduled run). Published without human review on the owner's decision (2026-12-02); AI-judged fields (type, provenance, audience) are marked on the page.",
  week: "M0", videos,
}, null, 2) + "\n";
if (LOCAL) writeFileSync(OUT, doc);
writeFileSync(PUBLISHED, doc);
console.log(LOCAL
  ? `wrote ${path.relative(ROOT, OUT)} and ${path.relative(ROOT, PUBLISHED)} (${yts.length} YouTube + ${vids.length} Bilibili videos, ${daily.length} daily + ${engl.length} English articles)`
  : `cloud mode: kept ${keep.length} published items, ${daily.length} daily articles; wrote ${path.relative(ROOT, PUBLISHED)}`);
