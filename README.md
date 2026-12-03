# Signal

A selection of frontier AI content for Chinese-first readers, with new articles every morning: articles, posts, podcasts and videos, each with a short Chinese guide and an evidence card that points to the exact place in the source. Plus AI events in seven cities.

**[Live demo](https://signal-app-blush.vercel.app)** · Prototype for phone and iPad (add it to the home screen to use it like an app), Chinese interface

![Signal: the 文章 tab, with guide cards for a post, a long-form article and a podcast (before the 2026-12-03 redesign)](assets/screenshot-articles.jpg)

## Why I built it

There is more AI content than anyone can watch or read, and much of it is thin: repackaged news, tutorials that never run anything, product names read wrong. The best first-hand material (lab blogs, researchers' posts, long interviews) is mostly in English. Signal picks a few items a week and, for each one, shows what the source actually contains before you spend time on it: a two-sentence guide, then the facts and short quotes with a link to the timestamp or sentence they come from, the promotion in it, where its claims come from, and who it suits. It gives no score; the reader decides.

## What it does

- **文章 (Articles)**: posts (X), long-form articles and podcasts, with new cards added every morning. The day's lead item gets a large picture, the rest are compact rows; each row says when the source was published (昨天发布, 2 周前发布). Search narrows the list as you type. An article opens to its guide and evidence card; "原文↗" opens the original at the quoted sentence in a reading drawer that can stay at any height, so the Chinese guide and the English original can be read side by side.
- **Listening**: the Chinese guide or the English original, read in a natural voice (Google Chirp 3 HD), in a mini player that follows you between tabs (and tucks into a disc at the edge) and a full player with read-along text. With 译 on, each English passage gets a Chinese line under it (AI translation, made on request). The player takes its colour from the article's picture (green, blue, purple or brown).
- **视频 (Videos)**: one video per screen (YouTube and Bilibili). Swipe anywhere to change video. Videos start playing on their own, through one shared player, so sound allowed once on an iPhone holds for the next videos. A chapter progress bar fills as the video plays, and a card under it shows the chapter now playing. The evidence card is pulled up from the bottom while the video stays in view. There is a fullscreen button.
- **活动 (Events)**: AI events by country (China, UK, US), then by city, chosen in a two-step place picker. London comes from automatic connectors; Beijing, Shanghai, Shenzhen, Hangzhou, New York and Silicon Valley are curated by hand.
- **我的 (Me)**: an overview of what you saved (counts, upcoming events, rows of articles and videos), the articles you had Signal analyse, and a short note on what Signal is; 全部 opens the full lists. Kept in the browser. A long press on a list card opens a small menu (收藏 / 不感兴趣).
- **Pictures**: each picture is placed according to its shape and edge colour (filled with its own background colour, shown whole, or cropped only when small), and linked rather than copied. When a network cannot reach a picture's host, the lead picture is fetched once through the site's own relay before another article takes the lead slot.
- **iPad**: the list and the open article sit side by side; the article can widen to fill the screen.

## How I built it

I built Signal with Claude Code, in small reviewed steps: I set the direction, judge the result on my phone, and decide when something is not right yet; the AI writes the code and investigates causes. [docs/design/](docs/design/) keeps the record of that work, including a day of feedback quoted in full ([2026-12-03](docs/design/2026-12-03-owner-feedback.md)) and a before-and-after redesign ([quality pass](docs/design/2026-12-03-quality-pass.md)).

The product rules live in [docs/prd.md](docs/prd.md) (Chinese) and `CLAUDE.md`; each technical question was tested before building on it, with the findings in [docs/spikes/](docs/spikes/): whether Bilibili subtitles are reachable, whether "jump to the sentence" works in WeChat, how to read YouTube transcripts, how to handle podcasts. Article cards for the daily update are drafted by a scheduled cloud run ([docs/daily-routine.md](docs/daily-routine.md)) and checked by a script that matches every quote and anchor against the source; video cards are still made by hand.

Signal started as a London event finder. That part remains as the events tab, now limited to AI events.

## Status

A working prototype. The cards on the live site are published without the planned human review (the owner's choice, recorded in the PRD); fields marked "AI 建议" or "AI 判断" are AI judgements. The next step is watching 3 to 5 target readers use it (PRD §4).

---

## Developer notes

## Running locally
The front-end fetches JSON files, so it must be served over HTTP — opening `index.html` via `file://` will fail.

```bash
npm run serve         # python3 -m http.server 8000
# then visit http://localhost:8000
```

To try it on a phone on the same Wi-Fi, bind to the computer's LAN address, e.g. `python3 -m http.server 8767 --bind 192.168.1.101`. `image-check.html` lists which image hosts load on the current network.

### Article and video cards
Cards are written by hand in the git-ignored `research/` folder. Export them with:

```bash
node scripts/videos/export-m0-cards.mjs
```

This writes `data/videos.local.json` (git-ignored) and `data/videos.published.json` (served on the live site), and checks each card (missing fields, provenance values, timestamps and anchors). The data format is in [docs/plan-videos-tab.md](docs/plan-videos-tab.md) §5; `data/videos.sample.json` is a fictional example.

### Reading drawer
A blog post or article's 读原文 button opens the text in a bottom drawer instead of leaving Signal. `api/fulltext.js` (a Vercel function) fetches the original page when it is opened, extracts the body with Readability and returns it; nothing is stored. Visitors get the opening (about 500 words) and a link to continue on the original site. The full text needs a key, set in the Vercel project's environment variables:

- `SIGNAL_READ_KEY`: the owner's key.
- `SIGNAL_GUEST_KEYS`: keys for interviewers, each with its last valid day (Beijing time), e.g. `abc123:2027-01-31,def456:2027-02-15`. After that day the link falls back to the excerpt.

Open the site once with `#readkey=<key>` on a device to save the key (`#readkey=off` removes it). A home-screen app has its own storage: there, tap the 精选文章 title five times to enter the key. Redeploy after changing the variables.

### Listening voice (Google Chirp 3 HD)
`api/tts.js` turns a passage into speech with Google Cloud Text-to-Speech. To set it up: in a Google Cloud project, enable the Cloud Text-to-Speech API (billing must be on; the first million characters a month of Chirp 3 HD voices are free), create an API key restricted to that API, and add it to the Vercel project as `GOOGLE_TTS_KEY`, then redeploy. Voices can be changed with `GOOGLE_TTS_VOICE_ZH` / `GOOGLE_TTS_VOICE_EN` (default `cmn-CN-Chirp3-HD-Aoede`, `en-US-Chirp3-HD-Aoede`). Visitors hear the guide and the original's opening in this voice too; the whole original needs a read key. Without the key, listening uses the device's own voice.

### Paste a link
A link button in the 文章 header: anyone can paste any article's URL (with the free model, visitors get 8 a day per address; with Claude, key holders only) and `api/analyze.js` fetches it, asks a model for a guide and evidence card by the daily-card rules (Zhipu's free GLM model if `ZHIPU_API_KEY` is set, else Claude with `ANTHROPIC_API_KEY`), checks every quote and anchor word for word against the article, and returns the card; its 读原文 opens the reading drawer with the whole text, in reader mode, since the reader brought the article themselves (nothing is stored on the server; the last 30 stay on the device, under 我的 · 分析). Set `ZHIPU_API_KEY` (or `ANTHROPIC_API_KEY`) in the Vercel project's environment variables and redeploy; `ZHIPU_MODEL` overrides the Zhipu model (default `glm-4-flash-250414`).

### Picture relay
`api/img.js` fetches a card's picture live and passes it on, for networks that cannot reach the picture's host (some VPNs cannot reach Hugging Face's CDN, for example). The page only asks for it after loading the picture directly has failed. Only pictures named on a published card are relayed, nothing is stored, and shared caches are told not to keep it.

### Daily article cards
A scheduled cloud run publishes 2 to 3 article cards at 08:00 Beijing time, following [docs/daily-routine.md](docs/daily-routine.md). Cards go in `content/daily/YYYY-MM-DD.md`; `node scripts/daily/check-card.mjs <file>` checks them, and the exporter above adds them to the published data.

### Curated events
`data/events.curated.json` holds the hand-picked AI events for cities without a connector. Only what the listing shows is recorded; unknown times and prices are left out.

For automatic local refresh of the London events, use the Node preview server instead:


```bash
npm run dev
```

`npm run dev` serves the app at `http://localhost:8000`, runs `npm run fetch` once on startup, then refreshes external sources every 30 minutes. The browser also re-reads `data/events.json` every 5 minutes, so new data appears without a manual page refresh.

You can tune the interval:

```bash
FETCH_INTERVAL_MS=900000 npm run dev   # 15 minutes
AUTO_FETCH=0 npm run dev               # serve only, no source refresh
```

## Refreshing real data
Real-source connectors live in `scripts/connectors/`. Each one normalizes upstream records into the same `data/events.json` schema and namespaces its IDs (e.g. `kcl:...` for King's, `lse:...`, `ucl:...`, `mu:...` for Meetup) so sources can be refreshed independently.

```bash
npm run fetch
```

Each run drops the connector's namespaced entries from `data/events.json` and re-fetches them fresh. The app now displays only real connector-backed events.

### KCL connector
Runs automatically — no credentials needed. Fetches `kcl.ac.uk/events/events-calendar?date=YYYY-M` for the current month and the next month, extracts the embedded `window.REDUX_DATA` JSON the React SPA server-renders, and normalizes ~15 events per month.

Tune behaviour in `data/sources/kcl.json` (e.g. `monthsAhead: 3` to widen the window).

### Imperial connector
Runs automatically — no credentials needed. One HTTP request to `imperial.ac.uk/events/`. Imperial's listing is fully server-rendered with semantic markup (`<a title="…"><h3 class="title"><time datetime="ISO">`), so the connector parses ~24 cards per fetch and ~20 survive the past-event filter.

Tune behaviour in `data/sources/imperial.json`.

### LSE and UCL connectors
Run automatically — no credentials needed. LSE follows configured event listing pages and keeps high-signal AI, data science, health, healthcare, and digital health events. UCL follows configured high-signal detail URLs for AI and healthcare-related university events.

Tune behaviour in `data/sources/lse.json` and `data/sources/ucl.json`.

### Feed ranking
Events are ranked by their normalized `match` score. The app ignores demo seed IDs and only displays connector-backed events with source-prefixed IDs.

### Connecting Meetup (optional)
Without credentials the script logs `meetup: skipped` and leaves Meetup entries (if any from a previous run) alone — the rest of the fetch continues. To enable, set up the signed-JWT (server-to-server) flow:

1. Generate an RSA keypair at the project root:
   ```bash
   openssl genpkey -algorithm RSA -out meetup-private.pem -pkeyopt rsa_keygen_bits:2048
   openssl rsa -in meetup-private.pem -pubout -out meetup-public.pem
   ```
   `meetup-private.pem` is ignored by git via `.gitignore`.
2. Sign in to Meetup and visit https://secure.meetup.com/meetup_api/. Create an OAuth consumer, upload `meetup-public.pem`, and note the `client_id`, the `kid` assigned to the key, and your own member id.
3. Copy `.env.example` to `.env` and fill in the four values.
4. Edit `data/sources/meetup-groups.json` to list the London Meetup group `urlname`s you want to follow. The urlname is the slug after `meetup.com/` in the group's URL.
5. Run `npm run fetch`.

## File Structure
```text
signal-app/
├── CLAUDE.md, AGENTS.md  # rules for the AI (kept identical)
├── README.md
├── index.html            # all screens; bottom nav 文章 · 视频 · 活动 · 我的
├── styles.css, script.js # events (活动), search, saved events, shared layout
├── articles.js, .css     # 文章 tab, article page, reading drawer, listening player
├── videos.js, .css       # 视频 feed, shared player, evidence card layout
├── saved.js, saved-store.js   # 我的 (saved items)
├── press-menu.js         # long-press menu on list cards
├── frame.js, img-timeout.js   # event posters shown whole; images that hang count as failed
├── edge-back.js          # swipe from the left edge to go back
├── manifest.webmanifest
├── image-check.html      # which image hosts load on this device
├── api/                  # Vercel functions
│   ├── fulltext.js       # reading drawer: the article body, fetched live
│   ├── tts.js            # listening: Google Chirp 3 HD voice
│   └── img.js            # picture relay
├── lib/article.js        # shared by fulltext and tts
├── content/daily/        # daily article cards (Markdown)
├── data/
│   ├── events.json           # London, from connectors
│   ├── events.curated.json   # other cities, by hand
│   ├── videos.published.json # exported cards (live site)
│   ├── videos.sample.json
│   └── sources/              # connector settings
├── docs/                     # PRD, plans, spikes, design records (Chinese)
├── scripts/
│   ├── videos/export-m0-cards.mjs
│   ├── daily/                # sources and the card checker for the daily run
│   ├── design/compare.py     # before/after boards for the design records
│   ├── fetch.mjs
│   ├── connectors/           # Imperial, KCL, LSE, UCL, Royal Society, Turing, Wellcome, Meetup
│   └── lib/
├── assets/
│   ├── screenshot-articles.jpg  # before the 2026-12-03 redesign
│   └── screenshot-home.webp     # the earlier events-only version
└── .github/workflows/update-events.yml
```
