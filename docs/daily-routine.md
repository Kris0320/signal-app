# Daily routine (scheduled cloud run, 08:00 Beijing time)

中文摘要：每天北京时间早上 8 点，云端自动运行一次：从固定来源找前一天新发布的一线 AI 文章，挑 2 到 3 篇，按 PRD 第 6 节的规则写成证据卡，程序逐字核对原话和定位短语，导出后直接发布到网站（负责人 2026-12-02 决定：不经人工审核，自动上线）。没有合适的内容就当天不发。原文正文只在运行时临时使用，绝不提交到仓库。

These are the instructions the scheduled run follows. They are kept in the repo so they can be edited without touching the schedule.

## 0. Before anything

- Read `CLAUDE.md` (rules: privacy, copyright, evidence cards) and `docs/prd.md` §6, §6.2 and §6.4. They override anything here if they conflict.
- Today's date in Asia/Shanghai is the issue date. The output file is `content/daily/YYYY-MM-DD.md`. If it already exists, stop: today is done.
- Never read, create or commit anything under `research/`. Never commit source texts.

## 1. Collect candidates

- Run `node scripts/daily/collect.mjs`. It reads every source in `scripts/daily/sources.json` (RSS/Atom feeds and the Anthropic list pages), keeps items published in the last 48 hours, and drops anything already in `data/videos.published.json` or any `content/daily/*.md`. **Do not write your own feed parser**: on 2026-12-10 an improvised one lost the dates of most items and the run reported "nothing new" while 20+ items were there.
- If it ends with a "Problems" list, a source could not be read: try that source once more by hand and name it in the final report. Never report "nothing new" for a source that could not be read.
- Anthropic list pages also link to topic pages (Announcements, Product, Policy…); those are not articles, skip them.

## 2. Choose up to 3

Pick 2 or 3, fewer if the day is thin; **publish nothing** if nothing qualifies (no empty commit).

Pick items that are:
- first-hand: written by the people who did the work, or their own lab/company;
- concrete: a method, numbers, an experiment, a demo, lessons from real use;
- readable by a non-engineer who wants to keep up with frontier AI.

Skip: short link posts and roundups, pure product announcements with nothing beyond the announcement, job and event posts, paywalled or partial texts, anything you cannot read in full.

## 3. Read the full text

- Fetch the page; extract the article body as plain text to a temporary file outside the repo (e.g. `/tmp/src-1.txt`).
- Find the share image: the page's `<meta property="og:image">`, if any.
- Count words roughly (for "约 N 词").

## 4. Write the cards

All cards for the day go in `content/daily/YYYY-MM-DD.md`, ids `D<YYYYMMDD>-<n>` in order. Template (Chinese, as the app shows it):

```markdown
## D20261203-1. <original title, unchanged>

**基本信息**：<site or account name only> · <platform, e.g. OpenAI 网站 / Substack> · <YYYY-MM-DD>（不到 1 个月前）· 约 <N> 词 · [原文](<url>) · [封面](<og:image url>)

**形式**：长文

**类型**（AI 建议）：<实操演示 / 测评对比 / 原理讲解 / 观点评论>（<optional short note>）

**领域**（AI 建议）：<one or two of: 模型研究 / AI 编程与智能体 / 产品与设计 / 硬件与算力 / 机器人 / 商业与行业 / 政策与安全, joined with 、>

**导读**
- <sentence 1 in Chinese>{a:<verbatim phrase>}
- <sentence 2 in Chinese>{a:<verbatim phrase>}

**分节导读**（AI 概括）
- <section heading as the original writes it, or 开头 for the part before the first heading>：<one or two Chinese sentences, in your own words, on what this section says>{a:<verbatim phrase from that section>}
- ...（one entry per section, in order）

**推广信息**
- <each sign-up / purchase / discount / follow prompt, or the author's "we" about their own product, as a quote>{a:<phrase>}
  (or exactly: - 原文里没有推广信息。)

**具体内容**
1. <fact in Chinese, only what the text says>{a:<verbatim phrase>}（§<section heading as in the guide>）
2. ...

**关键原话**
- 「<English sentence, word for word>」（中文：<translation>）{a:<phrase from it>}

**出处**（AI 判断）：<给了可查的出处 / 提到了但查不到 / 没给出处 / 不适用>。<one line of detail>

**适合谁**（AI 建议）：<who it suits, and what background it needs>

**提到的工具**
- <tool or model names, as written>

**名词解释**（AI 补充的背景，不来自原文）
- <term exactly as written above>：<one or two plain Chinese sentences: what it is, an analogy if it helps>

**注意**：原话后面括号里的中文是 AI 翻译。
```

