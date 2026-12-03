# Signal

A weekly selection of frontier AI content for Chinese-first readers: articles, posts, podcasts and videos, each with a short Chinese guide and an evidence card that points to the exact place in the source. Plus AI events in seven cities.

**[Live demo](https://signal-app-blush.vercel.app)** · Prototype, mobile layout, Chinese interface

![Signal: the 文章 tab, with guide cards for a post, a long-form article and a podcast](assets/screenshot-articles.jpg)

## Why I built it

There is more AI content than anyone can watch or read, and much of it is thin: repackaged news, tutorials that never run anything, product names read wrong. The best first-hand material (lab blogs, researchers' posts, long interviews) is mostly in English. Signal picks a few items a week and, for each one, shows what the source actually contains before you spend time on it: a two-sentence guide, then the facts and short quotes with a link to the timestamp or sentence they come from, the promotion in it, where its claims come from, and who it suits. It gives no score; the reader decides.

## What it does

- **文章 (Articles)**: posts (X), long-form articles and podcasts. Big cards when the source has a share image, compact rows otherwise. Each item opens to the original (an X post is embedded, a podcast plays from its RSS audio) with the evidence card under it; "原文↗" links jump to the quoted sentence. Short posts carry a full Chinese translation next to the embedded original. Articles can be listened to: the Chinese guide or the English original, with the device's own voice (nothing is generated or stored), in a mini player that stays while you browse and a full player with a progress bar, 15-second skips, previous/next passage and speed. On an iPad the list and the open article sit side by side.
- **视频 (Videos)**: one video per screen (YouTube and Bilibili), a timeline segmented by the card's timestamps (promotion in orange), and the evidence underneath. Tapping a time seeks the video.
- **活动 (Events)**: AI-related events by country (China, UK, US), each tagged with its city. London comes from automatic connectors; Beijing, Shanghai, Shenzhen, Hangzhou, New York and Silicon Valley are curated by hand.
- **收藏 (Saved)**: articles, videos and events in one place, kept in the browser. A long press on a list card opens a small menu with 收藏 / 不感兴趣.
- Pictures follow a fixed order (the source's own image, then the author's, then the platform's icon, else none), are linked rather than copied, and fall back after 5 seconds on networks that cannot reach them.

## How I built it

I built Signal with Claude Code, in small reviewed steps. The product rules live in [docs/prd.md](docs/prd.md) (Chinese) and `CLAUDE.md`; each technical question was tested before building on it, with the findings in [docs/spikes/](docs/spikes/): whether Bilibili subtitles are reachable, whether "jump to the sentence" works in WeChat, how to read YouTube transcripts, how to handle podcasts. The evidence cards are still hand-made; the pipeline that would draft them (transcribe, correct names, extract, check quotes, review) is planned in the PRD.

Signal started as a London event finder. That part remains as the events tab, now limited to AI events.

## Status

A working prototype. The cards on the live site are hand-made samples, published without the planned human review (the owner's choice, recorded in the PRD); fields marked "AI 建议" or "AI 判断" are AI judgements.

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
├── CLAUDE.md
├── README.md
├── brief.md
├── signal-standalone.html
├── AGENTS.md
├── index.html            # all screens; bottom nav 文章 · 视频 · 活动 · 收藏
├── styles.css, script.js # events (活动), search, saved events, shared layout
├── articles.js, .css     # 文章 tab and article page
├── videos.js, .css       # 视频 feed and the shared evidence layout
├── saved.js, saved-store.js, swipe.js, img-timeout.js
├── manifest.webmanifest
├── image-check.html      # which image hosts load on this device
├── package.json
├── .env.example
├── data/
│   ├── events.json           # London, from connectors
│   ├── events.curated.json   # other cities, by hand
│   ├── videos.published.json # exported cards (live site)
│   ├── videos.sample.json
│   └── sources/
│       ├── imperial.json
│       ├── kcl.json
│       ├── lse.json
│       ├── ucl.json
│       └── meetup-groups.json
├── docs/                     # PRD, plans, spikes, image credits (Chinese)
├── scripts/
│   ├── videos/export-m0-cards.mjs
│   ├── fetch.mjs
│   ├── connectors/
│   │   ├── imperial.mjs
│   │   ├── kcl.mjs
│   │   ├── lse.mjs
│   │   ├── ucl.mjs
│   │   ├── royal-society.mjs
│   │   ├── turing.mjs
│   │   ├── wellcome.mjs
│   │   └── meetup.mjs
│   └── lib/
│       ├── meetup-auth.mjs
│       └── duration.mjs
├── assets/
│   ├── screenshot-articles.jpg
│   └── screenshot-home.webp  # the earlier events-only version
└── .github/workflows/update-events.yml
