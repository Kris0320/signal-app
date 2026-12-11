// Check one daily card against the source text it was written from (PRD §6, §6.4).
//
// Every {a:phrase} anchor and every English quote 「...」 must appear word for word in the source (ignoring case,
// spacing and curly quotes); the card must have the required fields. Exits 1 on any problem, so the daily run
// never publishes a card with an invented quote.
//
// Usage: node scripts/daily/check-card.mjs content/daily/2026-12-03.md D20261203-1 /tmp/source.txt

import { readFileSync } from "node:fs";

const [file, id, sourcePath] = process.argv.slice(2);
if (!file || !id || !sourcePath) {
  console.error("usage: check-card.mjs <cards.md> <card id> <source text>");
  process.exit(2);
}
const norm = s => s.replace(/[’‘]/g, "'").replace(/[“”]/g, '"').replace(/\*/g, "").replace(/\s+/g, " ").trim().toLowerCase();
const source = norm(readFileSync(sourcePath, "utf8"));
const part = readFileSync(file, "utf8").split(/\n(?=## D\d{8}-\d+\. )/).find(p => p.startsWith(`## ${id}.`));
if (!part) { console.error(`card ${id} not found in ${file}`); process.exit(1); }

const problems = [];
for (const field of ["基本信息", "形式", "类型", "导读", "分节导读", "推广信息", "具体内容", "关键原话", "出处", "适合谁"]) {
  if (!new RegExp(`\\*\\*${field}\\*\\*`).test(part)) problems.push(`missing field ${field}`);
}
// Domains (owner, 2026-12-11): one or two from the fixed list (same list in scripts/videos/export-m0-cards.mjs).
const DOMAINS = ["模型研究", "AI 编程与智能体", "产品与设计", "硬件与算力", "机器人", "商业与行业", "政策与安全"];
const dom = (part.match(/^\*\*领域\*\*[^：\n]*：(.+)$/m) || [])[1];
if (!dom) problems.push("missing field 领域");
else {
  const ds = dom.split(/[、,，]\s*/).map(x => x.trim()).filter(Boolean);
  if (!ds.length || ds.length > 2) problems.push("领域 needs one or two values");
  for (const d of ds) if (!DOMAINS.includes(d)) problems.push(`领域 not in the list: ${d}`);
}
if (!/\[原文\]\(https?:/.test(part)) problems.push("no [原文](url) link in 基本信息");
// Section guide: each entry is "heading：Chinese sentences{a:phrase}", at most two sentences, one anchor.
const guide = (part.split(/\*\*分节导读\*\*[^\n]*\n/)[1] || "").split(/\n\s*\n/)[0].split("\n").filter(l => l.startsWith("- "));
if (part.includes("**分节导读**") && guide.length < 2) problems.push("section guide needs one entry per section (at least 2)");
for (const l of guide) {
  if (!/^- [^：]+：/.test(l)) problems.push(`section guide entry without a heading: ${l.slice(0, 40)}`);
  if (!/\{a:[^}]+\}/.test(l)) problems.push(`section guide entry without an anchor: ${l.slice(0, 40)}`);
  if ((l.replace(/\{a:[^}]*\}/g, "").match(/[。！？]/g) || []).length > 2) problems.push(`section guide entry longer than two sentences: ${l.slice(0, 40)}`);
}
const anchors = [...part.matchAll(/\{a:([^}]+)\}/g)].map(m => m[1]);
if (anchors.length < 3) problems.push(`only ${anchors.length} anchors; each fact needs one`);
for (const a of anchors) if (!source.includes(norm(a))) problems.push(`anchor not in source: ${a.slice(0, 70)}`);
for (const m of part.matchAll(/「([^」]*[A-Za-z][^」]*)」/g)) {
  if (!source.includes(norm(m[1]))) problems.push(`quote not in source: ${m[1].slice(0, 70)}`);
}
// Term explanations (owner, 2026-12-11): optional; each term must be written exactly as the card above uses it, so the
// page can underline it there. They are AI background, never facts, so they carry no anchor.
const [above, termsPart] = part.split(/\*\*名词解释\*\*[^\n]*\n/);
if (termsPart) {
  const terms = termsPart.split(/\n\s*\n/)[0].split("\n").filter(l => l.startsWith("- "));
  if (terms.length > 8) problems.push(`${terms.length} terms; at most 8`);
  for (const l of terms) {
    const m = l.match(/^- ([^：]+)：(.+)$/);
    if (!m) { problems.push(`term entry not "term：explanation": ${l.slice(0, 40)}`); continue; }
    if (!above.toLowerCase().includes(m[1].trim().toLowerCase())) problems.push(`term not used in the card: ${m[1]}`);
    if (/\{a:/.test(m[2])) problems.push(`term explanation with an anchor (it is not from the source): ${m[1]}`);
  }
}
if (/值得一看|值得看|必看|低质量|优质|推荐阅读/.test(part)) problems.push("judgement words (PRD §6: no verdicts on the card)");

if (problems.length) {
  console.error(`${id}: ${problems.length} problem(s)\n- ` + problems.join("\n- "));
  process.exit(1);
}
console.log(`${id}: ok (${anchors.length} anchors, quotes verified)`);
