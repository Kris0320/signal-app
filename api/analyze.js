// Paste a link (owner's decision, 2026-12-03; PRD §5): any article a key holder pastes gets a guide and an evidence
// card made on the spot, by the same rules as the daily cards (docs/daily-routine.md §4), so articles Signal did not
// pick can be read the same way.
//
// - With the free model anyone can use it, up to a daily limit per address; with Claude only key holders can.
// - The article is fetched live and used only for this request: nothing is stored, and the page gets back only our
//   own guide, facts and short quotes, never the article's text.
// - Every quote and every anchor phrase is checked word for word against the article; whatever does not match is
//   dropped before the card is returned, so the card cannot carry an invented quote.
//
// The model (owner, 2026-12-03): Zhipu's free GLM model when ZHIPU_API_KEY is set (the feature is a demonstration,
// so a free model is enough; the word-for-word check keeps it honest), else Claude when ANTHROPIC_API_KEY is set.
// ZHIPU_MODEL overrides the Zhipu model id.
//
// POST /api/analyze   { "url": "https://..." }   header X-Signal-Key: <key>

import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { parseHTML } from "linkedom";
import { access, extract, publicUrl, dailyLimit, guidePassages, voiceSig, ZHIPU_MODELS, zhipuThinks } from "../lib/article.js";

const MAX_CHARS = 200_000;   // about 35,000 words; longer pieces are refused rather than cut

const send = (res, status, body) => {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "private, no-store");
  res.end(JSON.stringify(body));
};

const norm = s => String(s || "").replace(/[’‘]/g, "'").replace(/[“”]/g, '"').replace(/\*/g, "").replace(/\s+/g, " ").trim().toLowerCase();
const plainText = html => {
  const { document } = parseHTML(`<div id="x">${html}</div>`);
  return [...document.getElementById("x").querySelectorAll("h1, h2, h3, h4, h5, h6, p, li, blockquote, figcaption, pre, td")]
    .filter(el => !((el.tagName === "LI" || el.tagName === "BLOCKQUOTE") && el.querySelector("p")))
    .map(el => {
      const t = (el.textContent || "").replace(/\s+/g, " ").trim();
      return /^H\d$/.test(el.tagName) ? `\n## ${t}` : t;
    })
    .filter(Boolean).join("\n");
};

const PROVENANCE = ["给了可查的出处", "提到了但查不到", "没给出处", "不适用"];
const DOMAINS = ["模型研究", "AI 编程与智能体", "产品与设计", "硬件与算力", "机器人", "商业与行业", "政策与安全"];  // same list as the daily cards
const Card = z.object({
  type: z.string().describe("实操演示 / 测评对比 / 原理讲解 / 观点评论 之一，可在括号里加一句简短说明"),
  domains: z.array(z.string()).describe(`领域：从 ${DOMAINS.join(" / ")} 里选一到两个，主要的放前面`),
  published: z.string().describe("文中写明的发布日期 YYYY-MM-DD；没写就留空字符串"),
  summary: z.array(z.object({ text: z.string(), anchor: z.string() })).describe("导读：2 到 3 句中文"),
  sections: z.array(z.object({ heading: z.string(), guide: z.string(), anchor: z.string() })).describe("分节导读：原文每一节一条，按顺序"),
  promotion: z.array(z.object({ text: z.string(), anchor: z.string() })).describe("推广信息；没有就是空数组"),
  facts: z.array(z.object({ text: z.string(), anchor: z.string(), section: z.string() })).describe("具体内容：3 到 12 条"),
  quotes: z.array(z.object({ original: z.string(), zh: z.string() })).describe("关键原话：1 到 4 句，原文逐字照抄"),
  provenance: z.object({
    value: z.enum(PROVENANCE),
    detail: z.string(),
  }),
  audience: z.string().describe("适合谁，以及需要什么背景"),
  tools: z.array(z.string()).describe("文中提到的工具或模型名，照原文写法；没有就是空数组"),
  terms: z.array(z.object({ term: z.string(), explain: z.string() })).describe("名词解释：卡片里出现、普通读者可能不懂的名词，3 到 8 个"),
});

