#!/usr/bin/env node
// Google Search Console -> snapshot.gsc
//   node scripts/gsc.mjs --brand my-business --site sc-domain:example.com
// Credentials: GOOGLE_SERVICE_ACCOUNT_FILE (service account) or GOOGLE_CLIENT_ID/SECRET + GOOGLE_REFRESH_TOKEN.
import { parseArgs, loadBrand, saveSection, secret, die, getJson, iso, addDays, round } from "./lib.mjs";
import { googleToken } from "./google-auth.mjs";

const args = parseArgs();
const site = args.site || secret("GSC_SITE") || die("give the property: --site sc-domain:example.com (or https://www.example.com/), or set GSC_SITE");
const days = Number(args.days || 28);
const brand = loadBrand(args);
const base = secret("GSC_API_BASE") || "https://www.googleapis.com/webmasters/v3";

const token = await googleToken("https://www.googleapis.com/auth/webmasters.readonly");
const query = (body) => getJson(`${base}/sites/${encodeURIComponent(site)}/searchAnalytics/query`, {
  method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: JSON.stringify(body),
}).then((r) => r.rows || []);

// Search Console data runs about 2-3 days behind.
const end = args.end ? new Date(args.end) : addDays(new Date(), -3);
const start = addDays(end, -(days - 1));
const prevEnd = addDays(start, -1), prevStart = addDays(prevEnd, -(days - 1));
const range = (s, e) => ({ startDate: iso(s), endDate: iso(e), type: "web" });

const [dailyRows, totals, prevTotals, queries, pages] = await Promise.all([
  query({ ...range(start, end), dimensions: ["date"], rowLimit: 1000 }),
  query({ ...range(start, end) }),
  query({ ...range(prevStart, prevEnd) }),
  query({ ...range(start, end), dimensions: ["query"], rowLimit: 10 }),
  query({ ...range(start, end), dimensions: ["page"], rowLimit: 10 }),
]);

const byDate = new Map(dailyRows.map((r) => [r.keys[0], r]));
const daily = [];
for (let i = 0; i < days; i++) {
  const d = iso(addDays(start, i)), r = byDate.get(d);
  daily.push({ date: d, clicks: r?.clicks ?? 0, impressions: r?.impressions ?? 0 });
}
const t = totals[0] || {}, p = prevTotals[0] || {};
saveSection(brand, "gsc", {
  status: "ok",
  property: site,
  days,
  clicks: t.clicks ?? 0,
  impressions: t.impressions ?? 0,
  ctr: round(t.ctr ?? 0, 4),
  position: round(t.position ?? 0, 1),
  prev: { clicks: p.clicks ?? 0, impressions: p.impressions ?? 0 },
  daily,
  topQueries: queries.map((r) => ({ query: r.keys[0], clicks: r.clicks, impressions: r.impressions, position: round(r.position, 1) })),
  topPages: pages.map((r) => ({ page: r.keys[0], clicks: r.clicks, impressions: r.impressions })),
});
