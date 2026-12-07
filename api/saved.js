// Saved links, synced across the owner's devices (owner's decision, 2026-12-06; docs/plan-save-sync.md).
//
// The owner adds an article to Chrome's reading list on any device (or presses 存到 Signal in the extension or the
// bookmark, or pastes a link in Signal); it is kept here, so every device with the owner's read key shows it under
// 我的 · 稍后读. Saving does not analyse (owner, 2026-12-06: most saved articles only need keeping): an item is the
// link, its title and site; the owner asks for a guide when they want one, and the card is made by the same rules
// as pasted links (api/analyze.js) and kept with it. A link pasted in the paste panel is analysed at once, as before. Only the owner's key (SIGNAL_READ_KEY)
// is accepted; guest keys and visitors get 403, and their analyses stay on their own device as before.
//
// Stored in Upstash Redis (Vercel Marketplace; env UPSTASH_REDIS_REST_URL / _TOKEN, or KV_REST_API_URL / _TOKEN):
// the link, when it was added and opened, and our own card. Never the article's text. Each item is encrypted
// (AES-256-GCM) with a key derived from the read key, which is not in the database; an item's id is an HMAC of its
// link, so the id does not give the link away. At most 300 items; one not opened for 180 days is deleted; at most 200
// saves and 30 analyses a day.
//
// GET    /api/saved                                   -> { items: [{ id, url, title, site, added, opened, status, error, source, card }] }
// POST   /api/saved { url, title?, source? }          -> { item }   (saves; status "saved")
// POST   /api/saved { url, analyse: true }            -> { item }   (makes the guide; status "done" or "error")
// POST   /api/saved { url, card, source: "paste" }    -> { item }   (keeps a card the paste panel made)
// POST   /api/saved { open: id }             -> { ok }     (opened: keeps it from expiring)
// DELETE /api/saved?id=<id>  or  ?all=1      -> { ok }
// All with header X-Signal-Key: <owner's key>.

import { createCipheriv, createDecipheriv, createHmac, hkdfSync, randomBytes, timingSafeEqual } from "node:crypto";
import { publicUrl } from "../lib/article.js";
import { analyseUrl } from "./analyze.js";

const MAX_ITEMS = 300, KEEP_DAYS = 180, DAILY = 30, DAILY_SAVES = 200, STALE_MS = 10 * 60e3;

const send = (res, status, body) => {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "private, no-store");
  res.end(JSON.stringify(body));
};
const owner = given => {
  const k = process.env.SIGNAL_READ_KEY;
  if (!k || typeof given !== "string" || !given) return false;
  const x = Buffer.from(given), y = Buffer.from(k);
  return x.length === y.length && timingSafeEqual(x, y);
};

