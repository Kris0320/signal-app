// Videos · 最新: a Chinese guide for one video, made when a reader asks (owner, 2026-12-07). Gemini watches the
// public YouTube video itself (Google's own API accepts a YouTube link), so no captions are fetched by Signal. There
// is no transcript to check it against, so the page marks it "AI 概括，时间点未逐字核对" and keeps it apart from
// evidence cards. Only videos in the current 最新 list (the owner-approved channels) are served. The guide is
// Signal's own text, so shared caches may keep it for a week; a few per address a day.
//
// GET /api/videoguide?id=<YouTube id> -> a stream of JSON lines, as the guide is written (owner, 2026-12-07: the wait
// is one to several minutes, so the page shows what is there as soon as it is there):
//   {"stage":"watch"}  Gemini is watching       {"stage":"write"}  the first words arrive
//   {"summary":[..]}   sentences so far          {"point":{t,text}} each timed point as it is complete
//   {"done":true,"model":..,"summary":[..],"points":[..]}   or   {"error":".."}
// A finished guide is kept in Redis for a week, so the next reader gets it at once.

import { latest } from "./feed.js";
import { dailyLimit } from "../lib/article.js";
import { redis, REDIS_URL, REDIS_TOKEN } from "../lib/redis.js";

const DAILY = 20;
const overLimit = dailyLimit("videoguide", DAILY);
// Which models: GEMINI_MODEL if set, else the Flash models this key can use, newest first (asked from Google once
// per instance, since names change: the first guesses, gemini-3-flash / 2.5 / 2.0, all answered 404 on 2026-12-07).
// A model that is busy (429, 503) or not open to the key (404) passes to the next.
let modelList = null;
export async function models() {
  if (process.env.GEMINI_MODEL) return [process.env.GEMINI_MODEL];
  if (modelList) return modelList;
  try {
    const r = await fetch("https://generativelanguage.googleapis.com/v1beta/models?pageSize=200", { headers: { "x-goog-api-key": process.env.GEMINI_API_KEY } });
    const j = await r.json();
    const ver = n => (n.match(/gemini-(\d+(?:\.\d+)?)/) || [0, "0"])[1];
    modelList = (j.models || [])
      .filter(m => (m.supportedGenerationMethods || []).includes("generateContent"))
      .map(m => m.name.replace(/^models\//, ""))
      .filter(n => /^gemini-[\d.]+-flash(-preview[\w-]*)?$/.test(n) || /^gemini-flash-latest$/.test(n))
      .sort((a, b) => (/latest/.test(a) ? 99 : +ver(a)) < (/latest/.test(b) ? 99 : +ver(b)) ? 1 : -1)
      .slice(0, 4);
    console.log("videoguide models", modelList.join(", "));
  } catch (e) { console.log("videoguide models list failed", String(e.message || e)); modelList = []; }
  if (!modelList.length) modelList = ["gemini-flash-latest", "gemini-2.5-flash"];
  return modelList;
}

const PROMPT = `你为 Signal 写一条视频的中文导读。Signal 帮中文读者在花时间看一条英文视频之前，先知道它讲了什么。
规则：
- 只写视频里有的内容，不补充视频外的背景、不推测；不用评价词（值得一看、必看、精彩、低质量等），不打分。
- summary：2 到 3 句中文，写清谁在讲、讲什么具体事件或主题；视频里点名的人名、公司、日期、模型名或关键数字直接写出来，不要用“多家巨头”“相关情况”一笔带过。
- points：按时间顺序 3 到 8 条要点（短视频 3 到 5 条，长视频 5 到 8 条），每条一句信息扎实的中文，写清具体观点、论据、案例或数字；不要把主持人的提问单独拆成一条，也不要写空泛的过渡句。t 是这一点在视频里开始的时间（"m:ss" 或 "h:mm:ss"）。
- 名字、产品名、模型名按视频里的英文写法。
只输出一个 JSON 对象：{"summary": ["..."], "points": [{"t": "m:ss", "text": "..."}]}`;

const send = (res, status, body, cache = "no-store") => {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", cache);
  res.end(JSON.stringify(body));
};
export const toSec = t => String(t || "").split(":").map(Number).reduce((s, n) => (Number.isFinite(n) ? s * 60 + n : NaN), 0);
export const firstJson = s => { const i = s.indexOf("{"), j = s.lastIndexOf("}"); try { return JSON.parse(s.slice(i, j + 1)); } catch { return null; } };
export const VERDICT = /值得一看|值得看|必看|精彩|低质量|优质|强烈推荐/;

// The guide's sentences and points that are already complete in a partial JSON reply.
function partial(acc) {
  const out = { summary: [], points: [] };
  const sm = acc.match(/"summary"\s*:\s*\[([\s\S]*)/);
  if (sm) {
    const body = sm[1].split(/,\s*"points"\s*:/)[0];   // keeps the closing ] so the last sentence counts
    for (const m of body.matchAll(/"((?:[^"\\]|\\.)*)"(?=\s*[,\]])/g)) { try { out.summary.push(JSON.parse(`"${m[1]}"`)); } catch {} }
  }
  const pi = acc.indexOf('"points"');
  if (pi >= 0) for (const m of acc.slice(pi).matchAll(/\{[^{}]*\}/g)) { try { out.points.push(JSON.parse(m[0])); } catch {} }
  return out;
}
const cleanGuide = c => ({
  summary: (Array.isArray(c.summary) ? c.summary : [c.summary]).map(String).filter(s => s && !VERDICT.test(s)).slice(0, 3),
  points: (c.points || []).map(p => ({ t: toSec(p.t), text: String(p.text || "") }))
    .filter(p => Number.isFinite(p.t) && p.text && !VERDICT.test(p.text)).sort((a, b) => a.t - b.t).slice(0, 8),
});

// One model, streamed (server-sent events from Gemini); onText gets the reply so far. { text } or { status, error }.
export async function askStream(model, id, onText, light = true, timeoutMs = 280000, prompt = PROMPT, clip = null) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), Math.max(1000, timeoutMs));
  try {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:streamGenerateContent?alt=sse`, {
      method: "POST",
      signal: ctl.signal,
      headers: { "Content-Type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY },
      body: JSON.stringify({
        // One frame every 10 s: the guide rests on what is said; fewer frames help hour-long talks finish in time.
        contents: [{ parts: [{ file_data: { file_uri: `https://www.youtube.com/watch?v=${id}` }, ...(light ? { video_metadata: { fps: 0.1, ...(clip ? { start_offset: `${clip.from}s`, end_offset: `${clip.to}s` } : {}) } } : {}) }, { text: prompt }] }],
        generationConfig: { responseMimeType: "application/json", temperature: 0.2, mediaResolution: "MEDIA_RESOLUTION_LOW", ...(light && prompt !== PROMPT ? { thinkingConfig: { thinkingLevel: "low" } } : {}) },
      }),
    });
    if (!r.ok && r.status === 400 && light && !clip) return askStream(model, id, onText, false, timeoutMs, prompt);   // frame rate refused: ask plainly
    if (!r.ok) { const j = await r.json().catch(() => ({})); return { status: r.status, error: j?.error?.message || `Gemini ${r.status}` }; }
    const dec = new TextDecoder();
    let buf = "", text = "", usage = null;
    const consume = ev => {
      const data = ev.split("\n").filter(l => l.startsWith("data:")).map(l => l.slice(5).trimStart()).join("\n");
      if (!data) return;
      try {
        const j = JSON.parse(data);
        const add = (j.candidates?.[0]?.content?.parts || []).filter(p => !p.thought).map(p => p.text || "").join("");
        if (j.usageMetadata) usage = j.usageMetadata;
        if (add) { text += add; onText(text); }
      } catch {}
    };
    for await (const chunk of r.body) {
      // Gemini SSE uses \r\n\r\n; normalize after appending so a \r|\n split across chunks still matches.
      buf = (buf + dec.decode(chunk, { stream: true })).replace(/\r\n/g, "\n");
      let k;
      while ((k = buf.indexOf("\n\n")) >= 0) { consume(buf.slice(0, k)); buf = buf.slice(k + 2); }
    }
    buf = (buf + dec.decode()).replace(/\r\n/g, "\n");
    if (buf.trim()) consume(buf);
    return { text, usage, light };
  } catch (e) { return { status: 504, error: e.name === "AbortError" ? "Gemini 太久没有回应" : String(e.message || e) }; }
  finally { clearTimeout(timer); }
}

