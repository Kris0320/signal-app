// Stored thumbnails of the pictures published cards show (owner's decision, 2026-12-04): on some networks (mainland
// China) the sites' own image hosts take 10+ seconds or never answer, so the page shows a small copy kept on Signal's
// own site first, and the original address only if that copy is missing.
//
// What is kept: only pictures a published card already shows — its share image (cover, the page's og:image), the
// account's picture (avatar) and brand mark, the platform logos named in articles.js, and the marks of a topic card's
// sources. Never pictures from inside an
// article. YouTube videos: the cover and the three preview stills YouTube itself publishes. Article covers are scaled to 1280 px wide, YouTube pictures to 960 px, icons to 192 px, as WebP. A picture no published card uses any more is
// deleted on the next run.
//
//   node scripts/thumbs/build.mjs        (after scripts/videos/export-m0-cards.mjs; needs `npm install` for sharp)
//
// Writes assets/thumbs/<hash>.webp and data/thumbs.json ({ "<original address>": "assets/thumbs/<hash>.webp" }).

import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync, unlinkSync } from "node:fs";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";
import sharp from "sharp";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const outDir = path.join(root, "assets/thumbs");
const manifestPath = path.join(root, "data/thumbs.json");
mkdirSync(outDir, { recursive: true });

// Every picture a published card uses, and how big its copy should be.
const wanted = new Map();   // url -> width
const alts = new Map();     // url -> other addresses to try for the same picture (smaller YouTube stills)
const add = (url, width, others = []) => {
  if (typeof url !== "string" || !/^https?:\/\//.test(url)) return;
  wanted.set(url, Math.max(width, wanted.get(url) || 0));
  if (others.length) alts.set(url, others);
};
const published = JSON.parse(readFileSync(path.join(root, "data/videos.published.json"), "utf8"));
for (const v of published.videos || []) {
  if (v.kind === "article") {
    add(v.cover, 1280);   // an article's cover can lead the list at full width: 1280 px stays sharp on a 3× phone (owner, 2026-12-06)
    add(v.avatar, 192);
    add(v.brand_mark, 192);
  } else if (v.youtube) {
    // A YouTube video's own preview pictures, which YouTube publishes for every video: the cover and three stills
    // from about a quarter, half and three quarters in. Shown as a slideshow when the video cannot play there
    // (owner's decision, 2026-12-04), and as the cover in lists. Never frames taken from the video itself.
    const y = n => `https://i.ytimg.com/vi/${v.youtube}/${n}.jpg`;
    add(y("maxresdefault"), 960, [y("sddefault"), y("hqdefault")]);
    for (const k of [1, 2, 3]) add(y(`maxres${k}`), 960, [y(`sd${k}`), y(`hq${k}`)]);
  }
}
// Topic cards (data/topics.published.json): each source's mark, its publisher's own picture or site icon.
const topicsPath = path.join(root, "data/topics.published.json");
if (existsSync(topicsPath))
  for (const t of JSON.parse(readFileSync(topicsPath, "utf8")).topics || []) for (const s of t.sources || []) add(s.mark, 192);
// The brand marks and platform logos written into articles.js (BRAND_MARKS, LOGOS).
const js = readFileSync(path.join(root, "web/articles.js"), "utf8");
for (const name of ["BRAND_MARKS", "LOGOS"]) {
  const start = js.indexOf(`const ${name} = {`);
  if (start < 0) continue;
  const block = js.slice(start, js.indexOf("};", start));
  for (const m of block.matchAll(/"(https?:\/\/[^"]+)"/g)) add(m[1], 192);
}

// A copy larger than the old 960 px cap gets its own name, so raising a size makes a new copy instead of keeping the old.
const fileFor = (url, width) => `assets/thumbs/${createHash("sha1").update(width > 960 ? `${url}@${width}` : url).digest("hex").slice(0, 16)}.webp`;
const old = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, "utf8")) : {};
const manifest = {};
let made = 0, kept = 0, failed = 0;

async function fetchPicture(url) {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(url, {
        // Some image hosts refuse a request without a page it comes from; the second try names the host's own site.
        headers: { "User-Agent": "Mozilla/5.0 (Signal thumbnails)", Accept: "image/avif,image/webp,image/*,*/*;q=0.8",
          ...(attempt ? { Referer: new URL(url).origin + "/" } : {}) },
        signal: AbortSignal.timeout(30000),
        redirect: "follow",
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return Buffer.from(await res.arrayBuffer());
    } catch (e) {
      if (attempt === 2) return viaCurl(url, e);
      await new Promise(r => setTimeout(r, 2000));
    }
  }
}
// Node's fetch does not use a proxy set in the environment (Node 22 before 22.21); curl does. So when fetch fails,
// curl gets one more try, which is what makes this work on a machine behind a proxy.
function viaCurl(url, why) {
  try {
    return execFileSync("curl", ["-sfL", "--max-time", "40", "-A", "Mozilla/5.0 (Signal thumbnails)", "-e", new URL(url).origin + "/", url],
      { maxBuffer: 50 * 1024 * 1024 });
  } catch { throw why; }
}

for (const [url, width] of wanted) {
  const file = fileFor(url, width);
  if (old[url] === file && existsSync(path.join(root, file))) { manifest[url] = file; kept++; continue; }
  try {
    let input = null, why = null;
    for (const u of [url, ...(alts.get(url) || [])]) {
      try { input = await fetchPicture(u); break; } catch (e) { why = e; }
    }
    if (!input) throw why;
    await sharp(input, { animated: false })
      .rotate()
      .resize({ width, height: width === 192 ? 192 : undefined, fit: width === 192 ? "inside" : "cover", withoutEnlargement: true })
      .webp({ quality: 72, alphaQuality: 90 })
      .toFile(path.join(root, file));
    manifest[url] = file;
    made++;
  } catch (e) {
    failed++;
    console.warn(`skipped ${url.slice(0, 90)}: ${e.message}`);   // the page falls back to the original address
  }
}

// Remove copies no published card uses any more.
const inUse = new Set(Object.values(manifest).map(f => path.basename(f)));
let removed = 0;
for (const f of readdirSync(outDir)) if (f.endsWith(".webp") && !inUse.has(f)) { unlinkSync(path.join(outDir, f)); removed++; }

const sorted = Object.fromEntries(Object.entries(manifest).sort(([a], [b]) => a.localeCompare(b)));
writeFileSync(manifestPath, JSON.stringify(sorted, null, 1) + "\n");
console.log(`thumbnails: ${made} made, ${kept} kept, ${removed} removed, ${failed} skipped`);
