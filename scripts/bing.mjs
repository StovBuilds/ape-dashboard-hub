#!/usr/bin/env node
// Bing Webmaster Tools -> snapshot.bing (same shape as gsc). The dashboard charts gsc today; bing is stored beside it.
//   node scripts/bing.mjs --brand my-business --site https://www.example.com/
// Needs BING_WEBMASTER_API_KEY.
import { parseArgs, loadBrand, saveSection, secret, die, getJson, iso, addDays, round } from "./lib.mjs";

const args = parseArgs();
const site = args.site || secret("BING_SITE") || die("give the site exactly as verified in Bing Webmaster Tools: --site https://www.example.com/ (or set BING_SITE)");
const key = secret("BING_WEBMASTER_API_KEY", true);
const days = Number(args.days || 28);
const brand = loadBrand(args);
const base = secret("BING_API_BASE") || "https://ssl.bing.com/webmaster/api.svc/json";

const call = async (method) => {
  const r = await getJson(`${base}/${method}?${new URLSearchParams({ apikey: key, siteUrl: site })}`);
  return r.d || [];
};
// Bing dates look like "/Date(1700000000000-0000)/".
const day = (s) => { const m = /Date\((-?\d+)/.exec(s || ""); return m ? iso(new Date(Number(m[1]))) : null; };

const [traffic, queryStats] = await Promise.all([call("GetRankAndTrafficStats"), call("GetQueryStats")]);

const end = addDays(new Date(), -1), start = addDays(end, -(days - 1));
const prevEnd = addDays(start, -1), prevStart = addDays(prevEnd, -(days - 1));
const inRange = (d, s, e) => d >= iso(s) && d <= iso(e);

const byDate = new Map();
for (const r of traffic) { const d = day(r.Date); if (d) byDate.set(d, r); }
const daily = [];
for (let i = 0; i < days; i++) {
  const d = iso(addDays(start, i)), r = byDate.get(d);
  daily.push({ date: d, clicks: r?.Clicks ?? 0, impressions: r?.Impressions ?? 0 });
}
const sum = (rows, k) => rows.reduce((a, r) => a + (r[k] || 0), 0);
const prevRows = [...byDate].filter(([d]) => inRange(d, prevStart, prevEnd)).map(([, r]) => ({ clicks: r.Clicks, impressions: r.Impressions }));
const clicks = sum(daily, "clicks"), impressions = sum(daily, "impressions");

// GetQueryStats gives one row per query per period: add them up for the window.
const q = new Map();
for (const r of queryStats) {
  const d = day(r.Date); if (!d || !inRange(d, start, end)) continue;
  const e = q.get(r.Query) || { query: r.Query, clicks: 0, impressions: 0, pos: 0 };
  e.clicks += r.Clicks || 0; e.impressions += r.Impressions || 0; e.pos += (r.AvgImpressionPosition ?? r.AvgClickPosition ?? 0) * (r.Impressions || 0);
  q.set(r.Query, e);
}
const topQueries = [...q.values()].sort((a, b) => b.clicks - a.clicks || b.impressions - a.impressions).slice(0, 10)
  .map((e) => ({ query: e.query, clicks: e.clicks, impressions: e.impressions, position: e.impressions ? round(e.pos / e.impressions, 1) : null }));
const allImp = [...q.values()].reduce((a, e) => a + e.impressions, 0);
const position = allImp ? round([...q.values()].reduce((a, e) => a + e.pos, 0) / allImp, 1) : null;

saveSection(brand, "bing", {
  status: "ok", property: site, days, clicks, impressions,
  ctr: impressions ? round(clicks / impressions, 4) : 0, position,
  prev: { clicks: sum(prevRows, "clicks"), impressions: sum(prevRows, "impressions") },
  daily, topQueries,
});
