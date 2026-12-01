# CLAUDE.md

Keep `AGENTS.md` identical to this file except for its first heading (it is the copy Codex reads).

## What Signal is

Signal helps people decide what is worth their time. It has two strands:

1. **Events (live).** London public events from university and institution sites, normalised by per-source connectors in `scripts/connectors/` and refreshed twice a day by GitHub Actions. Front end: `index.html`, `styles.css`, `script.js` (vanilla JS, mobile web).
2. **AI content evidence cards (in planning).** For Chinese AI videos (Bilibili first): a short guide summary plus an evidence card listing what the transcript actually contains, with timestamps, so a reader can judge a video before watching it. Shown one video per screen with a marked timeline (PRD §6.3). No score.

Signal is not a ticketing platform and does not rank creators.

## Current stage

Milestone **M0** of [`docs/prd-v0.md`](docs/prd-v0.md): hand-made sample cards and a private prototype, no pipeline code yet. The Videos tab in Signal is planned in [`docs/plan-videos-tab.md`](docs/plan-videos-tab.md). Read the PRD before any evidence-card work; it is the source of truth for scope, fields and rules. Transcript findings and their limits are in [`docs/spikes/`](docs/spikes/).

## Evidence-card rules (summary of PRD §6 and §8)

- **Only what the transcript says.** Every fact and quote carries a timestamp that matches the transcript within 10 seconds. Never add details the source lacks (units, versions, paraphrases of unclear words). If a field has nothing, write that the transcript does not mention it.
- **Transcript corrections** go in square brackets and must be sound-alike corrections, not paraphrases. Log the original in the review log.
- **Three layers:** facts (extracted), inference (marked as AI judgement, with the quote it rests on, reviewed by a human), conclusion (left to the user; never on the card).
- **Provenance** takes one of four values: citable source / mentioned but not findable / no source / not applicable (own experiment, demo or tutorial). For mixed videos, use the part with the longest running time and state the time ranges. Still one value when claims differ in source: add "some claims have no source" (or "mentioned but not findable") with those claims' timestamps; no per-claim values.
- **Publish date** is followed by "X months ago" (whole months, counted on the display day; hand-made cards state the day used). Past 12 months, add the fixed notice that data and products may have changed; never a content-specific judgement.
- **Promotion info** is a fact field: invite codes, discounts, perks, sign-up or purchase prompts, from transcript and description. Perks traded for engagement (comment, like, follow to get materials) count as promotion. Prompts to join a fan group, follow or sign up count too; say whether the same thing is available without doing so. A creator's first-person "we" about a product's features is listed under promotion as a quote, without inferring the relationship. Paid or sign-up steps a tutorial needs (top up an API, register a free tier) go in the content, not promotion, unless they carry a code, discount or referral link. Record a creator's own "no ads" claim as a quote. A personal recommendation alone is not promotion, nor is content from a brand-named account without such prompts. Never infer "paid" or "advert".
- **Summary** is a guide of two or three sentences: only what the card's timestamped entries support (keep those timestamps in the data), no judgement words such as "worth watching".
- **Publisher** is the account name only; never infer whether it is official, an institution or a brand.
- No scores, stars, rankings, or words like "low quality".
- Cards are published only after human review.

## Privacy and copyright

- This repository is **public**.
- `research/` is git-ignored and holds private material that names real creators and quotes their videos (M0 cards, transcripts, review logs). Never move it into tracked paths, never quote it in commits, issues or PRs.
- Do not store audio; delete it after transcription. Show only short quotes with timestamp links, never full transcripts.

## Technical notes

- Bilibili subtitles need login; the working path is anonymous audio + local Whisper with a glossary prompt. Some CDN nodes return HTTP 567 without a `Range` header. Details in the spike doc.
- The planned pipeline is a fixed workflow (transcribe → correct names → verify names → extract → check quotes → review), not an agent; only a later "trace the English source" step may need an agent loop.
- Planned stack for the pipeline: TypeScript, Claude SDK, zod-validated structured output, per-step logs, a hand-labelled eval set.

## Running the events app

`npm run serve` (static) or `npm run dev` (serves and refreshes sources). Must be served over HTTP; `file://` breaks `fetch`. Details in `README.md`.

## Working style

- Inspect files, explain the plan, and say what will be preserved and what will change before any large change.
- Prefer small, clear steps over rewrites; avoid overengineering.
- Do not redesign the existing UI or change the product concept without asking.
- Write user-facing project docs in Chinese unless asked otherwise; code, commits and PR descriptions in English.
