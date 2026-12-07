// Videos · 最新: a Chinese guide for one video, made when a reader asks (owner, 2026-12-07). Gemini watches the
// public YouTube video itself (Google's own API accepts a YouTube link), so no captions are fetched by Signal. There
// is no transcript to check it against, so the page marks it "AI 概括，时间点未逐字核对" and keeps it apart from
// evidence cards. Only videos in the current 最新 list (the owner-approved channels) are served. The guide is
// Signal's own text, so shared caches may keep it for a week; a few per address a day.
//
// GET /api/videoguide?id=<YouTube id> -> { id, model, summary: [..], points: [{ t, text }] }

import { latest } from "./feed.js";
import { dailyLimit } from "../lib/article.js";

const DAILY = 20;
const overLimit = dailyLimit("videoguide", DAILY);
// Which models: GEMINI_MODEL if set, else the Flash models this key can use, newest first (asked from Google once
// per instance, since names change: the first guesses, gemini-3-flash / 2.5 / 2.0, all answered 404 on 2026-12-07).
// A model that is busy (429, 503) or not open to the key (404) passes to the next.
let modelList = null;
async function models() {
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
- summary：2 到 3 句中文，说这条视频讲了什么、谁在讲。
- points：按时间顺序 5 到 8 条要点，每条一句中文，t 是这一点在视频里开始的时间（"m:ss" 或 "h:mm:ss"）。
- 名字、产品名、模型名按视频里的英文写法。
只输出一个 JSON 对象：{"summary": ["..."], "points": [{"t": "m:ss", "text": "..."}]}`;

const send = (res, status, body, cache = "no-store") => {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", cache);
  res.end(JSON.stringify(body));
};
const toSec = t => String(t || "").split(":").map(Number).reduce((s, n) => (Number.isFinite(n) ? s * 60 + n : NaN), 0);
const firstJson = s => { const i = s.indexOf("{"), j = s.lastIndexOf("}"); try { return JSON.parse(s.slice(i, j + 1)); } catch { return null; } };
const VERDICT = /值得一看|值得看|必看|精彩|低质量|优质|强烈推荐/;

async function ask(model, id) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 270000);
  try {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST",
      signal: ctl.signal,
      headers: { "Content-Type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY },
      body: JSON.stringify({
        contents: [{ parts: [{ file_data: { file_uri: `https://www.youtube.com/watch?v=${id}` } }, { text: PROMPT }] }],
        // Low resolution (2026-12-07): the first live guide took 3 min 39 s for a 4-minute video, a news clip timed out;
        // a guide needs what is said and roughly when, not sharp frames.
        generationConfig: { responseMimeType: "application/json", temperature: 0.2, mediaResolution: "MEDIA_RESOLUTION_LOW" },
      }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return { status: r.status, error: j?.error?.message || `Gemini ${r.status}` };
    const text = (j.candidates?.[0]?.content?.parts || []).map(p => p.text || "").join("");
    return { card: firstJson(text), usage: j.usageMetadata };
  } catch (e) { return { status: 504, error: e.name === "AbortError" ? "Gemini 太久没有回应" : String(e.message || e) }; }
  finally { clearTimeout(timer); }
}

export default async function handler(req, res) {
  if (!process.env.GEMINI_API_KEY) return send(res, 503, { error: "服务器还没设置 Gemini 的密钥" });
  const id = new URL(req.url, "http://x").searchParams.get("id") || "";
  if (!/^[\w-]{11}$/.test(id)) return send(res, 400, { error: "视频编号不对" });
  const v = (await latest()).find(x => x.id === id);
  if (!v) return send(res, 404, { error: "只能为「最新」里的视频生成导读" });
  if (overLimit(req)) return send(res, 429, { error: `每台设备每天最多生成 ${DAILY} 条视频导读，明天再来` });
  let last = null;
  for (const model of await models()) {
    const got = await ask(model, id);
    if (got.card) {
      const c = got.card;
      const summary = (Array.isArray(c.summary) ? c.summary : [c.summary]).map(String).filter(s => s && !VERDICT.test(s)).slice(0, 3);
      const points = (c.points || []).map(p => ({ t: toSec(p.t), text: String(p.text || "") }))
        .filter(p => Number.isFinite(p.t) && p.text && !VERDICT.test(p.text)).sort((a, b) => a.t - b.t).slice(0, 8);
      if (!summary.length) return send(res, 502, { error: "生成的导读格式不对，请再试一次" });
      console.log("videoguide", id, model, JSON.stringify(got.usage || {}));
      return send(res, 200, { id, model, summary, points }, "public, s-maxage=604800, stale-while-revalidate=86400");
    }
    last = got;
    if (![404, 429, 503].includes(got.status)) break;
  }
  console.log("videoguide fail", id, last?.status, last?.error);
  send(res, last?.status === 429 ? 429 : 502, { error: last?.status === 429 ? "Gemini 现在太忙，稍后再试" : "这条视频暂时生成不了导读" });
}
