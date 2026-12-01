// Shared helper for the connect scripts. No dependencies, Node 18+.
//   - parseArgs:   --key value, --key=value, --flag, repeatable keys
//   - loadBrand / saveSection: read data/<brand-id>.json, replace ONE section, write it back
//   - secret:      read a secret from the environment or a local .env file (never printed)
import { readFileSync, writeFileSync, existsSync, readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

export function parseArgs(argv = process.argv.slice(2), { multi = [] } = {}) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith("--")) { out._.push(a); continue; }
    let [k, v] = a.slice(2).split(/=(.*)/s, 2);
    if (v === undefined) {
      const next = argv[i + 1];
      if (next !== undefined && !next.startsWith("--")) { v = next; i++; } else v = true;
    }
    if (multi.includes(k)) (out[k] ||= []).push(v); else out[k] = v;
  }
  return out;
}

export const die = (msg) => { console.error(`Error: ${msg}`); process.exit(1); };

// ---- brand file -------------------------------------------------------------
export function brandPath(args) {
  if (args.file) return resolve(String(args.file));
  const dir = join(ROOT, "data");
  if (args.brand) return join(dir, `${args.brand}.json`);
  const files = existsSync(dir)
    ? readdirSync(dir).filter((f) => f.endsWith(".json") && !f.endsWith(".town.json") && !f.startsWith("example-")) : [];
  if (files.length === 1) return join(dir, files[0]);
  return die("say which brand file to use: --brand <brand-id> (reads data/<brand-id>.json) or --file <path>");
}

export function loadBrand(args) {
  const file = brandPath(args);
  if (!existsSync(file)) die(`${file} not found`);
  const data = JSON.parse(readFileSync(file, "utf8"));
  data.snapshot ||= {};
  return { file, data };
}

// Replaces exactly one section, stamps its asOf, keeps everything else.
export function saveSection({ file, data }, name, section) {
  section.asOf = new Date().toISOString();
  data.snapshot[name] = section;
  writeFileSync(file, JSON.stringify(data, null, 1) + "\n");
  console.log(`Updated "${name}" in ${file}`);
  console.log("Now run:  node tools/build.mjs");
}

// ---- secrets ----------------------------------------------------------------
let envFile;
function readEnvFile() {
  if (envFile) return envFile;
  envFile = {};
  for (const dir of [process.cwd(), ROOT]) {
    const p = join(dir, ".env");
    if (!existsSync(p)) continue;
    for (const line of readFileSync(p, "utf8").split(/\r?\n/)) {
      const m = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
      if (!m) continue;
      let v = m[2];
      if (/^(".*"|'.*')$/.test(v)) v = v.slice(1, -1);
      if (!(m[1] in envFile)) envFile[m[1]] = v;
    }
  }
  return envFile;
}

// secret("X") -> value or undefined. secret("X", true) -> value or exits with a plain message.
export function secret(name, required = false) {
  const v = process.env[name] ?? readEnvFile()[name];
  if (!v && required) die(`${name} is not set. Put it in your environment or in a .env file (see .env.example).`);
  return v || undefined;
}

// ---- small shared bits ---------------------------------------------------------
export const iso = (d) => d.toISOString().slice(0, 10);
export const addDays = (d, n) => new Date(d.getTime() + n * 864e5);
export const round = (n, dp = 0) => { const f = 10 ** dp; return Math.round((n + Number.EPSILON) * f) / f; };

export async function getJson(url, init = {}) {
  const res = await fetch(url, { signal: AbortSignal.timeout(60000), ...init });
  const text = await res.text();
  let body; try { body = JSON.parse(text); } catch { body = text; }
  if (!res.ok) {
    // Never echo the request (it may carry a key); show only the status and the API's own message.
    const msg = typeof body === "object" ? (body.error?.message || body.error || body.message || JSON.stringify(body).slice(0, 300)) : String(body).slice(0, 300);
    throw new Error(`${new URL(url).host} answered ${res.status}: ${typeof msg === "string" ? msg : JSON.stringify(msg)}`);
  }
  return body;
}

export function parseCsv(text) {
  const rows = []; let row = [], cell = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; }
    else if (ch === '"') q = true;
    else if (ch === ",") { row.push(cell); cell = ""; }
    else if (ch === "\n" || ch === "\r") { if (ch === "\r" && text[i + 1] === "\n") i++; row.push(cell); cell = ""; if (row.some((c) => c !== "")) rows.push(row); row = []; }
    else cell += ch;
  }
  row.push(cell); if (row.some((c) => c !== "")) rows.push(row);
  const head = (rows.shift() || []).map((h) => h.trim().toLowerCase().replace(/^﻿/, ""));
  return rows.map((r) => Object.fromEntries(head.map((h, i) => [h, (r[i] ?? "").trim()])));
}