const SYSTEM = `你为 Signal 写证据卡。Signal 帮中文读者在花时间读一篇英文（或中文）文章之前，先知道它讲了什么、有什么证据。卡片全部用中文写，原话保持原文语言。

规则（来自产品需求，必须遵守）：
- 只写原文里有的。不补充版本、单位、背景或推测；某项原文没提，就如实说没提。
- 导读：2 到 3 句，说文章讲了什么。不用评价词（值得一看、优质、必看、低质量等），不打分。
- 分节导读：按原文顺序，最多 10 条；原文小节很多时，把相邻的小节合并成一条，标题用第一个小节的标题。用自己的话概括，每条最多两句，绝不翻译原文段落。原文没有小标题时，按主要转折分段（最多 8 条），标题写"开头""中段""结尾"或简短中文标签。
- 具体内容：3 到 12 条事实，只写原文说的；section 填它所在那一节的标题（和分节导读的标题一致）。
- anchor（定位短语）：从原文逐字复制 3 到 12 个词的一段，要足够独特，能在原文里找到。每条导读、分节导读、事实、推广信息都要有一个。
- 关键原话：1 到 4 句，从原文逐字照抄完整的句子，zh 是你的中文翻译。
- 推广信息是事实字段：注册、购买、折扣、关注、加群等引导，以及作者用"我们"介绍自家产品的话，照原话列出；网站标准的订阅、分享按钮不算。不要写"付费""广告"这类推断。
- 出处只能取四个值之一：给了可查的出处 / 提到了但查不到 / 没给出处 / 不适用（作者自己的实验、演示或教程）。detail 用一句话说明依据。
- 不判断作者或网站是不是官方、机构或品牌。
- 领域：只描述文章讲的是什么方面，从固定列表里选一到两个，不评价好坏。
- 名词解释（唯一可以写原文以外内容的地方，页面会单独标明"AI 补充的背景，不来自原文"）：挑 3 到 8 个在你写的导读、分节导读或具体内容里出现、一个做软件或设计的普通读者可能不懂的名词（技术术语、缩写、硬件、方法名）。term 必须和卡片里的写法完全一致；explain 用一到两句大白话说它是什么，必要时加一个类比，不超过 80 字。不解释人名、公司名和常见词。`;

// The guide's language (owner, 2026-12-07): Chinese by default; English on request, so a reader of English can
// judge an article in any language the same way. The fixed labels (type, provenance) stay as they are.
const LANG_NOTE = {
  zh: "",
  en: `\n\n这一次卡片用英文写（不是中文）：导读、分节导读的标题和内容、具体内容、推广信息的说明、出处的 detail、适合谁、名词解释的 explain，都用英文。type 仍取那四个中文标签之一，出处的 value 仍取那四个中文值之一。关键原话照抄原文；zh 字段改写英文翻译，原话本身是英文时留空字符串。`,
};

// Claude: structured output, so the card always has the right shape.
async function fromClaude(prompt) {
  const client = new Anthropic();
  try {
    const msg = await client.beta.messages.parse({
      model: "claude-opus-5-5",
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "medium", format: betaZodOutputFormat(Card) },
      system: SYSTEM,
      messages: [{ role: "user", content: prompt }],
    });
    if (msg.stop_reason === "refusal") return { status: 422, error: "模型拒绝处理这篇文章" };
    if (!msg.parsed_output) return { error: "生成的卡片格式不对，请再试一次" };
    return { card: msg.parsed_output, model: "Claude" };
  } catch (e) {
    if (e instanceof Anthropic.RateLimitError) return { status: 429, error: "请求太多，请稍后再试" };
    if (e instanceof Anthropic.APIError) return { error: `模型服务出错（${e.status ?? "网络"}）` };
    throw e;
  }
}

