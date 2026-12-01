// Guard for the PUBLIC template repo: fails if anything that looks like real business data or a
// credential is about to be published. Your own private copy doesn't need this (CI skips it
// outside StovBuilds/ape-dashboard-hub); run it by hand any time: node tools/check-public.mjs
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const fail = [];
const DATA = "data";
const generated = new Set(["hub-data.js"]);

for (const f of readdirSync(DATA)) {
  const p = join(DATA, f);
  if (statSync(p).isDirectory()) { if (f === "private") continue; fail.push(`${p}/: no folders in data/ in the public repo`); continue; }
  if (generated.has(f)) continue;
  if (!f.startsWith("example-")) { fail.push(`${p}: only example-*.json demo files belong in the public repo`); continue; }
  if (f.endsWith(".json") && !f.endsWith(".town.json")) {
    const b = JSON.parse(readFileSync(p, "utf8")).brand || {};
    if (b.fictional !== true) fail.push(`${p}: brand.fictional must be true`);
    if (!/\.(test|example|invalid)$/.test(b.domain || "")) fail.push(`${p}: brand.domain must end .test, .example or .invalid`);
  }
}

// Credential-shaped strings anywhere in tracked text files
const secretRes = [
  [/sk-(?:proj-|ant-)?[A-Za-z0-9_-]{20,}/, "API key (OpenAI/Anthropic style)"],
  [/AIza[0-9A-Za-z_-]{35}/, "Google API key"],
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, "private key"],
  [/"type"\s*:\s*"service_account"/, "Google service account file"],
  [/1\/\/0[0-9A-Za-z_-]{30,}/, "Google refresh token"],
  [/ghp_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,}/, "GitHub token"],
];
const skip = /(^|\/)(node_modules|\.git)(\/|$)|\.(png|jpe?g|webp|avif|gif|woff2?|ttf|ico|pdf)$/i;
(function walk(dir) {
  for (const f of readdirSync(dir)) {
    const p = dir === "." ? f : join(dir, f);
    if (skip.test(p)) continue;
    if (statSync(p).isDirectory()) { walk(p); continue; }
    if (p === "tools/check-public.mjs") continue;
    const t = readFileSync(p, "utf8");
    for (const [re, what] of secretRes) if (re.test(t)) fail.push(`${p}: looks like a ${what}`);
  }
})(".");

if (fail.length) { console.error("Not safe to publish:\n- " + fail.join("\n- ")); process.exit(1); }
console.log("check-public: OK (demo data only, no credentials found)");
