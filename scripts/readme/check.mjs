// Which README boards may be out of date: a board whose watched files (boards.json "watch") changed after the
// board's picture was last committed, or have uncommitted changes. Regenerate those with shoot.mjs.
//
//   node scripts/readme/check.mjs
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(fileURLToPath(new URL(".", import.meta.url)), "../..");
const git = (...a) => execFileSync("git", a, { cwd: ROOT, encoding: "utf8" }).trim();
const when = f => +git("log", "-1", "--format=%ct", "--", f) || 0;
const boards = JSON.parse(readFileSync(join(ROOT, "scripts/readme/boards.json"), "utf8")).boards;
const shots = readdirSync(join(ROOT, "assets/screenshots"));
let stale = 0;
for (const [name, b] of Object.entries(boards)) {
  const pic = shots.find(f => new RegExp(`^${name}(?:-v\\d+|-[0-9a-f]{8})?\\.zh\\.jpg$`).test(f));
  const made = pic ? when(`assets/screenshots/${pic}`) : 0;
  const changed = b.watch.filter(f => when(f) > made || git("status", "--porcelain", "--", f));
  if (!pic || changed.length) { stale++; console.log(`${name}: ${pic ? `changed since its picture: ${changed.join(", ")}` : "no picture yet"}`); }
}
console.log(stale ? `\n${stale} board(s) to regenerate: node scripts/readme/shoot.mjs <name>` : "All boards are newer than the pages they show.");
