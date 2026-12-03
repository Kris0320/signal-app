# CLAUDE.md

Keep `AGENTS.md` identical to this file except for its first heading (it is the copy Codex reads).

## What Signal is

Signal helps people decide what is worth their time. From PRD v1.1 it serves **Chinese-first readers who want frontier AI content and can reach the open web** (in China or abroad), with four tabs: articles, videos, events (AI-related offline events) and saved. Articles and videos are a **curated weekly selection of AI content, mainly English first-hand sources** (YouTube first for video); the Chinese articles and Bilibili videos already carded are kept for usability testing. Each item gets a short Chinese guide summary plus an evidence card listing what the source actually contains, with links to the exact place (timestamps for videos, sentences for articles), so a reader can judge it before spending time on it (PRD §6.3–§6.5). No score.

The events tab shows **AI-related London events only** (filtered in `script.js`; the fetching pipeline is unchanged). Other cities (Beijing, Shanghai, Shenzhen, Hangzhou, New York, Silicon Valley) come from hand-curated `data/events.curated.json` (活动行 and Luma listings; only what the listing shows, no guessed times or prices). Tab order: articles, videos, events, saved; the whole UI is in Chinese. Do not add event sources without asking.

Signal does not rank creators and is not a news feed.

## Current stage

PRD v1.3 in [`docs/prd.md`](docs/prd.md). The final aim (§1.1, owner, 2026-12-03): Signal is a service run by one person and AI to test whether putting evidence first helps Chinese-first readers decide faster and with more confidence what AI content is worth their time; daily use by the owner comes second, the portfolio is the result, and a market product is not the aim for now. Service blueprint: [`docs/service-blueprint.md`](docs/service-blueprint.md); user-test plan: [`docs/user-test-plan.md`](docs/user-test-plan.md). Progress so far: M0 (hand-made Bilibili cards), M0.5 (article spike), M0.6 (three YouTube cards, user observation still to do) and M0.7 (English post, blog and podcast samples in the Articles tab, PRD §6.4) are done. A scheduled cloud run publishes 2 to 3 daily article cards at 08:00 Beijing time without human review ([`docs/daily-routine.md`](docs/daily-routine.md); cards in `content/daily/`, checked by `scripts/daily/check-card.mjs`). No transcription pipeline yet. The app has four tabs in Chinese (文章 · 视频 · 活动 · 收藏); the live site shows the exported hand-made cards (`data/videos.published.json`), identical to the local preview ([`docs/plan-videos-tab.md`](docs/plan-videos-tab.md)). Read the PRD before any evidence-card work; it is the source of truth for scope, fields and rules. Transcript findings (Bilibili, articles, YouTube) and their limits are in [`docs/spikes/`](docs/spikes/).

## Evidence-card rules (summary of PRD §6 and §8)

