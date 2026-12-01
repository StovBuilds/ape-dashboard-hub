#!/usr/bin/env node
// Google Search Console -> snapshot.quickWins (searches you nearly win, with one action each)
//   node scripts/quickwins.mjs --brand my-business --site sc-domain:example.com --terms "example plumbing,example"
// --terms: your brand names, comma separated. Branded searches are left out of the lists and charted separately.
// Credentials: the same as scripts/gsc.mjs.
import { parseArgs, loadBrand, saveSection, secret, die, getJson } from "./lib.mjs";
import { googleToken } from "./google-auth.mjs";
import { quickWins } from "./lib/quickwins.mjs";

const args = parseArgs();
const site = args.site || secret("GSC_SITE") || die("give the property: --site sc-domain:example.com (or https://www.example.com/), or set GSC_SITE");
const brandTerms = String(args.terms || secret("BRAND_TERMS") || "").split(",").map((t) => t.trim()).filter(Boolean);
const brand = loadBrand(args);
const base = secret("GSC_API_BASE") || "https://www.googleapis.com/webmasters/v3";
const token = await googleToken("https://www.googleapis.com/auth/webmasters.readonly");
const gsc = (property, startDate, endDate, dimensions, { rowLimit = 1000, ...extra } = {}) =>
  getJson(`${base}/sites/${encodeURIComponent(property)}/searchAnalytics/query`, {
    method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify({ startDate, endDate, dimensions, rowLimit, type: "web", ...extra }),
  }).then((r) => r.rows || []);

saveSection(brand, "quickWins", await quickWins({ gsc, property: site, brandTerms }));
