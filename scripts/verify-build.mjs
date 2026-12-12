#!/usr/bin/env node
/**
 * Post-build checks on dist/public:
 *  1. Tailwind opacity modifiers compiled (tokens are bare HSL channels). A token holding
 *     a full hsl() colour makes bg-primary/10 compile to NOTHING, silently.
 *  2. No server secret reached the client bundle: not the Directus service token's name,
 *     not its value (when set in the environment), and no secret-shaped keys.
 */
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "../dist/public");
const files = [];
(function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(p);
    else files.push(p);
  }
})(root);

let failed = false;
const fail = (msg) => {
  console.error(`✗ ${msg}`);
  failed = true;
};
const ok = (msg) => console.log(`✓ ${msg}`);

const css = files.filter((f) => f.endsWith(".css")).map((f) => fs.readFileSync(f, "utf8")).join("\n");
// [utility as written in source, CSS selector as emitted, token]
const checks = [
  ["bg-accent/10", ".bg-accent\\/10{", "accent"],
  ["bg-destructive/10", ".bg-destructive\\/10{", "destructive"],
  ["hover:bg-primary/90", ".hover\\:bg-primary\\/90:hover{", "primary"],
];
for (const [utility, selector, token] of checks) {
  const at = css.indexOf(selector);
  const body = at === -1 ? "" : css.slice(at, css.indexOf("}", at));
  if (new RegExp(`hsl\\(var\\(--${token}\\)\\s*/\\s*0?\\.\\d+\\)`).test(body)) ok(`${utility} compiled with an alpha channel: ${body.slice(selector.length)}`);
  else fail(`${utility} is missing or has no alpha — check that colour tokens hold bare HSL channels`);
}

// Every variable used as hsl(var(--x) / a) must hold BARE channels ("221 83% 53%"). A variable
// holding hsl(...) yields hsl(hsl(...) / .1): invalid, so the browser drops the declaration.
const colourVars = new Set([...css.matchAll(/hsl\(var\(--([\w-]+)\)/g)].map((m) => m[1]));
const bare = /^-?\d+(\.\d+)?(deg)?\s+\d+(\.\d+)?%\s+\d+(\.\d+)?%$/;
let defs = 0;
for (const m of css.matchAll(/--([\w-]+):\s*([^;}]+)/g)) {
  if (!colourVars.has(m[1])) continue;
  defs++;
  if (!bare.test(m[2].trim())) fail(`--${m[1]} is "${m[2].trim()}" — colour tokens must be bare HSL channels`);
}
if (defs < colourVars.size) fail(`some colour tokens are used but never defined`);
else ok(`${colourVars.size} colour tokens, ${defs} definitions (light + dark), all bare HSL channels`);

const needles = ["DIRECTUS_SERVICE_TOKEN", "DIRECTUS_ADMIN_TOKEN", "CLERK_SECRET_KEY", "CLERK_WEBHOOK_SIGNING_SECRET", "ANTHROPIC_API_KEY"];
for (const name of ["DIRECTUS_SERVICE_TOKEN", "DIRECTUS_ADMIN_TOKEN", "CLERK_SECRET_KEY", "ANTHROPIC_API_KEY"]) {
  if (process.env[name] && process.env[name].length >= 8) needles.push(process.env[name]);
}
const patterns = [/sk_(live|test)_[A-Za-z0-9]{10,}/, /whsec_[A-Za-z0-9+/=]{10,}/, /sk-ant-[A-Za-z0-9_-]{20,}/];
let scanned = 0;
for (const file of files) {
  if (!/\.(js|css|html|map|json|txt)$/.test(file)) continue;
  scanned++;
  const text = fs.readFileSync(file, "utf8");
  for (const n of needles) if (text.includes(n)) fail(`${path.relative(root, file)} contains a server secret (${n.startsWith("DIRECTUS") || n.includes("_") ? n : "a secret value"})`);
  for (const p of patterns) if (p.test(text)) fail(`${path.relative(root, file)} contains a secret-shaped string (${p})`);
}
ok(`scanned ${scanned} built files for server secrets${process.env.DIRECTUS_SERVICE_TOKEN ? " (including the live DIRECTUS_SERVICE_TOKEN value)" : ""}`);

if (failed) process.exit(1);
console.log("Build verified.");
