// Bilingual reading (owner's decision, 2026-12-03): in the player's text view, a reader may switch on a Chinese
// translation under each passage of the English original, like a browser's page translation. It is a personal reading
// aid, not something Signal publishes: made on request, marked as AI translation, never stored on the server.
//
// The page never sends text. It names an article and passages, and the server rebuilds them as the reading drawer
// shows them (the whole text; the opening where readsAll in lib/article.js says so), so this cannot be used to translate arbitrary text. A daily limit per address.
//
// GET /api/translate?url=<article>&k=<first passage>&n=<how many, up to 4>[&own=1]   optional header X-Signal-Key
// -> { k, t: [Chinese, ...] }

import { readable, access, readsAll, extract, excerpt, originalPassages, publicUrl, dailyLimit, ZHIPU_MODELS, zhipuThinks } from "../lib/article.js";

const send = (res, status, body) => {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "private, no-store");
  res.end(JSON.stringify(body));
};
const overLimit = dailyLimit("translate", 120);   // requests (of up to 4 passages) per address per day

// The original's passages, kept briefly in memory so one article is not fetched once per request.
const recent = new Map();
async function passagesOf(url, full) {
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

const PROMPT = `把下面编号的英文段落逐段翻译成简体中文，供读者对照原文阅读。
要求：忠实、通顺，不增不减；人名、产品名、模型名、代码和网址保留原文；每段单独翻译，不合并、不拆分。
固定译法：token 译为"词元"，不译"代币"或"令牌"（加密货币和登录凭证除外）；agent 译为"智能体"；swarm 译为"智能体群"；benchmark 译为"基准测试"；open weights 译为"开放权重"。
只输出一个 JSON 对象，不要任何别的文字。对象只有一个键 "t"，它的值是一个字符串数组：数组的第 i 个元素是第 i 段英文的中文翻译全文。数组长度和段落数相同，顺序一致。

示例：输入
[1] Hello, world.
[2] Agents use tools.
输出
{"t": ["你好，世界。", "智能体会使用工具。"]}`;

// Names in a passage: words with a capital inside or a digit (MolmoWeb, GPT-5, 27B). A translation should keep one.
const names = p => (String(p).match(/\b[A-Za-z]*(?:[a-z][A-Z]|\d)[A-Za-z0-9.-]*\b/g) || []).filter(w => /[A-Za-z]/.test(w));
const keepsNames = (p, zh) => { const n = names(p); return !n.length || n.some(w => zh.includes(w)); };

// Product names stay as written (owner, 2026-12-13: Claude came back as 克劳德). The check above only sees names with a
// digit or a capital inside, so plain ones are listed: common ones here, plus the tools on the article's own card.
// The model is told the names its passages contain; if one is still missing it is asked once more, and a known
// Chinese rendering is put back by hand. A name left over is not worth losing the translation for.
const PRODUCTS = ["Claude", "Claude Code", "Anthropic", "OpenAI", "ChatGPT", "Codex", "Gemini", "DeepMind", "Hugging Face", "GitHub", "Copilot",
  "Cursor", "Figma", "Storybook", "Llama", "Mistral", "Qwen", "DeepSeek", "Kimi", "Grok", "Opus", "Sonnet", "Haiku", "Fable", "Astra",
  "Perplexity", "Midjourney", "Vercel", "LangChain", "PyTorch", "Substack"];
const RENDERED = { "Claude": /克劳德(?!·)|克洛德(?!·)/g, "Gemini": /双子座/g, "Hugging Face": /拥抱脸|抱抱脸/g, "Copilot": /副驾驶/g, "Llama": /羊驼/g };
// On cards, but also everyday English words, or laws and formulas that have Chinese names of their own.
const NOT_NAMES = /^(Linear|Notion|Exo|Muse|Slack)$|\b(Law|Formula|Attention)$/;
const plain = t => String(t).replace(/[\u2010-\u2013]/g, "-").replace(/\s+/g, "");
const escRe = t => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
function productsIn(card, text) {
  const own = (card?.tools || []).map(t => String(t?.text ?? t)).filter(t => /^[\x20-\x7E\u2010-\u2013]{3,40}$/.test(t) && /[A-Z]/.test(t) && !NOT_NAMES.test(t));
  const dashes = t => String(t).replace(/[\u2010-\u2013]/g, "-");
  return [...new Set([...PRODUCTS, ...own])].filter(w => new RegExp(`(?<![A-Za-z0-9])${escRe(dashes(w))}(?![A-Za-z0-9])`).test(dashes(text)));
}
const missing = (wanted, zh) => wanted.filter(w => !plain(zh).includes(plain(w)));
const putBack = (wanted, zh) => missing(wanted, zh).reduce((t, w) => (RENDERED[w] ? t.replace(RENDERED[w], w) : t), zh);

// token in an article about AI is 词元, as in our own guides; the free models often write 代币 whatever they are told.
const isCoin = p => /crypto|blockchain|bitcoin|ethereum|\bcoins?\b|\bNFT/i.test(p);
const terms = (p, zh) => (/\btokens?\b/i.test(p) && !isCoin(p) ? zh.replace(/代币/g, "词元") : zh);

const firstJson = t => {
  const s = String(t || "");
  const i = s.indexOf("{"), j = s.lastIndexOf("}");
  if (i < 0 || j <= i) return null;
  try { return JSON.parse(s.slice(i, j + 1)); } catch { return null; }
};

export default async function handler(req, res) {
  if (!process.env.ZHIPU_API_KEY) return send(res, 503, { error: "not configured" });
  const q = new URL(req.url, "http://x").searchParams;
  const url = q.get("url") || "", k = Number(q.get("k")), n = Math.min(4, Math.max(1, Number(q.get("n")) || 1));
  if (!Number.isInteger(k) || k < 0) return send(res, 400, { error: "bad passage" });
  let full;
  if (readable(url)) full = readsAll(url, req.headers["x-signal-key"]);
  else {
    if (q.get("own") !== "1" || !(await publicUrl(url))) return send(res, 404, { error: "not an article" });
    full = true;   // a pasted article, read in reader mode
  }
  if (access(req.headers["x-signal-key"]) !== "full" && overLimit(req)) return send(res, 429, { error: "today's limit" });
  const passages = await passagesOf(url, full);
  if (passages.error) return send(res, passages.status || 502, { error: passages.error });
  const chunk = passages.slice(k, k + n);
  if (!chunk.length) return send(res, 404, { error: "no such passage" });

  const body = chunk.map((p, i) => `[${i + 1}] ${p}`).join("\n\n");
  const card = readable(url), wanted = chunk.map(p => productsIn(card, p)), all = [...new Set(wanted.flat())];
  const system = all.length ? `${PROMPT}\n\n下面这些名称必须原样保留英文，不翻译，也不音译：${all.join("、")}` : PROMPT;
  let busy = "", best = null;   // best: a sound translation that still misses a product name
  const done = () => send(res, 200, { k, t: best.t, model: best.model });
  for (const model of ZHIPU_MODELS) {   // the next free model when one is overloaded or not open (lib/article.js)
    for (let attempt = 0; attempt < 2; attempt++) {
      let r;
      try {
        r = await fetch("https://open.bigmodel.cn/api/paas/v4/chat/completions", {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.ZHIPU_API_KEY}` },
          body: JSON.stringify({
            model,
            temperature: 0.2,
            max_tokens: 4000,
            ...(zhipuThinks(model) ? { thinking: { type: "disabled" } } : {}),
            messages: [{ role: "system", content: system }, { role: "user", content: body }],
          }),
          signal: AbortSignal.timeout(60000),
        });
      } catch { if (best) return done(); busy = `${model} unreachable`; break; }
      if (!r.ok && best) return done();
      if (r.status === 429 || r.status === 400 || r.status >= 500) {
        const e = await r.json().then(j => j?.error || {}).catch(() => ({}));
        console.log("zhipu", model, r.status, e.code, e.message);
        busy = [model, r.status, e.code, e.message].filter(Boolean).join(" ").slice(0, 120);
        break;   // try the next model
      }
      if (!r.ok) return send(res, 502, { error: `translator answered ${r.status}` });
      const json = await r.json().catch(() => ({}));
      // A number the model put in front ("第0段：") is not part of the translation.
      const t = firstJson(json?.choices?.[0]?.message?.content)?.t?.map?.(x => typeof x === "string" ? x.trim().replace(/^(第\s*\d+\s*段|\[\d+\])\s*[:：.、]?\s*/, "") : x);
      // A placeholder copied from the instructions is not a translation, nor is one that drops every name its passage
      // has (owner, 2026-12-03: a title came back as an unrelated sentence); names are kept in English.
      const real = Array.isArray(t) && t.length === chunk.length && t.every((x, i) => typeof x === "string" && x && !/^第\s*\d+\s*段(译文)?$/.test(x) && keepsNames(chunk[i], x));
      if (real) {
        const fixed = t.map((x, i) => terms(chunk[i], putBack(wanted[i], x))), lost = fixed.reduce((sum, x, i) => sum + missing(wanted[i], x).length, 0);
        const second = !!best;
        if (!best || lost < best.lost) best = { t: fixed, model, lost };
        if (!best.lost || second) return done();
      }
    }
  }
  if (best) return done();
  if (busy) return send(res, 429, { error: "translator busy", detail: busy });
  return send(res, 502, { error: "translation did not fit" });
}
