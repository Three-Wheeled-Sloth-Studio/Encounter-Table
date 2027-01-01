import { readdirSync } from "node:fs";
import { join, relative } from "node:path";

const IGNORE = new Set([".git", "node_modules", "dist", ".local"]);
const seen = new Map();
const collisions = [];

function walk(dir, root) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (IGNORE.has(entry.name)) continue;
    const full = join(dir, entry.name);
    const rel = relative(root, full).replace(/\\/g, "/");
    const key = rel.toLowerCase();
    if (seen.has(key)) {
      collisions.push([seen.get(key), rel]);
    } else {
      seen.set(key, rel);
    }
    if (entry.isDirectory()) walk(full, root);
  }
}

walk(process.cwd(), process.cwd());
if (collisions.length > 0) {
  console.error("Case-only path collisions detected:", collisions);
  process.exit(1);
}
console.log(`Case-collision check passed (${seen.size} paths).`);
