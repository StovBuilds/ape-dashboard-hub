#!/usr/bin/env node
// Checks a brand file against SCHEMA.md. Used by tools/build.mjs; also runnable on its own:
//   node tools/validate.mjs data/my-business.json
import { readFileSync } from "node:fs";

const SECTIONS = ["reach", "site", "reviews", "ai", "gsc", "crawlers", "pages", "keywords"];
const STATUSES = new Set(["ok", "not_connected", "error"]);
const num = (v) => typeof v === "number" && Number.isFinite(v);

export function validate(b) {
  const e = [];
  if (!b || typeof b !== "object") return ["not a JSON object"];
  if (b.schema !== 1) e.push('"schema" must be 1');
  if (!b.brand || !/^[a-z0-9-]+$/.test(b.brand.id || "")) e.push("brand.id must be lower-case letters, digits and dashes");
  if (!b.brand?.name) e.push("brand.name is required");
  const s = b.snapshot;
  if (!s || typeof s !== "object") return [...e, "snapshot is required"];
  for (const k of SECTIONS) {
    const v = s[k];
    if (v === undefined) continue; // missing = not connected
    if (!STATUSES.has(v?.status)) { e.push(`snapshot.${k}.status must be ok, not_connected or error`); continue; }
    if (v.status !== "ok") continue;
    if (k === "reach") {
      if (!num(v.spacingKm)) e.push("reach.spacingKm must be a number");
      for (const [i, q] of (v.queries || []).entries()) {
        if (!q.query) e.push(`reach.queries[${i}].query is required`);
        if (!Array.isArray(q.cells) || !q.cells.length) e.push(`reach.queries[${i}].cells must list the search points`);
        else for (const c of q.cells) if (!num(c.r) || !num(c.c) || !num(c.km) || !(c.rank === null || num(c.rank))) { e.push(`reach.queries[${i}].cells: each needs r, c, km and rank (number or null)`); break; }
        if (!Array.isArray(q.bands)) e.push(`reach.queries[${i}].bands is required (tools/derive.mjs fills it)`);
      }
      if (!(v.queries || []).length) e.push("reach.queries needs at least one search");
    }
    if (k === "site" && !num(v.score)) e.push("site.score must be a number");
    if (k === "reviews" && (!num(v.rating) || !num(v.count))) e.push("reviews.rating and reviews.count must be numbers");
    if (k === "ai" && !Array.isArray(v.questions)) e.push("ai.questions must be a list");
    if (k === "gsc" && !Array.isArray(v.daily)) e.push("gsc.daily must be a list");
    if (k === "crawlers" && !Array.isArray(v.daily)) e.push("crawlers.daily must be a list");
    if (k === "keywords" && !Array.isArray(v.items)) e.push("keywords.items must be a list");
  }
  return e;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  let bad = 0;
  for (const f of process.argv.slice(2)) {
    const errs = validate(JSON.parse(readFileSync(f, "utf8")));
    console.log(errs.length ? `✗ ${f}\n  ${errs.join("\n  ")}` : `✓ ${f}`);
    bad += errs.length ? 1 : 0;
  }
  process.exit(bad ? 1 : 0);
}