- **Only what the transcript says.** Every fact and quote carries a timestamp that matches the transcript within 10 seconds. Never add details the source lacks (units, versions, paraphrases of unclear words). If a field has nothing, write that the transcript does not mention it.
- **Transcript corrections** go in square brackets and must be sound-alike corrections, not paraphrases. Log the original in the review log.
- **Three layers:** facts (extracted), inference (marked as AI judgement, with the quote it rests on, reviewed by a human), conclusion (left to the user; never on the card).
- **Provenance** takes one of four values: citable source / mentioned but not findable / no source / not applicable (own experiment, demo or tutorial). For mixed videos, use the part with the longest running time and state the time ranges. Still one value when claims differ in source: add "some claims have no source" (or "mentioned but not findable") with those claims' timestamps; no per-claim values.
- **Publish date** is followed by "X months ago" (whole months, counted on the display day; hand-made cards state the day used). Under a month it reads in days or weeks (今天, 昨天, 3 天前, 2 周前) instead of "不到 1 个月前"; on list cards it ends in 发布 (昨天发布) so it cannot be read as the day the item was added (owner, 2026-12-03). Past 12 months, add the fixed notice that data and products may have changed; never a content-specific judgement.
- **Promotion info** is a fact field: invite codes, discounts, perks, sign-up or purchase prompts, from transcript and description. Perks traded for engagement (comment, like, follow to get materials) count as promotion. Prompts to join a fan group, follow or sign up count too; say whether the same thing is available without doing so. A creator's first-person "we" about a product's features is listed under promotion as a quote, without inferring the relationship. Paid or sign-up steps a tutorial needs (top up an API, register a free tier) go in the content, not promotion, unless they carry a code, discount or referral link. Record a creator's own "no ads" claim as a quote. A personal recommendation alone is not promotion, nor is content from a brand-named account without such prompts. Never infer "paid" or "advert". A site's standard subscribe, share or app buttons are page furniture, not promotion.
- **Summary** is a guide of two or three sentences: only what the card's timestamped entries support (keep those timestamps in the data), no judgement words such as "worth watching".
- **Section guide** (分节导读, AI 概括): one or two sentences per section of the original, in our own words, each with an anchor into that section. It summarises; it never translates the text (translation is the author's right, PRD §6.4).
- **Publisher** is the account name only; never infer whether it is official, an institution or a brand.
- No scores, stars, rankings, or words like "low quality".
- Cards are meant to be published only after human review. Exception (owner's decision, 2026-12-02): the current hand-made cards are published unreviewed so the public site matches the local preview.

## Privacy and copyright

- This repository is **public**.
- `research/` is git-ignored and holds private material that names real creators and quotes their videos (M0 cards, transcripts, review logs). Never move it into tracked paths, never quote it in commits, issues or PRs.
- The exported cards (what the app shows: summaries, short quotes, links) are published in `data/videos.published.json`, written by `scripts/videos/export-m0-cards.mjs` together with the git-ignored local copy (owner's decision, 2026-12-02). Transcripts, article copies and review logs stay private.
- Images: never copy images from inside an article; a page's own share image (og:image) may be shown by linking to it, never stored (PRD §6.4). When a card's picture cannot be reached from the visitor's network, the page may ask `api/img.js` to fetch it live and pass it on (owner's decision, 2026-12-03): only pictures named on a published card, never stored, no shared caching (the visitor's own browser may keep it for an hour).
- Do not store audio; delete it after transcription. Show only short quotes with timestamp links, never full transcripts. One exception: a post of 300 words or fewer may carry a full Chinese translation, marked as AI translation, only when the original is shown on the same page through the platform's official embed (PRD §6.4).
- **Reading drawer** (owner's decision, 2026-12-02): `api/fulltext.js` fetches a published article's body live when someone taps 读原文 and shows it in a drawer. Visitors get only the opening (about 500 words) and a link to continue on the original site; the full text needs a key: the owner's (Vercel env `SIGNAL_READ_KEY`) or a guest key with an end date for interviewers (`SIGNAL_GUEST_KEYS`, `key:YYYY-MM-DD,…`). Keys are entered with `#readkey=<key>`. Only URLs on published cards are served, plus articles a reader pasted (below); nothing is stored. Never commit article bodies, never serve a published card's full text without a key, and never put a key in the repo. **Pasted articles are read in reader mode** (owner's decision, 2026-12-03): the reader brought the article to read it themselves, like a browser's reader view or a read-later app, so the drawer shows them the whole text without a key; only public pages (no login, no paywall bypass), nothing stored, no shareable address, a daily limit per address.
- **Listening** (owner's decision, 2026-12-03): `api/tts.js` voices articles with Google Cloud Text-to-Speech (Chirp 3 HD, env `GOOGLE_TTS_KEY`). The page never sends text: it names a published article, `zh` (our Chinese guide) or `en` (the original) and a passage index, and the server rebuilds the passage (`lib/article.js`). Guide audio is our own text and may be cached by the CDN. The original is voiced as the reading drawer shows it: the opening (about 500 words) for everyone, the whole text with a read key (owner's decision, 2026-12-03); its audio is never cached or stored. Without the voice key set up, the device's own voice reads instead. Pasted articles (owner, 2026-12-03) get the natural voice too: their guide only with the server's signature on each passage (written by `api/analyze.js`, so the voice still cannot read arbitrary text), their original rebuilt from its address as in reader mode; a daily limit per address.
- **Paste a link** (owner's decision, 2026-12-03): `api/analyze.js` lets anyone paste any article link (open to visitors the same day, owner's decision: with the free model, up to 8 a day per address; with Claude, key holders only) and get a guide and evidence card made on the spot, by the same rules as the daily cards. The model is Zhipu's free GLM model when `ZHIPU_API_KEY` is set (owner, 2026-12-03: it is a demonstration, so a free model is enough), else Claude with `ANTHROPIC_API_KEY`. Every quote and anchor is checked word for word against the article and dropped if not found. The card is marked "AI 即时分析", never published or stored on the server (the last 30 are kept on the device, under 我的 · 分析), and never carries the article's text.

## Technical notes

- Bilibili subtitles need login; the working path is anonymous audio + local Whisper with a glossary prompt. Some CDN nodes return HTTP 567 without a `Range` header. Details in the spike doc.
- The planned pipeline is a fixed workflow (transcribe → correct names → verify names → extract → check quotes → review), not an agent; only a later "trace the English source" step may need an agent loop.
- Planned stack for the pipeline: TypeScript, Claude SDK, zod-validated structured output, per-step logs, a hand-labelled eval set.

## Running the app

`npm run serve` (static) or `npm run dev` (serves and refreshes the London event sources). Must be served over HTTP; `file://` breaks `fetch`. After editing cards in `research/`, run `node scripts/videos/export-m0-cards.mjs` to refresh both the local and the published data. Details in `README.md`.

## Working style

- Inspect files, explain the plan, and say what will be preserved and what will change before any large change.
- Prefer small, clear steps over rewrites; avoid overengineering.
- Do not redesign the existing UI or change the product concept without asking.
- Write user-facing project docs in Chinese unless asked otherwise; code, commits and PR descriptions in English.
