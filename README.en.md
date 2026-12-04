# Signal

[中文](README.md) | **English**

A selection of frontier AI content for Chinese-first readers, updated every morning. Each article and video comes with a short Chinese guide and an evidence card: every fact and quote points to the exact place in the source, one tap away. For an article you found yourself, paste its link and get the same guide and evidence card on the spot. The reader decides whether it is worth their time.

**[Live demo](https://signal-app-blush.vercel.app)** · Built for phone and iPad (add it to the home screen to use it like an app). The interface is in Chinese.

| Articles | Guide and evidence card | Listening, bilingual | Videos, picture mode |
|---|---|---|---|
| ![The articles list: today's lead item and the daily additions](assets/screenshots/01-articles.jpg) | ![An article: the Chinese guide, section guide and the button to read the original](assets/screenshots/02-article.jpg) | ![The player reading the English original, with an AI translation under each passage](assets/screenshots/03-player.jpg) | ![A video in picture mode: YouTube's preview pictures, the guide read aloud, the quotes](assets/screenshots/04-video.jpg) |

## What it solves

| Pain point | What Signal does |
|---|---|
| Too much AI content; no way to tell before opening whether it is worth the time | A two- or three-sentence Chinese guide first, then an evidence card: the facts, the actual quotes, any promotion, where claims come from, who it suits |
| AI summaries can make things up | Every fact and quote links to its exact place in the source (a timestamp in a video, a sentence in an article); quotes a model writes are checked word for word against the source and dropped if they do not match |
| The best material is in English and slow to read | The Chinese guide comes first; the English original can show a Chinese line under each passage (AI translation) or be read aloud in a natural voice |
| YouTube and overseas sites are out of reach (mainland China) | Card pictures are stored as small copies on the site; videos have a picture mode that shows YouTube's own preview pictures and reads the guide and quotes aloud, playing on its own like a short-video feed; it is the default in mainland China time zones |
| An article you found yourself needs a quick judgement too | Paste any article link: a guide and evidence card by the same rules, on the spot, and the full text readable in place |
| Only spare minutes | Built for phone and iPad; listen without looking, with a mini player that follows you between tabs |

## Why I built it

There is more AI content than anyone can watch or read, and much of it is thin: repackaged news, tutorials that never run anything, product names read wrong. The best first-hand material (lab blogs, researchers' posts, long interviews) is mostly in English. Signal picks a few items each day and shows what the source actually contains before you spend time on it: a two- or three-sentence guide; the facts and short quotes, each linked to the timestamp or sentence it comes from; any promotion in it; where its claims come from; and who it suits. No score, no ranking; the conclusion is the reader's.

## What it does

### Articles, guides and evidence cards

Posts (X), long-form articles and podcasts; two or three new cards every morning at 08:00 Beijing time. An article opens to a short Chinese guide, then its evidence card: a section guide, the key quotes, who it suits, where its claims come from, and any promotion. Every fact and quote has a "原文↗" link. Tap 听导读 and the sentence being read changes colour, with a floating player following you.

<table><tr><td align="center" valign="top"><img src="assets/screenshots/article-guide.jpg" width="240" alt="The guide and section guide"><br><sub>The guide and section guide</sub></td><td align="center" valign="top"><img src="assets/screenshots/article-readalong.jpg" width="240" alt="Listening: the sentence being read is highlighted"><br><sub>Listening: the sentence being read is highlighted</sub></td><td align="center" valign="top"><img src="assets/screenshots/article-evidence.jpg" width="240" alt="Evidence card: quotes, audience, sources"><br><sub>Evidence card: quotes, audience, sources</sub></td></tr></table>

### Read the original side by side

Tap any "原文↗" and the original opens in a drawer at the bottom, scrolled to that passage and highlighted, without leaving Signal. The drawer stays at any height: the Chinese guide above, the English original below. Visitors can read the opening (about 500 words), then follow a link to the original site.

<table><tr><td align="center" valign="top"><img src="assets/screenshots/reader-passage.jpg" width="240" alt="At the quoted passage, highlighted"><br><sub>At the quoted passage, highlighted</sub></td><td align="center" valign="top"><img src="assets/screenshots/reader-half.jpg" width="240" alt="Half height: guide and original side by side"><br><sub>Half height: guide and original side by side</sub></td><td align="center" valign="top"><img src="assets/screenshots/reader-end.jpg" width="240" alt="End of the excerpt: continue on the original site"><br><sub>End of the excerpt: continue on the original site</sub></td></tr></table>

### Listening: natural voice, bilingual, backgrounds

The Chinese guide or the English original, read aloud in a natural voice (Google Chirp 3 HD). A mini player follows you between tabs and tucks into a disc at the edge; the full player opens on the read-along text, and with 译 on each English passage gets a Chinese line under it (AI translation). The background can be a plain colour, an openly licensed photo, or your own picture.

<table><tr><td align="center" valign="top"><img src="assets/screenshots/listen-minibar.jpg" width="240" alt="The mini player follows you"><br><sub>The mini player follows you</sub></td><td align="center" valign="top"><img src="assets/screenshots/listen-bilingual.jpg" width="240" alt="English original, Chinese line under it"><br><sub>English original, Chinese line under it</sub></td><td align="center" valign="top"><img src="assets/screenshots/listen-background.jpg" width="240" alt="Backgrounds: photos or your own picture"><br><sub>Backgrounds: photos or your own picture</sub></td></tr></table>

### Paste a link

Tap the link icon at the top of Articles and paste any article's link: in about a minute you get a guide and evidence card by the same rules, marked "AI 即时分析". You can close the panel and read something else meanwhile; a notice says when it is ready. Every quote the model writes is checked word for word against the article and dropped if it does not match; the full text reads in place, and the result is kept under 我的 · 分析.

<table><tr><td align="center" valign="top"><img src="assets/screenshots/paste-panel.jpg" width="240" alt="Paste a link"><br><sub>Paste a link</sub></td><td align="center" valign="top"><img src="assets/screenshots/paste-working.jpg" width="240" alt="Reading the article, writing the guide"><br><sub>Reading the article, writing the guide</sub></td><td align="center" valign="top"><img src="assets/screenshots/paste-card.jpg" width="240" alt="The result: an on-the-spot guide and evidence card"><br><sub>The result: an on-the-spot guide and evidence card</sub></td></tr></table>

### Videos: picture mode or video

One video per screen (YouTube and Bilibili); swipe to change. A switch at the top right chooses: **video** plays it; **picture mode** shows YouTube's own preview pictures as a swipeable slideshow and reads the Chinese guide aloud on its own, or the card's English quotes, like a short-video feed, and works where YouTube cannot be reached (the default in mainland China time zones). A chapter progress bar; the evidence card pulls up with the video still in view.

<table><tr><td align="center" valign="top"><img src="assets/screenshots/video-reading.jpg" width="240" alt="Picture mode: pictures while the guide is read"><br><sub>Picture mode: pictures while the guide is read</sub></td><td align="center" valign="top"><img src="assets/screenshots/video-evidence.jpg" width="240" alt="The evidence card pulled up, video above"><br><sub>The evidence card pulled up, video above</sub></td></tr></table>

### Events

AI events by country (China, UK, US), then city. London is fetched automatically; Beijing, Shanghai, Shenzhen, Hangzhou, New York and Silicon Valley are curated by hand.

<table><tr><td align="center" valign="top"><img src="assets/screenshots/events-list.jpg" width="240" alt="Events"><br><sub>Events</sub></td><td align="center" valign="top"><img src="assets/screenshots/events-place.jpg" width="240" alt="Two-step place picker"><br><sub>Two-step place picker</sub></td><td align="center" valign="top"><img src="assets/screenshots/events-detail.jpg" width="240" alt="An event"><br><sub>An event</sub></td></tr></table>

### Me (我的)

An overview of saved articles, videos and events, and the articles you had Signal analyse, kept in the browser. A long press on any list card saves, unsaves or hides it; a swipe from the left edge goes back.

<table><tr><td align="center" valign="top"><img src="assets/screenshots/mine-overview.jpg" width="240" alt="Saved overview"><br><sub>Saved overview</sub></td><td align="center" valign="top"><img src="assets/screenshots/mine-press.jpg" width="240" alt="Long press: unsave"><br><sub>Long press: unsave</sub></td></tr></table>

### Pictures and iPad

Each picture is placed by its shape and edge colour (filled with its own background, shown whole, or cropped only when small). Small copies of the pictures cards show (share images, account pictures, YouTube preview pictures) are kept on the site, so they appear quickly on any network, with the original address as a fallback.

On iPad the list and the open article sit side by side, and the article can widen to full width; in landscape the tab bar becomes a rail on the left and the video's evidence card sits beside the video.

![iPad landscape: the rail on the left, the list and the article side by side](assets/screenshots/ipad.jpg)

## How I built it

I built Signal with Claude Code, in small reviewed steps: I set the direction, judge the result on my phone, and decide when something is not right yet; the AI writes the code and investigates causes. [docs/design/](docs/design/) keeps the record of that work, including a day of feedback quoted in full ([2026-12-03](docs/design/2026-12-03-owner-feedback.md)) and a before-and-after redesign ([quality pass](docs/design/2026-12-03-quality-pass.md)). These documents are in Chinese.

The product rules live in [docs/prd.md](docs/prd.md) and `CLAUDE.md`. Each technical question was tested before building on it, with the findings in [docs/spikes/](docs/spikes/): whether Bilibili subtitles are reachable, whether "jump to the sentence" works in WeChat, how to read YouTube transcripts, how to handle podcasts. The daily article cards are drafted by a scheduled cloud run ([docs/daily-routine.md](docs/daily-routine.md)) and checked by a script that matches every quote and anchor against the source; video cards are still made by hand.

Signal started as a London event finder. That part remains as the events tab, now limited to AI events.

## Status

A working prototype. The cards on the live site are published without the planned human review (the owner's choice, recorded in the PRD); fields marked "AI 建议" or "AI 判断" are AI judgements. The next step is watching 3 to 5 target readers use it (PRD §4).

---

## Developer notes

### Running locally
The page fetches JSON files, so it must be served over HTTP; opening `index.html` via `file://` fails.

```bash
npm run serve         # python3 -m http.server 8000, then open http://localhost:8000
```

To try it on a phone on the same Wi-Fi, bind to the computer's LAN address, e.g. `python3 -m http.server 8767 --bind 192.168.1.101`. `image-check.html` lists which image hosts load on the current network.

`npm run dev` serves the app and refreshes the London event sources every 30 minutes (`FETCH_INTERVAL_MS` changes the interval, `AUTO_FETCH=0` serves only).

### Cards and the daily update
- Hand-made cards are written in the git-ignored `research/` folder and exported with `node scripts/videos/export-m0-cards.mjs` to `data/videos.published.json` (the live data), which also checks missing fields, provenance values, timestamps and anchors. The data format is in [docs/plan-videos-tab.md](docs/plan-videos-tab.md) §5.
- Every day at 08:00 Beijing time a cloud run publishes 2 to 3 article cards following [docs/daily-routine.md](docs/daily-routine.md), in `content/daily/YYYY-MM-DD.md`, checked by `node scripts/daily/check-card.mjs <file>`.
- `node scripts/thumbs/build.mjs` makes the small copies of the pictures published cards show (`assets/thumbs/`, listed in `data/thumbs.json`); the daily run calls it too. Run `npm install` first (it uses sharp).

### Server (Vercel functions, `api/`)
| File | What it does | Environment |
|---|---|---|
| `fulltext.js` | Reading drawer: fetches the body live when opened, stores nothing. Visitors get the opening (about 500 words); the whole text needs a key | `SIGNAL_READ_KEY`; `SIGNAL_GUEST_KEYS` (`key:YYYY-MM-DD,…`, back to the excerpt after that day) |
| `tts.js` | Natural voice (Google Chirp 3 HD): article guides and originals, video guides and quotes | `GOOGLE_TTS_KEY`; optional `GOOGLE_TTS_VOICE_ZH` / `_EN` / `_QUOTES` |
| `translate.js` | 译: translates the passages a reader is reading, stores nothing, daily limit per address | uses `ZHIPU_API_KEY` |
| `analyze.js` | Paste a link | `ZHIPU_API_KEY` (Zhipu's free GLM model), or `ANTHROPIC_API_KEY` (key holders only) |
| `img.js` | Picture relay: only pictures named on published cards, stores nothing | none |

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
├── articles.js, .css          # articles tab, article page, reading drawer, player
├── videos.js, .css            # videos feed, shared player, picture mode, evidence layout
├── styles.css, script.js      # events, search, shared layout
├── saved.js, saved-store.js   # 我的 (Me)
├── press-menu.js, edge-back.js, img-timeout.js, frame.js
├── api/                       # Vercel functions (table above)
├── lib/article.js             # shared server code: extraction, passages, signatures, limits
├── content/daily/             # daily article cards (Markdown)
├── data/                      # published cards, events, thumbnail list
├── assets/                    # screenshots, backgrounds (bg/, sources in CREDITS.md), thumbnails (thumbs/)
├── docs/                      # PRD, plans, spikes, design records (Chinese)
└── scripts/                   # export, daily check, thumbnails, event connectors
```
