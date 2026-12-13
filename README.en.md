# <img src="assets/icons/logo-128.png" width="40" alt="" align="top"> Signal

[中文](README.md) | **English**

A selection of frontier AI content for Chinese-first readers, updated every morning. Each article and video comes with a short Chinese guide and an evidence card: every fact and quote points to the exact place in the source, one tap away. For an article you found yourself, paste its link and get the same guide and evidence card on the spot. When several first-hand sources cover the same story, a topic card sets out what each one says and where they disagree. The reader decides whether it is worth their time.

**[Live demo](https://signal.wuqihang.com)** · Built for phone and iPad (add it to the home screen to use it like an app). The interface is in Chinese.

<img src="assets/screenshots/board-hero.en.jpg" width="100%" alt="The articles list: today's lead item and the daily additions; An article: the Chinese guide, section guide and the button to read the original; The player reading the English original, with an AI translation under each passage; A video in picture mode: YouTube's preview pictures, the guide read aloud, the quotes">

## What it solves

| Pain point | What Signal does | See |
|---|---|---|
| <img src="assets/badges/core.en.svg" alt="Core"><br>Too much AI content; no way to tell before opening whether it is worth the time | A two- or three-sentence Chinese guide first, then an evidence card: the facts, the actual quotes, any promotion, where claims come from, who it suits | [1 Articles](#f1) |
| <img src="assets/badges/core.en.svg" alt="Core"><br>Good articles pile up in open browser windows, unsorted; an article you found yourself needs a quick judgement too | 稍后看 (for later): one click in Chrome saves an article, to read on your phone; paste any article link, or open a saved one and tap 生成导读, for a guide and evidence card by the same rules on the spot, with the full text readable in place | [5 Paste a link and 稍后看](#f5) |
| <img src="assets/badges/major.en.svg" alt="Major"><br>AI summaries can make things up | Every fact and quote links to its exact place in the source (a timestamp in a video, a sentence in an article); quotes a model writes are checked word for word against the source and dropped if they do not match | [2 Original](#f2) |
| <img src="assets/badges/major.en.svg" alt="Major"><br>Sources tell the same story differently, and it is unclear which to read first | Topic cards: several first-hand sources side by side, each claim marked with its source, the points where they disagree listed (never judged), and where to start for what you want to know | [1 Articles](#f1) |
| <img src="assets/badges/major.en.svg" alt="Major"><br>The best material is in English and slow to read | The Chinese guide comes first; the English original can show a Chinese line under each passage (AI translation) or be read aloud in a natural voice | [3 Listening](#f3) |
| <img src="assets/badges/major.en.svg" alt="Major"><br>YouTube and overseas sites are out of reach (mainland China) | Card pictures are stored as small copies on the site; videos have a picture mode that shows YouTube's own preview pictures and reads the guide and quotes aloud, playing on its own like a short-video feed; it is the default in mainland China time zones | [4 Videos](#f4) · [8 Pictures and iPad](#f8) |
| <img src="assets/badges/minor.en.svg" alt="Minor"><br>Only spare minutes | Built for phone and iPad; listen without looking, with a mini player that follows you between tabs | [3 Listening](#f3) · [8 Pictures and iPad](#f8) |

Ordered by how much it hurts: core, major, minor. The feature numbers match the sections under "What it does" below, each with screenshots.

## Why I built it

There is more AI content than anyone can watch or read, and much of it is thin: repackaged news, tutorials that never run anything, product names read wrong. The best first-hand material (lab blogs, researchers' posts, long interviews) is mostly in English. Signal picks a few items each day and shows what the source actually contains before you spend time on it: a two- or three-sentence guide; the facts and short quotes, each linked to the timestamp or sentence it comes from; any promotion in it; where its claims come from; and who it suits. No score, no ranking; the conclusion is the reader's.

## What it does

<a id="f1"></a>

### 1. Articles, guides and evidence cards

Posts (X), long-form articles and podcasts; two or three new cards every morning at 08:00 Beijing time. An article opens to a short Chinese guide, then its evidence card: a section guide, the key quotes, who it suits, where its claims come from, and any promotion. Every fact and quote has a "原文↗" link. Tap 听导读 and the sentence being read changes colour, with a floating player following you.

**Topic cards (综述)**: when several first-hand sources cover the same story, they become one topic card. Sources are lettered A, B, C, and every fact names its source; "说法之间的差异" lists only where they disagree, without judging who is right. In the list its picture is the sources' own account pictures put together, like a WeChat group avatar. Items added in the last three days that you have not opened yet have a small purple dot before the title.

<img src="assets/screenshots/board-article.en.jpg" width="100%" alt="The guide and section guide; Listening: the sentence being read is highlighted; Evidence card: quotes, audience, sources">

<img src="assets/screenshots/board-topic-v2.en.jpg" width="100%" alt="A topic card in the list, pictured by its sources' account pictures; each claim names its source and disagreements are listed; 原文 opens the source in a drawer at that sentence">

<a id="f2"></a>

### 2. Read the original side by side

Tap any "原文↗" and the original opens in a drawer at the bottom, scrolled to that passage and highlighted, without leaving Signal (the same for each article source of a topic card). The drawer stays at any height: the Chinese guide above, the English original below. The original's address sits at the top of the drawer, and a tap opens the site itself; the text is fetched live when opened and never stored. With 译 in the top bar, each passage gets a Chinese line under it (AI translation).

To follow up on something in the guide, long-press a section of it: that section and its sources are copied, ready to paste into your own AI with a question.

<img src="assets/screenshots/board-reader.en.jpg" width="100%" alt="At the quoted passage, highlighted; Half height: guide and original side by side; End of the excerpt: continue on the original site">

<a id="f3"></a>

### 3. Listening: natural voice, bilingual, backgrounds

The Chinese guide or the English original, read aloud in a natural voice (Google Chirp 3 HD). A mini player follows you between tabs and tucks into a disc at the edge; the full player opens on the read-along text, and with 译 on each English passage gets a Chinese line under it (AI translation). The background can be a plain colour, an openly licensed photo, or your own picture.

<img src="assets/screenshots/board-listen.en.jpg" width="100%" alt="The mini player follows you; English original, Chinese line under it; Backgrounds: photos or your own picture">

<a id="f4"></a>

### 4. Videos: picture mode or video

**最新 (latest)**: the last three weeks of videos from 11 first-hand AI channels (Anthropic, OpenAI, Google DeepMind, Bloomberg Tech, Dwarkesh Patel and more), there at once and played in YouTube's own player. 生成中文导读 has Gemini watch the video and write a few sentences and timed points, shown as they are written; tap a time to jump there. With no transcript to check against, it is marked as an AI summary, not an evidence card. Guides for new videos are prepared every hour; the bookmark saves a video to 收藏, beside the 精选 ones.

**精选 (picks)**: one video per screen (YouTube and Bilibili); swipe to change. A switch at the top right chooses: **video** plays it; **picture mode** shows YouTube's own preview pictures as a swipeable slideshow and reads the Chinese guide aloud on its own, or the card's English quotes, like a short-video feed, and works where YouTube cannot be reached (the default in mainland China time zones). A chapter progress bar; the evidence card pulls up with the video still in view.

<img src="assets/screenshots/board-video-4c815dbe.en.jpg" width="100%" alt="最新: the newest first-hand AI videos; the Chinese guide being written; the finished guide with timed points; 精选 video mode; 精选 picture mode; the evidence card under the video">

<a id="f5"></a>

### 5. Paste a link and 稍后看 (for later)

**Paste a link**: tap the link icon at the top of Articles and paste any article's link. Save it to 稍后看 (存进稍后看) and make the guide when you want to read it, or make the guide now (生成导读): in about a minute you get a guide and evidence card by the same rules, marked "AI 即时分析". Progress shows in steps; you can leave and a notice says when it is ready. Every quote the model writes is checked word for word against the article and dropped if it does not match.

<img src="assets/screenshots/board-paste-391e609b.en.jpg" width="100%" alt="Paste a link: save it to 稍后看, or make the guide now; Progress in three steps: read, write guide and card, check quotes; The result: guide and evidence card, kept in 我的 · 稍后看">

**稍后看 (for later)**: when you find a good article in your browser, one click saves it to Signal, to read on your phone. Only the link and title are kept; open one to read the original in Signal (with Chinese lines and read-aloud), or make a guide first to judge whether it is worth your time.

<img src="assets/screenshots/board-later-2f843f33.en.jpg" width="100%" alt="Click Signal's extension in Chrome to save an article; 我的 · 稍后看 on the phone; open one: read the original or make a guide; the original in the drawer; the Chinese guide and evidence card">

- How to save: on a computer, install Signal's Chrome extension ([extension/](extension/)) and click its toolbar button; after that, anything added to Chrome's reading list on any device is saved too. Edge and other Chromium browsers can install the extension and use the button. Safari and other browsers use a bookmark or an iPhone shortcut.
- 稍后看 syncs across your devices, so it needs a key. For now only I use it; if you would like to try it, ask me for a trial code.

<a id="f6"></a>

### 6. Events

AI events by country (China, UK, US), then city. London is fetched automatically; Beijing, Shanghai, Shenzhen, Hangzhou, New York and Silicon Valley are curated by hand.

<img src="assets/screenshots/board-events.en.jpg" width="100%" alt="Events; Two-step place picker; An event">

<a id="f7"></a>

### 7. Me (我的)

An overview of saved articles, videos and events, and 稍后看. Saved items stay in your browser. A long press on any list card saves, unsaves or hides it; a swipe from the left edge goes back. In settings (the gear) you choose which parts 我的 shows, and drag ≡ to reorder them.

<img src="assets/screenshots/board-mine-800093ee.en.jpg" width="100%" alt="At first: nothing saved yet; with saved items: counts on top, 稍后看 holds articles and videos; settings: which parts show and in what order, the guide language, which videos open first">

<a id="f8"></a>

### 8. Pictures and iPad

Each picture is placed by its shape and edge colour (filled with its own background, shown whole, or cropped only when small). Small copies of the pictures cards show (share images, account pictures, YouTube preview pictures) are kept on the site, so they appear quickly on any network, with the original address as a fallback. A picture with near-white edges gets a hairline so it keeps its shape on the white page; a topic card, which has no picture, gets one made from its sources' account pictures or site icons.

On iPad the list and the open article sit side by side, and the article can widen to full width; in landscape the tab bar becomes a rail on the left and the video's evidence card sits beside the video.

![iPad landscape: the rail on the left, the list and the article side by side](assets/screenshots/board-ipad.jpg)

## Which AI models, and why

Each model sits where it fits best; whatever it writes is never trusted as is.

| Model | Used for | Why this one | Limits | Cost |
|---|---|---|---|---|
| Claude Code (Anthropic) | Building the product; the 08:00 cloud run that picks articles, writes cards, runs checks, commits | Works for long stretches by the rules in `CLAUDE.md` | Cards still pass the word-for-word checker | Subscription |
| Zhipu GLM free models | Visitors' paste-a-link analysis; bilingual reading | Free, fine for a public demo | Sometimes busy, so the next free model is tried; 8 a day per device | Free |
| Claude (Anthropic API) | Article analysis for key holders | Structured output keeps the card's shape | Key holders only | Pay per use |
| Gemini (Google, Flash family) | Chinese guides for 最新 videos | Watches the YouTube video itself, so Signal fetches no captions | Watches the whole video before writing (one to several minutes); no transcript to check against, so marked "AI summary, times not checked word for word" | ~30k tokens for 5 minutes of video, ~240k for 45; prepared hourly, at most 4 a run |
| Google Cloud Text-to-Speech (Chirp 3 HD) | Natural voice for guides and English originals | Natural in both languages | Original audio is never cached; the device voice when not set up | Per character |

**Rules for all of them**

- Every quote and anchor in an article card is checked word for word against the source by a program and dropped if it does not match.
- Video guides have no transcript to check against, so they say so and are kept apart from evidence cards.
- Nothing a platform does not allow programs to take (YouTube captions, for one) is scraped: official APIs, or the reader's own browser.
- No scores; verdict words such as "must-read" are removed.

## Milestones

Each step started from a real problem met in use. The full record is in [docs/design/](docs/design/) and in each PR.

| Date | What | Why | Record |
|---|---|---|---|
| 2026-05 | A London events finder, later the [Events tab](#f6) | Signal's predecessor | |
| Nov 30 | Hand-made evidence cards for Bilibili videos; the card rules ([PRD](docs/prd.md)) | To test whether seeing the evidence first helps people decide | [Bilibili captions spike](docs/spikes/2026-11-30-bilibili-subtitles.md) |
| Dec 1 | [Videos tab](#f4) with YouTube playback and seeking; [article cards](#f1) | Evidence should jump to the exact second or sentence | [YouTube spike](docs/spikes/2026-12-01-youtube.md) · [article spike](docs/spikes/2026-12-01-articles.md) |
| Dec 2 | Daily article cards made every morning, quotes checked word for word by a program | Too much for one person; a scheduled cloud run does it | [Daily routine](docs/daily-routine.md) |
| Dec 3 | [Listening](#f3) (natural voice), [bilingual reading](#f2), [paste a link](#f5) | Spare minutes, the English barrier, judging articles you found yourself | [A day of feedback](docs/design/2026-12-03-owner-feedback.md) · [quality pass](docs/design/2026-12-03-quality-pass.md) |
| Dec 4 | [Picture mode for videos](#f4); [card pictures stored on the site](#f8) | A friend in mainland China could not open YouTube; pictures took 10+ s | [Four days of feedback](docs/design/2026-12-07-owner-feedback.md) |
| Dec 5 | Owner review in the app; step-by-step progress | Not picking videos in a chat; waiting should be visible | [Four days of feedback](docs/design/2026-12-07-owner-feedback.md) |
| Dec 6 | [Topic cards](#f1); [稍后看 (for later) and a Chrome extension](#f5) | Sources disagree; good articles pile up in browser windows | [Four days of feedback](docs/design/2026-12-07-owner-feedback.md) · [sync plan](docs/plan-save-sync.md) |
| Dec 7 | [Videos · 最新 and Gemini video guides](#f4); English guides on request; [settings in 我的](#f7) | Breakfast still started on YouTube; a demo for English readers | [Which AI models](#which-ai-models-and-why) |
| Dec 11 | [Term explanations and a domain filter](#f1) | Jargon is the second barrier in English AI content; more cards need sorting by interest | [Dec 11 feedback](docs/design/2026-12-11-owner-feedback.md) |
| Dec 13 | [The whole original for everyone](#f2), under its own address; every quote rechecked, missing text restored; 译 in the drawer too; long-press a section to ask your own AI | WeChat opens an article in full at a tap; one quote "could not be found" in the text | [Dec 13 feedback](docs/design/2026-12-13-owner-feedback.md) |

**Next**

- Prepare guides for 最新 videos ahead, so they open at once.
- Video Q&A: suggested questions, answers split into "said in the video (with times)" and "AI addition".
- Video evidence cards checked word for word against a machine transcript.
- Package the card rules and the quote checker as a reusable skill, so other AI assistants can write cards by the same rules.
- Watch 3 to 5 target readers use it (PRD §4).

## How I built it

I built Signal with Claude Code, in small reviewed steps: I set the direction, judge the result on my phone, and decide when something is not right yet; the AI writes the code and investigates causes. [docs/design/](docs/design/) keeps the record of that work, including feedback quoted in full ([December 3](docs/design/2026-12-03-owner-feedback.md), [December 4 to 7](docs/design/2026-12-07-owner-feedback.md)) and a before-and-after redesign ([quality pass](docs/design/2026-12-03-quality-pass.md)). These documents are in Chinese.

The product rules live in [docs/prd.md](docs/prd.md) and `CLAUDE.md`. Each technical question was tested before building on it, with the findings in [docs/spikes/](docs/spikes/): whether Bilibili subtitles are reachable, whether "jump to the sentence" works in WeChat, how to read YouTube transcripts, how to handle podcasts. The daily article cards are drafted by a scheduled cloud run ([docs/daily-routine.md](docs/daily-routine.md)) and checked by a script that matches every quote and anchor against the source; video cards are still made by hand.

Signal started as a London event finder. That part remains as the events tab, now limited to AI events.

## Status

A working prototype. On cards generated automatically by AI, a program checks each quote word for word against the source; the cards have not yet had human review. The first topic card (Qwen 4) has not been reviewed either, and its page says so. Fields marked "AI 建议" or "AI 判断" are AI judgements. The next step is watching 3 to 5 target readers use it (PRD §4).

## Copyright

© 2026 Qihang Wu. All rights reserved. This repository is public as a portfolio piece; please do not copy, modify or reuse it in other projects without permission. Quotes, linked articles and pictures shown on the cards belong to their authors; the player backgrounds' sources and licences are in [assets/bg/CREDITS.md](assets/bg/CREDITS.md).

**Takedown requests**: if you are an author or rights holder and want Signal to remove a picture or a card, please [open a takedown request](https://github.com/Kris0320/signal-app/issues/new?template=takedown.yml); it is usually handled within a week.

---

## Developer notes

### Updating the README boards

The boards are made by a script: `npm run boards` (all) or `npm run boards -- board-mine` (one) shoots the local site with sample data, lays out a Chinese and an English board and points the READMEs at them. `npm run boards:check` lists boards whose pages changed since. Configuration: `scripts/readme/boards.json`.

### Running locally
The page fetches JSON files, so it must be served over HTTP; opening `index.html` via `file://` fails.

```bash
npm run serve         # python3 -m http.server 8000, then open http://localhost:8000
```

To try it on a phone on the same Wi-Fi, bind to the computer's LAN address, e.g. `python3 -m http.server 8767 --bind 192.168.1.101`. `scripts/image-check.html` lists which image hosts load on the current network.

`npm run dev` serves the app and refreshes the London event sources every 30 minutes (`FETCH_INTERVAL_MS` changes the interval, `AUTO_FETCH=0` serves only).

### Cards and the daily update
- Hand-made cards are written in the git-ignored `research/` folder and exported with `node scripts/videos/export-m0-cards.mjs` to `data/videos.published.json` (the live data), which also checks missing fields, provenance values, timestamps and anchors. The data format is in [docs/plan-videos-tab.md](docs/plan-videos-tab.md) §5.
- Every day at 08:00 Beijing time a cloud run publishes 2 to 3 article cards following [docs/daily-routine.md](docs/daily-routine.md), in `content/daily/YYYY-MM-DD.md`, checked by `node scripts/daily/check-card.mjs <file>`.
- `node scripts/thumbs/build.mjs` makes the small copies of the pictures published cards show (`assets/thumbs/`, listed in `data/thumbs.json`); the daily run calls it too. Run `npm install` first (it uses sharp).

### Server (Vercel functions, `api/`)
| File | What it does | Environment |
|---|---|---|
| `fulltext.js` | Reading drawer: fetches the body live when opened, stores nothing. Everyone gets the whole text; with `SIGNAL_OPEN_READING=0` visitors get the opening (about 500 words) and the whole text needs a key | `SIGNAL_READ_KEY`; `SIGNAL_GUEST_KEYS` (`key:YYYY-MM-DD,…`, back to the excerpt after that day) |
| `tts.js` | Natural voice (Google Chirp 3 HD): article guides and originals, video guides and quotes | `GOOGLE_TTS_KEY`; optional `GOOGLE_TTS_VOICE_ZH` / `_EN` / `_QUOTES` |
| `translate.js` | 译: translates the passages a reader is reading, stores nothing, daily limit per address | uses `ZHIPU_API_KEY` |
| `analyze.js` | Paste a link | `ZHIPU_API_KEY` (Zhipu's free GLM model), or `ANTHROPIC_API_KEY` (key holders only) |
| `img.js` | Picture relay: only pictures named on published cards, stores nothing | none |
| `saved.js` | Saved links, synced: articles the owner adds to Chrome's reading list on any device (through the `extension/` add-on), saves with its button, or pastes; the cards are kept encrypted on the server and shown under 我的 · 分析 on all the owner's devices; owner key only, never the article text | `SIGNAL_READ_KEY`; Upstash Redis (`UPSTASH_REDIS_REST_URL` / `_TOKEN`) |
| `review.js` | Owner review: video candidates from the daily run, picked under 我的 · 审核; owner key only, visitors never see it | `SIGNAL_READ_KEY`; `GITHUB_TOKEN` (Contents read/write on this repo only) |

Open the site once with `#readkey=<key>` on a device to save a key (`#readkey=off` removes it). A home-screen app has its own storage: there, tap the 精选文章 title five times to enter the key. Redeploy after changing the variables.

### Events data
- `data/events.curated.json`: hand-picked AI events for cities without a connector. Only what the listing shows is recorded; unknown times and prices are left out.
- `scripts/connectors/`: London sources (Imperial, KCL, LSE, UCL, Royal Society, Turing, Wellcome, Meetup); `npm run fetch` refreshes `data/events.json`. Each connector namespaces its IDs (`kcl:…`, `lse:…`) and replaces only its own entries.
- Meetup is optional. Without credentials it is skipped. To enable it: generate an RSA keypair (`openssl genpkey -algorithm RSA -out meetup-private.pem -pkeyopt rsa_keygen_bits:2048`, then `openssl rsa -in meetup-private.pem -pubout -out meetup-public.pem`; the private key is git-ignored), create an OAuth consumer at https://secure.meetup.com/meetup_api/ with the public key, copy `.env.example` to `.env` and fill in the values, list group urlnames in `data/sources/meetup-groups.json`, and run `npm run fetch`.

### File structure
```text
signal-app/
├── CLAUDE.md, AGENTS.md       # rules for the AI (kept identical)
├── index.html                 # all screens; tab bar: 文章 · 视频 · 活动 · 我的
├── web/                       # the page's scripts and styles
│   ├── articles.js, .css      # articles tab, article page, reading drawer, player
│   ├── videos.js, .css        # videos feed, shared player, picture mode, evidence layout
│   ├── styles.css, script.js  # events, search, shared layout
│   ├── saved.js, saved-store.js, review.js   # 我的 (Me), owner review
│   └── press-menu.js, edge-back.js, img-timeout.js, frame.js
├── api/                       # Vercel functions (table above)
├── lib/article.js             # shared server code: extraction, passages, signatures, limits
├── extension/                 # 存到 Signal Chrome extension (reading-list sync, owner only)
├── content/daily/             # daily article cards (Markdown)
├── data/                      # published cards, events, thumbnail list
├── assets/                    # screenshots, backgrounds (bg/, sources in CREDITS.md), thumbnails (thumbs/)
├── docs/                      # PRD, plans, spikes, design records (Chinese)
└── scripts/                   # export, daily check, thumbnails, event connectors
```