// Zhipu's free GLM model: it cannot be held to a JSON format (only newer, paid models can), so the reply is asked to
// be JSON, read leniently, checked against the same schema, and asked for once more if it does not fit.
const SHAPE = `只输出一个 JSON 对象，不要任何别的文字，不要用代码块。字段：
{"type": "...", "domains": ["领域，一到两个"], "published": "YYYY-MM-DD 或空字符串",
 "summary": [{"text": "...", "anchor": "..."}],
 "sections": [{"heading": "...", "guide": "...", "anchor": "..."}],
 "promotion": [{"text": "...", "anchor": "..."}],
 "facts": [{"text": "...", "anchor": "...", "section": "..."}],
 "quotes": [{"original": "...", "zh": "..."}],
 "provenance": {"value": "给了可查的出处 / 提到了但查不到 / 没给出处 / 不适用 四选一", "detail": "..."},
 "audience": "...", "tools": ["..."],
 "terms": [{"term": "...", "explain": "..."}]}`;
const firstJson = t => {
  const s = String(t || "").replace(/^```(?:json)?\s*|\s*```$/g, "");
  const i = s.indexOf("{"), j = s.lastIndexOf("}");
  if (i < 0 || j <= i) return null;
  try { return JSON.parse(s.slice(i, j + 1)); } catch { return null; }
};
const Loose = Card.extend({ provenance: z.object({ value: z.string(), detail: z.string() }) })
  .partial({ promotion: true, tools: true, quotes: true, published: true, type: true, audience: true, terms: true, domains: true });
