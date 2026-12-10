#!/usr/bin/env node
// Step 1 of docs/daily-routine.md: list candidate articles from scripts/daily/sources.json.
// Feeds and the Anthropic list pages: items published within the window (default 48 hours).
// Links already in data/videos.published.json or content/daily/*.md are left out.
// Usage: node scripts/daily/collect.mjs [--hours 48] [--json]
// Exit code 1 if any source could not be read (the run must say so in its report).

import { readFileSync, readdirSync } from "node:fs";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const args = process.argv.slice(2);
const hours = Number(args[args.indexOf("--hours") + 1]) || 48;
const asJson = args.includes("--json");
const since = Date.now() - hours * 3600e3;

const sources = JSON.parse(readFileSync(join(root, "scripts/daily/sources.json"), "utf8"));
const norm = (u) => u.replace(/[?#].*$/, "").replace(/\/+$/, "").toLowerCase();
let known = readFileSync(join(root, "data/videos.published.json"), "utf8");
for (const f of readdirSync(join(root, "content/daily"))) {
  if (f.endsWith(".md")) known += readFileSync(join(root, "content/daily", f), "utf8");
}
const knownUrls = new Set((known.match(/https?:\/\/[^\s"')\]<>]+/g) || []).map(norm));

const decode = (s) => s
  .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
  .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
  .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(n)).replace(/&amp;/g, "&").trim();
const tag = (block, names) => {
  for (const n of names) {
    const m = block.match(new RegExp(`<${n}(?:\\s[^>]*)?>([\\s\\S]*?)</${n}>`, "i"));
    if (m && decode(m[1])) return decode(m[1]);
  }
  return "";
};
const link = (block) => {
  const alt = block.match(/<link\b[^>]*rel=["']alternate["'][^>]*href=["']([^"']+)["']/i)
    || block.match(/<link\b[^>]*href=["']([^"']+)["'][^>]*rel=["']alternate["']/i)
    || block.match(/<link\b(?![^>]*rel=)[^>]*href=["']([^"']+)["']/i);
  return alt ? decode(alt[1]) : tag(block, ["link", "guid"]);
};

// curl, as the routine doc says: it behaves the same locally and in the cloud sandbox.
const run = promisify(execFile);
async function get(url, tries = 2) {
  try {
    const { stdout } = await run("curl", ["-sSL", "--compressed", "--fail", "-m", "40", "-A", "Mozilla/5.0", url], { maxBuffer: 32 << 20 });
    return stdout;
  } catch (e) {
    if (tries > 1) return get(url, tries - 1);
    throw new Error((e.stderr || e.message).trim().split("\n").pop());
  }
}

const out = [];
const problems = [];

for (const f of sources.feeds || []) {
  try {
    const xml = await get(f.url);
    const blocks = xml.match(/<(item|entry)\b[\s\S]*?<\/\1>/gi) || [];
    if (!blocks.length) throw new Error("no items in feed");
    let undated = 0;
    for (const b of blocks) {
      const when = Date.parse(tag(b, ["pubDate", "published", "dc:date", "updated"]));
      if (Number.isNaN(when)) { undated++; continue; }
      if (when < since) continue;
      const url = link(b);
      if (!url || knownUrls.has(norm(url))) continue;
      out.push({ source: f.name, date: new Date(when).toISOString().slice(0, 10), title: tag(b, ["title"]), url });
    }
    if (undated) problems.push(`${f.name}: ${undated} item(s) without a readable date`);
  } catch (e) {
    problems.push(`${f.name}: ${e.message}`);
  }
}

// List pages carry no reliable date next to each link, so each linked page is opened (first 20,
// newest first on these pages) and dated from its own metadata or first written date.
// Links without a date (category pages) are left out.
const MONTHS = "Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec";
const pageDate = (html) => {
  const meta = html.match(/"datePublished"\s*:\s*"([^"]+)"/) || html.match(/article:published_time["'][^>]*content=["']([^"']+)/);
  if (meta && !Number.isNaN(Date.parse(meta[1]))) return Date.parse(meta[1]);
  const d = html.replace(/<[^>]+>/g, " ").match(new RegExp(`\\b(${MONTHS})[a-z]* \\d{1,2}, \\d{4}`));
  return d ? Date.parse(d[0]) : NaN;
};
for (const p of sources.pages || []) {
  try {
    const html = await get(p.url);
    const base = new URL(p.url);
    const links = new Map();
    const re = /<a\b[^>]*href=["']([^"'#?]+)["'][^>]*>([\s\S]*?)<\/a>/gi;
    let m;
    while ((m = re.exec(html))) {
      const url = new URL(decode(m[1]), base).href.replace(/\/+$/, "");
      const prefix = p.links || p.url.replace(/\/+$/, "") + "/"; // "links": where the page's articles live, if elsewhere
      if (!url.startsWith(prefix) || links.has(url)) continue;
      links.set(url, decode(m[2].replace(/<[^>]+>/g, " ")).replace(/\s+/g, " "));
    }
    if (!links.size) throw new Error("no article links found");
    for (const [url, text] of [...links].slice(0, 20)) {
      if (knownUrls.has(norm(url))) continue;
      let page;
      try { page = await get(url); } catch { continue; }
      const when = pageDate(page);
      if (Number.isNaN(when) || when < since - 24 * 3600e3) continue; // page dates have no time of day
      const title = decode((page.match(/<meta[^>]*property=["']og:title["'][^>]*content=["']([^"']+)/i) || [, text])[1]);
      out.push({ source: p.name, date: new Date(when).toISOString().slice(0, 10), title: title.slice(0, 160), url });
    }
  } catch (e) {
    problems.push(`${p.name}: ${e.message}`);
  }
}

if (asJson) {
  console.log(JSON.stringify({ hours, candidates: out, problems }, null, 2));
} else {
  console.log(`Candidates from the last ${hours} hours (${out.length}):`);
  for (const c of out) console.log(`- [${c.source}] ${c.date} | ${c.title} | ${c.url}`);
  if (problems.length) console.log(`\nProblems:\n${problems.map((p) => `- ${p}`).join("\n")}`);
}
process.exit(problems.some((p) => !p.includes("without a readable date")) ? 1 : 0);