Rules (from the PRD; these are the ones that matter most):
- **Only what the text says.** No added versions, units, background or interpretation. If something is missing, say the text does not mention it.
- **Section guide** (owner's decision, 2026-12-02): one entry per section of the original, in order, so a Chinese reader can follow the whole argument without reading the English. Summarise in your own words; never translate the section, and never more than two sentences per section. Each entry carries one anchor from that section. If the text has no section headings, split it at its main turns (at most 8 entries) and label them 开头, 中段, 结尾 or a short Chinese label.
- **Every fact and quote carries an anchor** `{a:phrase}`: 3 to 12 words copied exactly from the text, unique enough to find. Quotes are copied word for word.
- **No judgement words** (值得一看, 优质, 必看, 低质量…), no scores. The guide says what it is about, not whether it is good.
- **Publisher** is the site or account name only; never infer roles or affiliations.
- **Promotion** is a fact field; list prompts and the author's own product claims as quotes; never write "paid" or "advert". The site's standard subscribe, share or app buttons are not promotion.
- **Provenance** takes exactly one of the four values.
- Leave out the `[封面](…)` part if there is no og:image.
- **Domains** (owner's decision, 2026-12-11): one or two values from the fixed list, the main one first, saying what the item is about (models and research; AI coding and agents, including vibe coding, coding tools and building agents; products and design; hardware, chips, data centres and energy; robots; business and industry; policy, safety and security). A description, never a verdict. Readers filter the Articles list by it.
- **Term explanations** (owner's decision, 2026-12-11): the one place a card may say something the source does not. Pick 3 to 8 words from your own guide, section guide or facts that a reader who builds software or designs products may not know (technical terms, abbreviations, hardware, methods); skip names of people and companies and everyday words. Write each term exactly as the card uses it (the page underlines it there and opens the explanation on tap, marked as AI background). One or two plain sentences, at most about 80 characters, no anchor, no judgement words. `check-card.mjs` checks each term appears in the card.

## 5. Check

For each card: `node scripts/daily/check-card.mjs content/daily/YYYY-MM-DD.md <id> /tmp/src-<n>.txt`.
Fix what it reports (at most two attempts per card); drop any card that still fails. If no card passes, delete the file and stop.

## 6. Export and publish

```bash
SIGNAL_CLOUD=1 node scripts/videos/export-m0-cards.mjs
npm install --no-audit --no-fund   # once per run, for the thumbnail step (sharp)
node scripts/thumbs/build.mjs      # small stored copies of the cards' pictures (owner, 2026-12-04)
git add content/daily data/videos.published.json data/thumbs.json assets/thumbs
git commit -m "Daily: YYYY-MM-DD (N items)"
git push origin main
```

The site deploys from `main` within a few minutes. Do not open a PR (the owner chose automatic publishing). Do not commit anything else. If the thumbnail step fails, publish anyway: the page falls back to the pictures' own addresses.

## 7. Tidy events (small)

In `data/events.curated.json`, remove events whose date is more than one day in the past, and commit that with the same push if anything changed. Do not add new events (that stays manual).

## 8. Video candidates for the owner's review

The owner picks videos in the app (我的 · 审核, owner's key only; `web/review.js`, `api/review.js`), not in a chat. This step only lists candidates; it never makes or publishes a video card.

- Channels: `channels` in `scripts/videos/feed-channels.json`, the same owner-approved list as Videos · 最新 (owner, 2026-12-07). **If it is missing or empty, skip this step.** Never add a channel without the owner's approval. A channel marked `"filter": "ai"` gives only videos whose title is about AI; follow each channel's `note`.
- Read each channel's public feed: `curl -sL "https://www.youtube.com/feeds/videos.xml?channel_id=<id>"`. Keep videos published in the last 7 days.
- Skip any video already in `data/review/queue.json` (any status), in `data/videos.published.json` or in `content/daily/`.
- Keep only first-hand ones by the rules in §2 above plus `docs/plan-video-updates.md` §2 (5 to 60 minutes when the length is known; no recaps or explainer channels). At most 5 new candidates a day.
- Append each to `items` in `data/review/queue.json`:
  `{ "id": "yt:<videoId>", "kind": "video", "url": "https://www.youtube.com/watch?v=<videoId>", "title": "<as published>", "channel": "<account name only>", "published": "YYYY-MM-DD", "duration": "MM:SS" or null, "captions": "unknown", "added": "<today>", "why": "<one Chinese sentence: what it shows, no judgement words>", "decision": null }`
- Never change an item's `decision`, `note` or `decided` (the owner's), and never remove items. Titles, links and the one-line reason only: no transcripts, descriptions or pictures.
- Commit with `git pull --rebase origin main` first (the app writes to the same file), message `Review: N candidates`, and push. A commit that only touches `data/review/` does not redeploy the site (`vercel.json` `ignoreCommand`).
- Items marked `"decision": "make"` are made into cards by the video workflow the owner chooses in `docs/plan-video-updates.md`; set `"done": "<card id>"` on the item when its card is published.