export default async function handler(req, res) {
  const u = new URL(req.url, "http://x");
  const store = REDIS_URL && REDIS_TOKEN;
  // Batch cache check for the 最新 list: exact server truth for which cards have a guide in Redis right now.
  const idsParam = u.searchParams.get("ids");
  if (idsParam !== null) {
    const ids = [...new Set(idsParam.split(",").filter(x => /^[\w-]{11}$/.test(x)))].slice(0, 80);
    if (!ids.length || !store) return send(res, 200, { guides: [] });
    try {
      const vals = await redis(["MGET", ...ids.map(x => `vg2:${x}`)]);
      const guides = ids.filter((_, i) => {
        if (!vals?.[i]) return false;
        try { return !JSON.parse(vals[i]).fail; } catch { return false; }
      });
      return send(res, 200, { guides });
    } catch (e) { console.log("videoguide batch peek", String(e.message || e)); return send(res, 200, { guides: [] }); }
  }
  const id = u.searchParams.get("id") || "";
  if (!/^[\w-]{11}$/.test(id)) return send(res, 400, { error: "视频编号不对" });
  // Cache-only peek from the player: auto-expand guides already in Redis without ever invoking Gemini.
  if (u.searchParams.get("cached") === "1") {
    if (store) {
      try {
        const kept = await redis(["GET", `vg2:${id}`]);
        if (kept) {
          const k = JSON.parse(kept);
          if (!k.fail) return send(res, 200, { done: true, kept: true, ...k });
        }
        // A video from the daily stream (api/daily.js) that has left it: its full write-up, in this guide's shape.
        const d = JSON.parse((await redis(["GET", `vd2:${id}`])) || "null");
        if (d) return send(res, 200, { done: true, kept: true, id, model: d.model, summary: [d.lead], points: d.sections.map(s => ({ t: s.t, text: `${s.h}：${s.text}` })) });
        if (kept) return send(res, 200, { error: JSON.parse(kept).fail, kept: true });
      } catch (e) { console.log("videoguide cache peek", String(e.message || e)); }
    }
    return send(res, 200, { miss: true });
  }
  if (!process.env.GEMINI_API_KEY) return send(res, 503, { error: "服务器还没设置 Gemini 的密钥" });
  let v = (await latest(undefined, { cached: true })).find(x => x.id === id);
  if (!v) v = (await latest()).find(x => x.id === id);
  if (!v) return send(res, 404, { error: "只能为「最新」里的视频生成导读" });
  res.statusCode = 200;
  res.setHeader("Content-Type", "application/x-ndjson; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Accel-Buffering", "no");
  const say = o => res.write(JSON.stringify(o) + "\n");
  if (store) {
    try {
      const kept = await redis(["GET", `vg2:${id}`]);
      if (kept) {
        const k = JSON.parse(kept);
        say(k.fail ? { error: k.fail, kept: true } : { done: true, kept: true, ...k });
        return res.end();
      }
    } catch (e) { console.log("videoguide cache read", String(e.message || e)); }
  }
  if (overLimit(req)) { say({ error: `每台设备每天最多生成 ${DAILY} 条视频导读，明天再来` }); return res.end(); }
  say({ stage: "watch" });
  const deadline = Date.now() + 285000;
  let last = null;
  for (const model of await models()) {
    const left = deadline - Date.now();
    if (left < 15000) break;
    let wrote = false, sentS = 0, sentP = 0;
    const got = await askStream(model, id, text => {
      if (!wrote && text.trim()) { wrote = true; say({ stage: "write" }); }
      const p = partial(text);
      const s = p.summary.filter(x => !VERDICT.test(x));
      if (s.length > sentS) { sentS = s.length; say({ summary: s.slice(0, 3) }); }
      for (; sentP < p.points.length; sentP++) {
        const q = p.points[sentP], t = toSec(q.t);
        if (Number.isFinite(t) && q.text && !VERDICT.test(q.text)) say({ point: { t, text: String(q.text) } });
      }
    }, true, Math.min(280000, left));
    if (got.text) {
      const c = firstJson(got.text);
      const g = c && cleanGuide(c);
      if (!g?.summary.length) { say({ error: "生成的导读格式不对，请再试一次" }); return res.end(); }
      const out = { id, model, ...g };
      console.log("videoguide", id, model, JSON.stringify(got.usage || {}));
      if (store) {
        try { await redis(["SET", `vg2:${id}`, JSON.stringify(out), "EX", 7 * 86400]); }
        catch (e) { console.log("videoguide cache write", String(e.message || e)); }
      }
      say({ done: true, ...out });
      return res.end();
    }
    last = got;
    if (wrote) break;   // a model that started answering is not swapped mid-way
    if (got.status && ![404, 429, 503].includes(got.status)) break;   // an empty reply (no status) tries the next model
  }
  console.log("videoguide fail", id, last?.status, last?.error);
  const msg = last?.status === 429
    ? "Gemini 现在太忙，稍后再试"
    : [400, 403, 504].includes(last?.status)
      ? "这条视频过长或受限，暂时生成不了导读"
      : "这条视频暂时生成不了导读";
  // Short-cache deterministic/timeout failures (not 429/503) so readers and hourly prewarm don't wait 4+ min again.
  if (store && [400, 403, 504].includes(last?.status)) {
    try { await redis(["SET", `vg2:${id}`, JSON.stringify({ fail: msg }), "EX", 12 * 3600]); }
    catch (e) { console.log("videoguide fail cache write", String(e.message || e)); }
  }
  say({ error: msg });
  res.end();
}
