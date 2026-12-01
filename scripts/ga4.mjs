#!/usr/bin/env node
// Website analytics -> snapshot.analytics {status, days, daily:[{date, sessions, users}], total}
// (The dashboard stores this but does not chart it yet.)
//  GA4:  node scripts/ga4.mjs --brand my-business --property 123456789
//        Credentials: GOOGLE_SERVICE_ACCOUNT_FILE (add its email as a Viewer on the GA4 property) or the OAuth variables.
//  CSV:  node scripts/ga4.mjs --brand my-business --from-csv stats.csv      columns: date,sessions,users
//        (for Plausible, Umami, Cloudflare Web Analytics or anything else you can export as daily numbers)
import { readFileSync } from "node:fs";
import { parseArgs, loadBrand, saveSection, secret, die, getJson, parseCsv, iso, addDays } from "./lib.mjs";
import { googleToken } from "./google-auth.mjs";

const args = parseArgs();
const days = Number(args.days || 28);
const brand = loadBrand(args);
let daily, total, source;

if (args["from-csv"]) {
  const rows = parseCsv(readFileSync(args["from-csv"], "utf8"));
  const byDate = new Map(rows.filter((r) => /^\d{4}-\d{2}-\d{2}/.test(r.date || "")).map((r) => [r.date.slice(0, 10), r]));
  if (!byDate.size) die("no rows with a date column in YYYY-MM-DD form");
  const end = new Date([...byDate.keys()].sort().pop() + "T00:00:00Z");
  daily = [];
  for (let i = days - 1; i >= 0; i--) { const d = iso(addDays(end, -i)), r = byDate.get(d); daily.push({ date: d, sessions: Number(r?.sessions) || 0, users: Number(r?.users) || 0 }); }
  total = { sessions: daily.reduce((a, d) => a + d.sessions, 0), users: Number(args.total_users) || Math.max(...daily.map((d) => d.users)) };
  source = "Exported daily numbers (CSV). total.users is the largest single day unless you pass --total_users.";
} else {
  const property = String(args.property || secret("GA4_PROPERTY_ID") || die("give --property <GA4 property id (numbers only)> or set GA4_PROPERTY_ID")).replace(/^properties\//, "");
  const token = await googleToken("https://www.googleapis.com/auth/analytics.readonly");
  const base = secret("GA4_API_BASE") || "https://analyticsdata.googleapis.com/v1beta";
  const report = (body) => getJson(`${base}/properties/${encodeURIComponent(property)}:runReport`, { method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: JSON.stringify(body) });
  const dateRanges = [{ startDate: `${days}daysAgo`, endDate: "yesterday" }];
  const metrics = [{ name: "sessions" }, { name: "totalUsers" }];
  const [byDay, whole] = await Promise.all([
    report({ dateRanges, dimensions: [{ name: "date" }], metrics, orderBys: [{ dimension: { dimensionName: "date" } }], limit: 1000 }),
    report({ dateRanges, metrics }),
  ]);
  const m = new Map((byDay.rows || []).map((r) => { const v = r.dimensionValues[0].value; return [`${v.slice(0, 4)}-${v.slice(4, 6)}-${v.slice(6, 8)}`, r.metricValues]; }));
  daily = [];
  for (let i = days; i >= 1; i--) { const d = iso(addDays(new Date(), -i)), v = m.get(d); daily.push({ date: d, sessions: Number(v?.[0].value) || 0, users: Number(v?.[1].value) || 0 }); }
  const w = whole.rows?.[0]?.metricValues;
  total = { sessions: Number(w?.[0].value) || 0, users: Number(w?.[1].value) || 0 };
  source = "Google Analytics 4 Data API";
}
saveSection(brand, "analytics", { status: "ok", asOf: null, source, days, daily, total });
