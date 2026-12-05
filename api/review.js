// Owner review (owner's decision, 2026-12-05): the daily run lists candidates (videos first) in data/review/queue.json,
// and the owner picks them in the app (我的 · 审核) instead of in a chat. Only the owner's key (SIGNAL_READ_KEY) is
// accepted here; guest keys and visitors get 403, and the page shows nothing to them.
//
// The queue is read and written on GitHub (env GITHUB_TOKEN: a fine-grained token with Contents read/write on this
// repository only; GITHUB_REPO defaults to Kris0320/signal-app), so a decision is seen at once and the next daily run
// reads it from the repo. vercel.json skips deploying commits that only touch data/review. The repo is public: the
// queue holds only public titles, links and the owner's short notes.
//
// GET  /api/review                                  header X-Signal-Key -> { items, writable }
// POST /api/review { id, decision: "make" | "skip" | null, note }   header X-Signal-Key -> { item }

import { readFileSync } from "node:fs";
import path from "node:path";
import { timingSafeEqual } from "node:crypto";

const FILE = "data/review/queue.json";
const REPO = process.env.GITHUB_REPO || "Kris0320/signal-app";
const BRANCH = process.env.GITHUB_BRANCH || "main";

const send = (res, status, body) => {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "private, no-store");
  res.end(JSON.stringify(body));
};
const owner = given => {
  const k = process.env.SIGNAL_READ_KEY;
  if (!k || typeof given !== "string" || !given) return false;
  const x = Buffer.from(given), y = Buffer.from(k);
  return x.length === y.length && timingSafeEqual(x, y);
};

const gh = (p, init = {}) => fetch(`https://api.github.com/repos/${REPO}/contents/${p}`, {
  ...init,
  headers: { Authorization: `Bearer ${process.env.GITHUB_TOKEN}`, Accept: "application/vnd.github+json", "User-Agent": "signal-review", ...(init.headers || {}) },
  signal: AbortSignal.timeout(15000),
});

async function load() {
  if (!process.env.GITHUB_TOKEN) {
    // Read-only: the copy deployed with the site.
    try { return { queue: JSON.parse(readFileSync(path.join(process.cwd(), FILE), "utf8")), sha: null }; }
    catch { return { queue: { items: [] }, sha: null }; }
  }
  const r = await gh(`${FILE}?ref=${BRANCH}`);
  if (r.status === 404) return { queue: { items: [] }, sha: null, missing: true };
  if (!r.ok) throw new Error(`github ${r.status}`);
  const j = await r.json();
  return { queue: JSON.parse(Buffer.from(j.content, "base64").toString("utf8")), sha: j.sha };
}

export default async function handler(req, res) {
  if (!owner(req.headers["x-signal-key"])) return send(res, 403, { error: "owner only" });
  try {
    if (req.method === "GET") {
      const { queue } = await load();
      return send(res, 200, { items: queue.items || [], writable: !!process.env.GITHUB_TOKEN });
    }
    if (req.method !== "POST") return send(res, 405, { error: "GET or POST" });
    if (!process.env.GITHUB_TOKEN) return send(res, 503, { error: "GITHUB_TOKEN is not set up" });

    const body = typeof req.body === "object" && req.body ? req.body : JSON.parse(req.body || "{}");
    const { id } = body;
    const decision = body.decision ?? null;
    if (typeof id !== "string" || !["make", "skip", null].includes(decision)) return send(res, 400, { error: "id and decision" });
    const note = typeof body.note === "string" ? body.note.trim().slice(0, 200) : "";

    // Read, change one item, write back with the sha read; if the daily run wrote in between, read again.
    for (let attempt = 0; attempt < 3; attempt++) {
      const { queue, sha } = await load();
      const item = (queue.items || []).find(x => x.id === id);
      if (!item) return send(res, 404, { error: "no such candidate" });
      if (item.done) return send(res, 409, { error: "already made" });
      item.decision = decision;
      item.note = note;
      item.decided = decision ? new Date().toISOString() : null;
      const content = Buffer.from(JSON.stringify(queue, null, 2) + "\n").toString("base64");
      const what = decision === "make" ? "make" : decision === "skip" ? "skip" : "undo";
      const r = await gh(FILE, {
        method: "PUT",
        body: JSON.stringify({ message: `Review: ${what} ${id}`, content, branch: BRANCH, ...(sha ? { sha } : {}) }),
      });
      if (r.ok) return send(res, 200, { item });
      if (r.status !== 409 && r.status !== 422) return send(res, 502, { error: `github ${r.status}` });
    }
    return send(res, 409, { error: "the queue kept changing; try again" });
  } catch (e) {
    return send(res, 502, { error: String(e.message || e).slice(0, 120) });
  }
}
