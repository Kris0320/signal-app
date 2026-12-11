// Explain any word (owner's decision, 2026-12-11): a reader selects a word or short phrase on a card and taps 解释;
// the free model explains it in one or two plain Chinese sentences, read in the sentence around it. Like the card's
// own term explanations (PRD §6.2) it is AI background, not from the source, and the page marks it so.
//
// - Only a short selection (up to 40 characters) and the sentence around it (up to 400) are sent; nothing is stored.
// - Visitors get a daily limit per address; key holders have none.
//
// POST /api/explain   { "term": "...", "context": "..." }

import { access, dailyLimit, ZHIPU_MODELS, zhipuThinks } from "../lib/article.js";

const send = (res, status, body) => {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "private, no-store");
  res.end(JSON.stringify(body));
};

const DAILY = 30;
const overLimit = dailyLimit("explain", DAILY);

const PROMPT = `你为 Signal 的读者解释一个词。读者是做软件或设计的普通人，正在读一张 AI 内容的中文导读卡片，选中了一个看不懂的词或短语。
- 用一到两句大白话说清它是什么，必要时加一个简单类比；结合给出的上下文，说它在这里指什么。
- 不超过 80 个汉字。不评价好坏，不编造具体数字、版本或出处；拿不准就只说一般含义。
- 如果选中的只是普通词语，就用一句话说明它的意思。
- 只输出解释本身，不要重复这个词，不要加引号、标题或"解释："这样的前缀。`;

export default async function handler(req, res) {
  if (req.method !== "POST") return send(res, 405, { error: "POST only" });
  if (!process.env.ZHIPU_API_KEY) return send(res, 503, { error: "服务器还没设置模型的密钥" });
  let body = req.body;
  if (typeof body === "string") { try { body = JSON.parse(body); } catch { body = {}; } }
  const term = String(body?.term || "").replace(/\s+/g, " ").trim();
  const context = String(body?.context || "").replace(/\s+/g, " ").trim().slice(0, 400);
  if (!term || term.length > 40) return send(res, 400, { error: "选中的内容太长，请选一个词或短语" });
  if (access(req.headers["x-signal-key"]) !== "full" && overLimit(req)) return send(res, 429, { error: `每台设备每天最多解释 ${DAILY} 次，明天再来` });

  const user = `要解释的词：${term}\n\n上下文：${context || "（没有）"}`;
  let busy = "";
  for (const model of ZHIPU_MODELS) {   // the next free model when one is overloaded or not open (lib/article.js)
    let r;
    try {
      r = await fetch("https://open.bigmodel.cn/api/paas/v4/chat/completions", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.ZHIPU_API_KEY}` },
        body: JSON.stringify({
          model,
          temperature: 0.3,
          max_tokens: 300,
          ...(zhipuThinks(model) ? { thinking: { type: "disabled" } } : {}),
          messages: [{ role: "system", content: PROMPT }, { role: "user", content: user }],
        }),
        signal: AbortSignal.timeout(30000),
      });
    } catch { busy = `${model} unreachable`; continue; }
    if (r.status === 429 || r.status === 400 || r.status >= 500) {
      const e = await r.json().then(j => j?.error || {}).catch(() => ({}));
      busy = [model, r.status, e.code, e.message].filter(Boolean).join(" ").slice(0, 120);
      continue;
    }
    if (!r.ok) return send(res, 502, { error: `模型服务出错（${r.status}）` });
    const json = await r.json().catch(() => ({}));
    const text = String(json?.choices?.[0]?.message?.content || "")
      .replace(/^\s*(解释|释义)\s*[:：]\s*/, "").replace(/^["“「]|["”」]$/g, "").trim().slice(0, 240);
    if (text) return send(res, 200, { term, explain: text, model });
    busy = `${model} empty`;
  }
  return send(res, 429, { error: "免费模型现在太忙，请稍后再试", detail: busy });
}