async function fromZhipu(prompt) {
  let last = null;
  for (const model of ZHIPU_MODELS) {
    const got = await fromZhipuModel(prompt, model);
    if (!got.error) return got;
    last = got;
    if (!got.tryNext) break;   // a real answer that did not fit, or the site itself: another model would not help
  }
  return last;
}
async function fromZhipuModel(prompt, model) {
  // Newer GLM models (5.3 and later, per Zhipu's API reference) can be held to JSON output, and their "thinking" can
  // be switched off (a card needs no long reasoning, and the reader is waiting). If the model refuses an option, try
  // the next set; the reasons are reported if every set is refused.
  const newer = /^glm-(5\.([3-9]|\d\d)|[6-9])/i.test(model);
  const sets = newer
    ? [{ response_format: { type: "json_object" }, thinking: { type: "disabled" } }, { thinking: { type: "disabled" } }, { response_format: { type: "json_object" } }, {}]
    : zhipuThinks(model) ? [{ thinking: { type: "disabled" } }, {}] : [{}];
  const refused = [];
  let badShape = 0, lastSeen = model;
  for (let k = 0; k < sets.length && badShape < 2; ) {
    let r;
    try {
      r = await fetch("https://open.bigmodel.cn/api/paas/v4/chat/completions", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.ZHIPU_API_KEY}` },
        body: JSON.stringify({
          model,
          temperature: 0.3,
          max_tokens: newer ? 8000 : 4000,   // the GLM-4 free model worked at 4000 (2026-12-03 test)
          ...sets[k],
          messages: [{ role: "system", content: `${SYSTEM}\n\n${SHAPE}` }, { role: "user", content: prompt }],
        }),
        signal: AbortSignal.timeout(200000),
      });
    } catch { return { error: "模型服务没有及时回应" }; }
    if (r.status === 429) {   // Zhipu says which limit: its code (1302 at once, 1303 per minute, 1304/1305 today, 1113 billing)
      const e = await r.json().then(j => j?.error || {}).catch(() => ({}));
      console.log("zhipu 429", e.code, e.message);
      return { status: 429, tryNext: true, error: "免费模型现在太忙，请稍后再试", detail: [model, e.code, e.message].filter(Boolean).join(" ").slice(0, 120) };
    }
    if (!r.ok) {
      const why = await r.json().then(j => j?.error?.message || j?.msg || "").catch(() => "");
      refused.push(`${Object.keys(sets[k]).join("+") || "plain"}: ${String(why).slice(0, 60)}`);
      if (r.status === 400 && k < sets.length - 1) { k++; continue; }
      return { tryNext: r.status === 400 || r.status >= 500, error: `模型服务出错（${model} ${r.status}：${refused.join(" / ")}）` };
    }
    const json = await r.json().catch(() => ({}));
    const reply = json?.choices?.[0]?.message?.content || "";
    lastSeen = `${model}, ${json?.choices?.[0]?.finish_reason || "?"}, ${reply.length} 字`;
    const parsed = Loose.safeParse(firstJson(reply));
    if (parsed.success) {
      const c = parsed.data;
      return { model: `智谱 ${model}`, card: { promotion: [], tools: [], quotes: [], published: "", type: "", audience: "", terms: [], domains: [], ...c } };
    }
    badShape++;   // an answer, but not a card: ask once more with the same options
  }
  return { error: `生成的卡片格式不对，请再试一次（${lastSeen}）` };
}

// A light daily limit per address for visitors, so the free model's quota is not used up by one person.
const DAILY = 8;
const overLimit = dailyLimit("analyze", DAILY);

export default async function handler(req, res) {
  if (req.method !== "POST") return send(res, 405, { error: "POST only" });
  // Open to everyone with the free model (owner, 2026-12-03); the paid model stays with key holders.
  const holder = access(req.headers["x-signal-key"]) === "full";
  if (!process.env.ZHIPU_API_KEY) {
    if (!process.env.ANTHROPIC_API_KEY) return send(res, 503, { error: "服务器还没设置模型的密钥" });
    if (!holder) return send(res, 403, { error: "需要阅读钥匙" });
  }
  if (!holder && overLimit(req)) return send(res, 429, { error: `每台设备每天最多分析 ${DAILY} 篇，明天再来` });
  let body = req.body;
  if (typeof body === "string") { try { body = JSON.parse(body); } catch { body = {}; } }
  const r = await analyseUrl(body?.url, { lang: body?.lang });
  if (r.error) return send(res, r.status || 502, { error: r.error, ...(r.detail ? { detail: r.detail } : {}) });
  send(res, 200, r.card);
}

// A date the model read from the text, kept only if the text really shows it (in a common written form): the page's
// own metadata comes first, and a date that cannot be found is left out rather than guessed (owner, 2026-12-08).
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
function dateInText(d, text) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(d || ""));
  if (!m) return false;
  const [y, mo, day] = [m[1], +m[2], +m[3]], name = MONTHS[mo - 1], short = name?.slice(0, 3);
  if (!name) return false;
  const t = text.replace(/\s+/g, " ");
  const th = day + (day % 10 === 1 && day !== 11 ? "st" : day % 10 === 2 && day !== 12 ? "nd" : day % 10 === 3 && day !== 13 ? "rd" : "th");
  return [`${y}-${m[2]}-${m[3]}`, `${name} ${day}, ${y}`, `${day} ${name} ${y}`, `${short} ${day}, ${y}`, `${day} ${short} ${y}`,
    `${th} ${name} ${y}`, `${name} ${th}, ${y}`, `${y}年${mo}月${day}日`].some(f => t.includes(f));
}

// The analysis itself, also used by api/saved.js (owner's saved links, 2026-12-06): { card } or { status, error }.
export async function analyseUrl(rawUrl, { lang = "zh" } = {}) {
  if (!LANG_NOTE[lang]) lang = "zh";
  const u = await publicUrl(rawUrl);
  if (!u) return { status: 400, error: "这个链接打不开（只支持公开的网页地址）" };

  const page = await extract(u.href);
  if (page.error) {
    const why = page.error === "source unreachable" ? "原网站连不上"
      : page.error === "no readable body" ? "页面里没有能读的正文（可能需要登录，或者是视频、图片页）"
      : /^source answered (\d+)/.test(page.error) ? `原网站返回 ${page.error.match(/\d+/)[0]}` : "没能取到原文";
    return { status: 502, error: why };
  }
  const text = plainText(page.html || "");
  if (text.length < 400) return { status: 422, error: "页面里没有能读的正文（可能需要登录，或者是视频、图片页）" };
  if (text.length > MAX_CHARS) return { status: 413, error: "文章太长，暂时处理不了" };

  const prompt = `为下面这篇文章写证据卡。${LANG_NOTE[lang]}\n\n标题：${page.title || ""}\n网址：${u.href}\n\n<article>\n${text}\n</article>`;
  const made = process.env.ZHIPU_API_KEY ? await fromZhipu(prompt) : await fromClaude(prompt);
  if (made.error) return { status: made.status || 502, error: made.error, detail: made.detail };
  const card = made.card;

  // Word-for-word check against the article: keep only what can be found.
  const src = norm(text);
  const found = a => !!a && norm(a).length >= 8 && src.includes(norm(a));
  let dropped = 0;
  const mark = (t, a) => (found(a) ? `${t}{a:${a}}` : t);
  const VERDICT = /值得一看|值得看|值得读|必看|必读|低质量|优质|推荐阅读|强烈推荐|must[- ]read|worth (?:a )?read|high[- ]quality|low[- ]quality|highly recommend/i;
  const twoSentences = t => (String(t).match(/(?:[^。！？.!?]|[.!?](?!\s|$))+(?:[。！？]|[.!?](?=\s|$))?\s*/g) || [String(t)]).slice(0, 2).join("").trim();
  const en = lang === "en";
  const clean = list => list.filter(x => !VERDICT.test(JSON.stringify(x)));
  const keep = (list, test) => list.filter(x => (test(x) ? true : (dropped++, false)));
  const words = (text.match(/[A-Za-z0-9'’-]+/g) || []).length + (text.match(/[㐀-鿿]/g) || []).length / 2;
  const host = u.hostname.replace(/^www\./, "");

  const out = {
    kind: "article",
    format: "blog",
    adhoc: true,
    url: u.href,
    title: page.title || host,
    publisher: page.site || host,
    platform: host,
    published: page.published || (dateInText(card.published, text) ? card.published : ""),
    length: `约 ${Math.round(words / 100) * 100 || Math.round(words)} 词`,
    type: /实操演示|测评对比|原理讲解|观点评论/.test(card.type || "") ? card.type : "",   // one of the four, or nothing
    domains: (card.domains || []).filter(d => DOMAINS.includes(d)).slice(0, 2),
    summary: clean(card.summary).map(s => ({ text: s.text })),
    sections: clean(card.sections).slice(0, 10).map(s => ({ h: s.heading, text: mark(twoSentences(s.guide), s.anchor) })),
    content: keep(card.facts, f => found(f.anchor)).slice(0, 12).map(f => `${f.text}{a:${f.anchor}}（${f.section}）`),
    quotes: keep(card.quotes, q => found(q.original)).slice(0, 4).map(q => {
      const tr = String(q.zh || "").trim(), a = `{a:${q.original.split(/\s+/).slice(0, 10).join(" ")}}`;
      return en ? `「${q.original}」${tr && tr !== q.original ? `（English: ${tr}）` : ""}${a}` : `「${q.original}」（中文：${q.zh}）${a}`;
    }),
    promotion: keep(card.promotion, p => found(p.anchor)).map(p => ({ kind: "promo", text: `${p.text}{a:${p.anchor}}` })),
    provenance: PROVENANCE.includes(card.provenance?.value) ? { value: card.provenance.value, detail: [card.provenance.detail] } : { value: "", detail: [] },
    audience: [card.audience],
    tools: card.tools,
    // Background for words the reader may not know: AI's own, never from the article; the page keeps it apart.
    terms: (card.terms || []).filter(t => t && String(t.term || "").trim() && String(t.explain || "").trim())
      .slice(0, 8).map(t => ({ term: String(t.term).trim().slice(0, 40), explain: String(t.explain).trim().slice(0, 200) })),
    model: made.model,
    ...(en ? { lang: "en" } : {}),
    notes: [
      en ? `This card was made on the spot by AI (${made.model}), not chosen or reviewed by a person${dropped ? `; ${dropped} item(s) whose words could not be found in the article were removed` : ""}. Text in brackets after a quote is an AI translation.`
        : `这张卡片由 AI（${made.model}）即时生成，没有经过挑选和人工审核${dropped ? `；有 ${dropped} 条在原文里找不到原话，已删除` : ""}。原话后面括号里的中文是 AI 翻译。`,
    ],
  };
  // The natural voice reads our own guide only with our signature on each passage (api/tts.js); its voice is
  // Chinese, so an English guide is left to the device's own voice.
  out.voice = en ? [] : guidePassages(out).map(voiceSig);
  return { card: out };
}