// Upstash's REST interface: one command, or several in a pipeline.
// The names depend on the prefix chosen when connecting the database in Vercel (KV_, STORAGE_, UPSTASH_REDIS_, ...):
// the first ..._REST_API_URL / ..._REST_URL with its matching token is used.
const envPair = () => {
  const env = process.env;
  for (const [u, t] of [["UPSTASH_REDIS_REST_URL", "UPSTASH_REDIS_REST_TOKEN"], ["KV_REST_API_URL", "KV_REST_API_TOKEN"]]) if (env[u] && env[t]) return [env[u], env[t]];
  for (const name of Object.keys(env)) {
    const m = name.match(/^(.*)_REST_(API_)?URL$/);
    const token = m && (env[`${m[1]}_REST_${m[2] || ""}TOKEN`]);
    if (m && token && /^https:\/\//.test(env[name])) return [env[name], token];
  }
  return [null, null];
};
const [REDIS_URL, REDIS_TOKEN] = envPair();
async function redis(...commands) {
  const pipe = commands.length > 1;
  const r = await fetch(pipe ? `${REDIS_URL}/pipeline` : REDIS_URL, {
    method: "POST",
    headers: { Authorization: `Bearer ${REDIS_TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify(pipe ? commands : commands[0]),
    signal: AbortSignal.timeout(10000),
  });
  if (!r.ok) throw new Error(`storage ${r.status}`);
  const j = await r.json();
  if (pipe) return j.map(x => { if (x.error) throw new Error(x.error); return x.result; });
  if (j.error) throw new Error(j.error);
  return j.result;
}

// Keys derived from the read key: one to encrypt, one to name items.
const derive = info => Buffer.from(hkdfSync("sha256", process.env.SIGNAL_READ_KEY, "signal-saved-v1", info, 32));
const seal = obj => {
  const iv = randomBytes(12), c = createCipheriv("aes-256-gcm", derive("encrypt"), iv);
  const body = Buffer.concat([c.update(JSON.stringify(obj), "utf8"), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), body]).toString("base64");
};
const open = s => {
  try {
    const b = Buffer.from(s, "base64"), d = createDecipheriv("aes-256-gcm", derive("encrypt"), b.subarray(0, 12));
    d.setAuthTag(b.subarray(12, 28));
    return JSON.parse(Buffer.concat([d.update(b.subarray(28)), d.final()]).toString("utf8"));
  } catch { return null; }
};
const canon = u => String(u || "").trim().replace(/#.*$/, "");
const idOf = url => createHmac("sha256", derive("name")).update(canon(url)).digest("hex").slice(0, 20);
const K = { index: "sv:index", item: id => `sv:item:${id}`, day: d => `sv:day:${d}` };
const beijingDay = () => new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
const shown = (id, it) => ({ id, url: it.url, title: it.title || it.card?.title || "", site: it.site || it.card?.publisher || "", added: it.added, opened: it.opened || null, status: it.status, error: it.error || "", source: it.source || "", card: it.card || null });
const clip = (s, n) => String(s || "").replace(/\s+/g, " ").trim().slice(0, n);

// A saved link's title and site, when the sender did not have them (the bookmark, a shortcut): the page's own
// <title> / og tags, read from its first 200 KB; nothing else is kept.
async function peek(url) {
  try {
    const r = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0 (Signal)", Accept: "text/html" }, redirect: "follow", signal: AbortSignal.timeout(6000) });
    if (!r.ok || !/html/.test(r.headers.get("content-type") || "")) return {};
    const reader = r.body.getReader();
    let html = "", got = 0;
    while (got < 200_000) { const { done, value } = await reader.read(); if (done) break; got += value.length; html += new TextDecoder().decode(value); }
    reader.cancel().catch(() => {});
    const meta = p => (html.match(new RegExp(`<meta[^>]+(?:property|name)=["']${p}["'][^>]*content=["']([^"']+)`, "i")) || [])[1];
    const title = meta("og:title") || (html.match(/<title[^>]*>([^<]+)/i) || [])[1];
    const dec = t => t && t.replace(/&amp;/g, "&").replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">");
    return { title: clip(dec(title), 200), site: clip(dec(meta("og:site_name")), 80) };
  } catch { return {}; }
}

async function put(id, it) {
  await redis(["SET", K.item(id), seal(it)], ["ZADD", K.index, String(it.added), id]);
  // Keep the newest MAX_ITEMS.
  const extra = await redis(["ZRANGE", K.index, "0", String(-MAX_ITEMS - 1)]);
  if (extra?.length) await redis(["ZREM", K.index, ...extra], ["DEL", ...extra.map(K.item)]);
}

export default async function handler(req, res) {
  if (!owner(req.headers["x-signal-key"])) return send(res, 403, { error: "owner only" });
  if (!REDIS_URL || !REDIS_TOKEN) return send(res, 503, { error: "storage not set up" });
  const q = new URL(req.url, "http://x").searchParams;
  try {
    if (req.method === "GET") {
      const ids = await redis(["ZREVRANGE", K.index, "0", String(MAX_ITEMS - 1)]) || [];
      if (!ids.length) return send(res, 200, { items: [] });
      const vals = await redis(["MGET", ...ids.map(K.item)]);
      const cutoff = Date.now() - KEEP_DAYS * 864e5, items = [], gone = [];
      ids.forEach((id, k) => {
        const it = vals[k] && open(vals[k]);
        if (!it || Math.max(it.added || 0, it.opened || 0) < cutoff) gone.push(id);
        else items.push(shown(id, it));
      });
      if (gone.length) await redis(["ZREM", K.index, ...gone], ["DEL", ...gone.map(K.item)]);
      return send(res, 200, { items });
    }

    if (req.method === "DELETE") {
      if (q.get("all") === "1") {
        const ids = await redis(["ZRANGE", K.index, "0", "-1"]) || [];
        await redis(["DEL", K.index, ...ids.map(K.item)]);
        return send(res, 200, { ok: true, removed: ids.length });
      }
      const id = q.get("id") || "";
      if (!/^[0-9a-f]{20}$/.test(id)) return send(res, 400, { error: "id" });
      await redis(["ZREM", K.index, id], ["DEL", K.item(id)]);
      return send(res, 200, { ok: true });
    }

    if (req.method !== "POST") return send(res, 405, { error: "GET, POST or DELETE" });
    let body = req.body;
    if (typeof body === "string") { try { body = JSON.parse(body); } catch { body = {}; } }
    body = body || {};

    if (typeof body.open === "string") {   // opened on a device: keeps it from expiring
      const raw = /^[0-9a-f]{20}$/.test(body.open) ? await redis(["GET", K.item(body.open)]) : null;
      const it = raw && open(raw);
      if (it) { it.opened = Date.now(); await redis(["SET", K.item(body.open), seal(it)]); }
      return send(res, 200, { ok: !!it });
    }

    const u = await publicUrl(body.url);
    if (!u) return send(res, 400, { error: "这个链接打不开（只支持公开的网页地址）" });
    const url = canon(u.href), id = idOf(url), source = ["reading-list", "button", "paste"].includes(body.source) ? body.source : "paste";
    const raw = await redis(["GET", K.item(id)]);
    const had = raw && open(raw);
    const base = { url, added: had?.added || Date.now(), title: had?.title || clip(body.title, 200), site: had?.site || clip(body.site, 80), source: had?.source || source };

    // A card already made by /api/analyze on the owner's device: keep it as it is.
    if (body.card && typeof body.card === "object" && body.card.adhoc && canon(body.card.url) === url && JSON.stringify(body.card).length < 200_000) {
      const it = { ...base, status: "done", card: body.card };
      await put(id, it);
      return send(res, 200, { item: shown(id, it) });
    }

    // Save only: the link, its title and site. Saving again changes nothing.
    if (!body.analyse) {
      if (had) return send(res, 200, { item: shown(id, had) });
      const saves = `sv:saves:${beijingDay()}`;
      const [n] = await redis(["INCR", saves], ["EXPIRE", saves, "172800"]);
      if (n > DAILY_SAVES) return send(res, 429, { error: `每天最多存 ${DAILY_SAVES} 篇，明天再来` });
      const it = { ...base, status: "saved", ...(base.title ? {} : await peek(url)) };
      if (!it.title) delete it.title;
      await put(id, it);
      return send(res, 200, { item: shown(id, it) });
    }

    // Make the guide, when the owner asks.
    if (had && (had.status === "done" || (had.status === "pending" && Date.now() - (had.asked || had.added) < STALE_MS))) return send(res, 200, { item: shown(id, had) });
    const day = K.day(beijingDay());
    const [n] = await redis(["INCR", day], ["EXPIRE", day, "172800"]);
    if (n > DAILY) return send(res, 429, { error: `每天最多分析 ${DAILY} 篇，明天再来` });
    await put(id, { ...base, status: "pending", asked: Date.now() });
    let r;
    try { r = await analyseUrl(url, { lang: body.lang }); } catch (e) { console.error("analyse", e); r = { status: 502, error: "生成导读时出错了，稍后再试" }; }   // never left "pending"; the reader gets a plain reason, the log the details
    const it = r.card ? { ...base, status: "done", card: r.card } : { ...base, status: "error", error: r.error };
    await put(id, it);
    return send(res, r.card ? 200 : (r.status || 502), { item: shown(id, it), ...(r.error ? { error: r.error } : {}) });
  } catch (e) {
    return send(res, 502, { error: String(e.message || e).slice(0, 120) });
  }
}
