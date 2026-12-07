// Local server for README screenshots (scripts/readme/shoot.mjs): the site and its api/*.js handlers, with a
// stand-in for Upstash Redis in memory and sample data for what would otherwise depend on the day (最新 videos, a
// finished video guide). A fake read key unlocks the owner's views. Nothing here touches the live services' storage.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

export const KEY = "readme-boards-key";   // not a real key: only this local server knows it
const HERE = fileURLToPath(new URL(".", import.meta.url));
const ROOT = normalize(join(HERE, "../.."));
const PRIVATE = /(^|\/)\.|^\/(research|node_modules|scripts)(\/|$)|^\/data\/videos\.local\.json$/;
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".ico": "image/x-icon", ".woff2": "font/woff2" };

// Upstash's REST interface, in memory: only the commands api/*.js use.
const kv = new Map(), zs = new Map();
const z = k => zs.get(k) || zs.set(k, new Map()).get(k);
const sorted = k => [...z(k).entries()].sort((a, b) => a[1] - b[1]).map(e => e[0]);
const range = (arr, a, b) => { const n = arr.length; a = +a < 0 ? n + +a : +a; b = +b < 0 ? n + +b : +b; return arr.slice(Math.max(0, a), b + 1); };
function run([cmd, ...a]) {
  switch (String(cmd).toUpperCase()) {
    case "GET": return kv.get(a[0]) ?? null;
    case "SET": kv.set(a[0], a[1]); return "OK";
    case "DEL": { let n = 0; for (const k of a) if (kv.delete(k) | zs.delete(k)) n++; return n; }
    case "MGET": return a.map(k => kv.get(k) ?? null);
    case "INCR": { const v = (+kv.get(a[0]) || 0) + 1; kv.set(a[0], String(v)); return v; }
    case "EXPIRE": return 1;
    case "ZADD": z(a[0]).set(a[2], +a[1]); return 1;
    case "ZREM": { let n = 0; for (const m of a.slice(1)) if (z(a[0]).delete(m)) n++; return n; }
    case "ZRANGE": return range(sorted(a[0]), a[1], a[2]);
    case "ZREVRANGE": return range(sorted(a[0]).reverse(), a[1], a[2]);
    default: throw new Error("unsupported " + cmd);
  }
}
export const reset = () => { kv.clear(); zs.clear(); };

const body = async req => { let b = ""; for await (const c of req) b += c; return b; };
const fixture = name => readFile(join(HERE, "fixtures", name), "utf8");

export function start(port = 8091) {
  process.env.UPSTASH_REDIS_REST_URL = `http://127.0.0.1:${port}/__redis`;
  process.env.UPSTASH_REDIS_REST_TOKEN = "local";
  process.env.SIGNAL_READ_KEY = KEY;
  const server = createServer(async (req, res) => {
    const u = new URL(req.url, "http://x");
    if (u.pathname.startsWith("/__redis")) {
      const data = JSON.parse((await body(req)) || "null");
      const wrap = c => { try { return { result: run(c) }; } catch (e) { return { error: e.message }; } };
      res.setHeader("Content-Type", "application/json");
      return res.end(JSON.stringify(u.pathname.endsWith("/pipeline") ? data.map(wrap) : wrap(data)));
    }
    // Sample data instead of the day's: the 最新 list, and a finished video guide (no Gemini call).
    if (u.pathname === "/api/feed") { res.setHeader("Content-Type", "application/json"); return res.end(await fixture("feed.json")); }
    if (u.pathname === "/api/videoguide") {
      const g = JSON.parse(await fixture("videoguide.json"));
      res.setHeader("Content-Type", "application/x-ndjson");
      return res.end(JSON.stringify({ done: true, kept: true, id: u.searchParams.get("id"), ...g }) + "\n");
    }
    if (u.pathname.startsWith("/api/")) {
      try {
        const mod = await import(join(ROOT, u.pathname + ".js"));
        if (req.method === "POST" || req.method === "PUT") { const b = await body(req); try { req.body = JSON.parse(b || "{}"); } catch { req.body = b; } }
        return await mod.default(req, res);
      } catch (e) { res.statusCode = 500; return res.end(String(e.stack || e)); }
    }
    if (PRIVATE.test(decodeURIComponent(u.pathname))) { res.statusCode = 404; return res.end("not found"); }
    const p = normalize(join(ROOT, u.pathname.endsWith("/") ? u.pathname + "index.html" : u.pathname));
    if (!p.startsWith(ROOT)) { res.statusCode = 403; return res.end(); }
    try { const b = await readFile(p); res.setHeader("Content-Type", TYPES[extname(p)] || "application/octet-stream"); res.end(b); }
    catch { res.statusCode = 404; res.end("not found"); }
  });
  return new Promise(ok => server.listen(port, "127.0.0.1", () => ok(server)));
}
