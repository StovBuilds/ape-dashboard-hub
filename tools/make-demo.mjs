#!/usr/bin/env node
// Writes the demo brand: data/example-plumbing.json (the dashboard data, see SCHEMA.md) and
// data/example-plumbing.town.json (a made-up town for the 3D clay map views).
//
// EVERYTHING HERE IS FICTIONAL. "Example Plumbing Co.", the town of Fernley Cross, every rival business,
// every number. The town's coordinates sit in the English Channel on purpose, so they can't be anyone's address.
// The output is deterministic: running it twice gives the same files.
//
//   node tools/make-demo.mjs
import { writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { analyse, weekly } from "../scripts/lib/quickwins.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(ROOT, "data");
mkdirSync(OUT, { recursive: true });

// small seeded PRNG so the demo never changes between runs
let seed = 20261201;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
const pick = (a) => a[Math.floor(rnd() * a.length)];
const day = (start, i) => new Date(Date.parse(start + "T00:00:00Z") + i * 864e5).toISOString().slice(0, 10);
const sum = (a) => a.reduce((s, v) => s + v, 0);
const wave = (n, base, amp, ph) => Array.from({ length: n }, (_, i) =>
  Math.max(0, Math.round(base + amp * Math.sin(i / 2.7 + ph) + i * base * 0.012 + ((i % 7 === 5 || i % 7 === 6) ? -amp * 0.6 : amp * 0.2) + rnd() * 4)));

const AS_OF = "2026-11-30T07:00:00Z";
const CENTRE = { lat: 50.2, lng: -1.6 }; // open sea, on purpose
const SPACING = 3; // km between search points
const NAME = "Example Plumbing Co.";

const RIVALS = [
  { name: "Brightwater Plumbing", rating: 4.6, reviews: 112, side: [1, 0] },     // strong to the east
  { name: "Kingfisher Plumbing & Heating", rating: 4.9, reviews: 41, side: [0, 1] }, // north
  { name: "Oakway Drains", rating: 4.3, reviews: 88, side: [-1, -1] },          // south-west
  { name: "Fernley Gas & Boilers", rating: 4.7, reviews: 29, side: [0, -1] },   // south
  { name: "Swift Flow Plumbers", rating: 4.4, reviews: 57, side: [-1, 0.4] },   // west
];

const QUERIES = [
  { query: "plumber near me", reach: 5.0 },     // the km out to which the client is usually first
  { query: "emergency plumber", reach: 3.2 },
];

function grid({ query, reach }) {
  const cells = [];
  for (let r = -3; r <= 3; r++) for (let c = -3; c <= 3; c++) {
    const km = Math.hypot(r, c) * SPACING;
    const lat = CENTRE.lat - (r * SPACING) / 111.32 /* r < 0 is north, as in the real grid tool */, lng = CENTRE.lng + (c * SPACING) / (111.32 * Math.cos(CENTRE.lat * Math.PI / 180));
    // which rival is strongest in this direction
    const scored = RIVALS.map((v) => ({ v, s: (v.side[0] * c - v.side[1] * r) / (Math.hypot(...v.side) || 1) + rnd() * 1.2 }))
      .sort((a, b) => b.s - a.s);
    let rank;
    if (km <= reach) rank = 1;
    else if (km <= reach + 3) rank = rnd() < 0.35 ? 1 : 2 + Math.floor(rnd() * 6);
    else if (km <= reach + 4.5) rank = rnd() < 0.5 ? 8 + Math.floor(rnd() * 10) : null;
    else rank = null;
    const first = rank === 1 ? null : scored[0].v.name;
    cells.push({ r, c, km: +km.toFixed(1), lat: +lat.toFixed(5), lng: +lng.toFixed(5), rank, empty: false, first,
      top3: rank === 1 ? [NAME, scored[0].v.name, scored[1].v.name] : [scored[0].v.name, rank === 2 ? NAME : scored[1].v.name, rank === 3 ? NAME : scored[2].v.name] });
  }
  const byKm = new Map();
  for (const x of cells) { const k = Math.round(x.km); const b = byKm.get(k) || { km: k, points: 0, first: 0, top3: 0, found: 0 }; b.points++; if (x.rank === 1) b.first++; if (x.rank && x.rank <= 3) b.top3++; if (x.rank) b.found++; byKm.set(k, b); }
  const bands = [...byKm.values()].sort((a, b) => a.km - b.km);
  const allFirst = bands.filter((b) => b.first === b.points).map((b) => b.km);
  let horizonKm = null; for (const b of bands) { if (b.first === b.points) horizonKm = b.km; else break; }
  const foundBands = bands.filter((b) => b.found > 0);
  const lastFoundKm = foundBands.length ? foundBands[foundBands.length - 1].km : null;
  const goneKm = bands.find((b) => lastFoundKm !== null && b.km > lastFoundKm)?.km ?? null;
  const tally = (pred) => {
    const m = new Map(); for (const x of cells) if (pred(x) && x.first) m.set(x.first, (m.get(x.first) || 0) + 1);
    return [...m].sort((a, b) => b[1] - a[1]).map(([name, points]) => { const v = RIVALS.find((y) => y.name === name); return { name, rating: v.rating, reviews: v.reviews, points }; });
  };
  const competitors = [
    { name: NAME, isClient: true, points: cells.filter((x) => x.rank).length, first: cells.filter((x) => x.rank === 1).length, top3: cells.filter((x) => x.rank && x.rank <= 3).length,
      avgRank: +(sum(cells.filter((x) => x.rank).map((x) => x.rank)) / Math.max(1, cells.filter((x) => x.rank).length)).toFixed(1), rating: 4.8, reviews: 63 },
    ...RIVALS.map((v) => {
      const top = cells.filter((x) => x.top3.includes(v.name));
      return { name: v.name, isClient: false, points: top.length + Math.floor(rnd() * 6), first: cells.filter((x) => x.first === v.name).length, top3: top.length,
        avgRank: +(1.5 + rnd() * 4).toFixed(1), rating: v.rating, reviews: v.reviews };
    }).sort((a, b) => b.first - a.first),
  ];
  void allFirst;
  return { query, cells, bands, first: cells.filter((x) => x.rank === 1).length, top3: cells.filter((x) => x.rank && x.rank <= 3).length,
    found: cells.filter((x) => x.rank).length, horizonKm, lastFoundKm, goneKm,
    firstInstead: tally((x) => x.rank === null), firstElsewhere: tally((x) => x.rank !== 1), competitors };
}

const queries = QUERIES.map(grid);

const site = {
  status: "ok", asOf: AS_OF, domain: "example-plumbing.test", score: 81, summary: { pass: 5, warn: 2, fail: 1 },
  source: "Free website check (adaptprogressevolve.com/website-check)",
  checks: [
    { id: "loads", name: "Loads for search engines and AI assistants", status: "pass", detail: "Home page returned 200 to a search crawler and to an AI crawler.", fix: "Nothing to do." },
    { id: "robots", name: "AI crawlers allowed in robots.txt", status: "fail", detail: "robots.txt blocks GPTBot and ClaudeBot.", fix: "Remove the Disallow lines for AI crawlers you want to be found by." },
    { id: "llms", name: "llms.txt", status: "warn", detail: "No /llms.txt found.", fix: "Add /llms.txt: a short plain-text summary of who you are, where you work and what you do." },
    { id: "sitemap", name: "Sitemap", status: "pass", detail: "sitemap.xml lists 14 pages.", fix: "Nothing to do." },
    { id: "meta", name: "Title and meta description on every page", status: "warn", detail: "3 of 14 pages have no meta description.", fix: "Write one sentence per page saying what it is for." },
    { id: "schema", name: "Structured data", status: "pass", detail: "Found Plumber (LocalBusiness), WebSite.", fix: "Nothing to do." },
    { id: "noindex", name: "Accidental noindex", status: "pass", detail: "No page is marked noindex.", fix: "Nothing to do." },
    { id: "nojs", name: "Text readable without JavaScript", status: "pass", detail: "Main text is in the HTML.", fix: "Nothing to do." },
  ],
};

const reviews = { status: "ok", asOf: AS_OF, source: "Google Business Profile", rating: 4.8, count: 63, gained30d: 4,
  rival: { name: "Brightwater Plumbing", rating: 4.6, reviews: 112, points: queries[0].firstInstead[0]?.points ?? 0 } };

const ENGINES = ["chatgpt", "claude", "gemini", "perplexity"];
const AIQ = [
  ["Best plumber in Fernley Cross", [1, 1, 0, 1], ["Brightwater Plumbing", "Kingfisher Plumbing & Heating"]],
  ["Emergency plumber open now near Fernley Cross", [1, 0, 0, 1], ["Brightwater Plumbing", "Swift Flow Plumbers"]],
  ["Who can fix a leaking boiler today in Fernley Cross?", [0, 0, 0, 1], ["Fernley Gas & Boilers"]],
  ["Affordable plumber for a dripping tap", [1, 0, 0, 0], ["Swift Flow Plumbers"]],
  ["Local plumber with good reviews for a bathroom refit", [0, 0, 0, 0], ["Kingfisher Plumbing & Heating", "Brightwater Plumbing"]],
  ["Blocked drain, who should I call in Fernley Cross?", [0, 0, 0, 0], ["Oakway Drains"]],
];
const ai = { status: "ok", asOf: AS_OF, engines: ENGINES, source: "Each question asked once per assistant, web search on.",
  questions: AIQ.map(([q, hits, others]) => ({ q, results: Object.fromEntries(ENGINES.map((e, i) => [e, { named: !!hits[i], position: hits[i] ? 1 + Math.floor(rnd() * 3) : null, brands: hits[i] ? [NAME, ...others.slice(0, 1)] : others }])) })) };
ai.answers = ai.questions.length * ENGINES.length;
ai.named = sum(ai.questions.map((q) => Object.values(q.results).filter((r) => r.named).length));

const clicks = wave(28, 9, 3, 1), imps = clicks.map((c) => c * 41 + Math.floor(rnd() * 80));
const gsc = { status: "ok", property: "sc-domain:example-plumbing.test", days: 28, clicks: sum(clicks), impressions: sum(imps), ctr: +(sum(clicks) / sum(imps)).toFixed(4), position: 11.8,
  prev: { clicks: Math.round(sum(clicks) * 0.84), impressions: Math.round(sum(imps) * 0.9) },
  daily: clicks.map((v, i) => ({ date: day("2026-11-02", i), clicks: v, impressions: imps[i] })),
  topQueries: [["plumber fernley cross", 61, 840, 2.1], ["emergency plumber fernley cross", 33, 610, 3.4], ["boiler repair near me", 18, 1900, 9.6], ["blocked drain fernley", 9, 330, 6.2], ["bathroom fitter fernley cross", 6, 410, 12.8]]
    .map(([query, c, i, position]) => ({ query, clicks: c, impressions: i, position })),
  topPages: [["/", 120, 3100], ["/emergency-plumber", 58, 1450], ["/boiler-repair", 31, 2200], ["/bathrooms", 12, 900]]
    .map(([p, c, i]) => ({ page: "https://example-plumbing.test" + p, clicks: c, impressions: i })) };

const reads = wave(30, 22, 8, 2), total = sum(reads), train = Math.round(total * 0.41), search = Math.round(total * 0.42), user = total - train - search;
const crawlers = { status: "ok", days: 30, total, prevTotal: Math.round(total * 0.86), byTier: { train, search, user },
  byBot: [["GPTBot", "train", Math.round(train * 0.6)], ["ClaudeBot", "train", train - Math.round(train * 0.6)], ["OAI-SearchBot", "search", Math.round(search * 0.5)],
    ["PerplexityBot", "search", search - Math.round(search * 0.5)], ["ChatGPT-User", "user", Math.round(user * 0.75)], ["Claude-User", "user", user - Math.round(user * 0.75)]]
    .map(([bot, tier, n]) => ({ bot, tier, reads: n })),
  daily: reads.map((n, i) => ({ date: day("2026-11-01", i), reads: n })),
  topPages: [["/", Math.round(total * 0.3)], ["/emergency-plumber", Math.round(total * 0.18)], ["/llms.txt", 0], ["/boiler-repair", Math.round(total * 0.12)], ["/areas/fernley-cross", Math.round(total * 0.08)]]
    .filter((x) => x[1] > 0).map(([path, n]) => ({ path, reads: n })) };

const pages = { status: "ok", sitemap: "https://example-plumbing.test/sitemap.xml", total: 14,
  recent: [["/blog/when-to-replace-a-boiler", "2026-11-21"], ["/areas/east-fernley", "2026-11-12"], ["/emergency-plumber", "2026-10-30"]].map(([p, lastmod]) => ({ url: "https://example-plumbing.test" + p, lastmod })) };

const keywords = { status: "ok", source: "Ranked keywords (UK)", total: 38, top3: 6, top10: 15,
  items: [["plumber fernley cross", 170, 2, "/"], ["emergency plumber fernley cross", 90, 3, "/emergency-plumber"], ["boiler repair fernley cross", 70, 7, "/boiler-repair"],
    ["blocked drain fernley cross", 40, 5, "/drains"], ["bathroom fitter fernley cross", 50, 13, "/bathrooms"], ["plumber near me", 4400, 18, "/"]]
    .map(([keyword, volume, position, p]) => ({ keyword, volume, position, url: "https://example-plumbing.test" + p })) };

// Website traffic + Bing (Dec 2026). Their own generator, so the sections above and the town stay byte-identical.
let seed2 = 4242;
const rnd2 = () => ((seed2 = (seed2 * 1664525 + 1013904223) >>> 0) / 2 ** 32);
const vis = Array.from({ length: 90 }, (_, i) => Math.round(14 + i * 0.12 + 5 * Math.sin(i / 3.1) + (i % 7 >= 5 ? -5 : 2) + rnd2() * 4));
const tDaily = vis.map((v, i) => ({ date: day("2026-09-01", i), sessions: v, pageviews: Math.round(v * (1.5 + rnd2() * 0.4)) }));
const win = (a, b) => tDaily.slice(a, b).reduce((t, d) => ({ pageviews: t.pageviews + d.pageviews, sessions: t.sessions + d.sessions }), { pageviews: 0, sessions: 0 });
const last30 = win(60, 90);
const traffic = { status: "ok", asOf: AS_OF, days: 30, source: "First-party analytics (demo data)", ...last30, last30, prev: win(30, 60), signups: null, daily: tDaily,
  topPages: [["/", 0.34], ["/emergency-plumber", 0.19], ["/boiler-repair", 0.12], ["/areas/fernley-cross", 0.07], ["/contact", 0.06], ["/bathrooms", 0.04]].map(([path, f]) => ({ path, pageviews: Math.round(last30.pageviews * f) })),
  referrers: [["https://www.google.com/", 0.22], ["https://www.bing.com/", 0.03], ["https://chatgpt.com/", 0.02], ["https://www.facebook.com/", 0.02]].map(([referrer, f]) => ({ referrer, pageviews: Math.round(last30.pageviews * f) })),
  devices: [["mobile", 0.68], ["desktop", 0.29], ["tablet", 0.03]].map(([device, f]) => ({ device, pageviews: Math.round(last30.pageviews * f) })),
  aiReferrals: { total: 9, byAssistant: [{ assistant: "ChatGPT", visits: 6 }, { assistant: "Perplexity", visits: 2 }, { assistant: "Claude", visits: 1 }] } };
const bClicks = clicks.map((c) => Math.max(0, Math.round(c * 0.12 + rnd2() * 1.2 - 0.4)));
const bing = { status: "ok", asOf: AS_OF, property: "https://example-plumbing.test/", days: 28, clicks: sum(bClicks), impressions: sum(imps.map((i) => Math.round(i * 0.08))),
  prev: { clicks: Math.max(0, sum(bClicks) - 2), impressions: Math.round(sum(imps) * 0.07) },
  daily: bClicks.map((v, i) => ({ date: day("2026-11-02", i), clicks: v, impressions: Math.round(imps[i] * 0.08) })),
  topQueries: [["plumber fernley cross", 3, 64, 3.1], ["emergency plumber near me", 1, 40, 8.2]].map(([query, c, i, position]) => ({ query, clicks: c, impressions: i, position })) };

// Quick wins (Dec 2026): invented searches run through the real analyser (scripts/lib/quickwins.mjs).
const qwRows = [
  ["boiler repair fernley cross", "/boiler-repair", 420, 4, 9.6], ["emergency plumber east fernley", "/emergency-plumber", 310, 2, 11.4],
  ["combi boiler service cost", "/boiler-repair", 260, 0, 13.2], ["blocked drain fernley cross", "/drains", 180, 1, 5.2],
  ["plumber fernley cross", "/", 520, 31, 2.1], ["example plumbing", "/", 140, 60, 1.0],
  ["how much does a plumber charge per hour in fernley cross", "/prices", 95, 0, 7.8], ["why is my boiler losing pressure", "/blog/boiler-pressure", 210, 1, 14.1],
  ["what to do if a pipe bursts at night", "/emergency-plumber", 120, 0, 18.4], ["can a plumber fix a radiator that is cold at the top", "/blog/cold-radiator", 70, 0, 9.1],
  ["is a power flush worth it", "/blog/power-flush", 88, 0, 22.5], ["bathroom fitter fernley cross", "/bathrooms", 150, 0, 6.3],
].map(([query, p, impressions, clicks, position]) => ({ query, page: "https://example-plumbing.test" + p, impressions, clicks, position }));
const qa = analyse({ rows: qwRows, days: 90, brandRe: /example plumbing/i });
let seed3 = 777;
const rnd3 = () => ((seed3 = (seed3 * 1664525 + 1013904223) >>> 0) / 2 ** 32);
const qwDays = Array.from({ length: 238 }, (_, i) => ({ date: day("2026-04-06", i), b: Math.round(rnd3() * 2 + i / 120), n: Math.round(1 + i / 40 + rnd3() * 3), h: Math.round(3 + i / 25 + rnd3() * 4) }));
const qwWeeks = weekly({
  total: qwDays.map((d) => ({ date: d.date, clicks: d.b + d.n + d.h, impressions: (d.b + d.n + d.h) * 30 })),
  branded: qwDays.map((d) => ({ date: d.date, clicks: d.b, impressions: d.b * 6 })),
  nonBranded: qwDays.map((d) => ({ date: d.date, clicks: d.n, impressions: d.n * 34 })),
}, "2026-11-30");
const qwL4 = qwWeeks.slice(-4), qwSum = (k) => qwL4.reduce((t, w) => t + w[k], 0);
const quickWins = { status: "ok", asOf: AS_OF, property: "sc-domain:example-plumbing.test", from: "2026-08-31", to: "2026-11-28", days: 90, weekOf: "2026-11-30",
  counts: { striking: qa.striking.length, unanswered: qa.unanswered.length, questions: qa.questions.length, queries: qwRows.length },
  top: qa.top, striking: qa.striking, unanswered: qa.unanswered, questions: qa.questions,
  branded: { terms: ["example plumbing"], from: qwWeeks[0].week, weeks: qwWeeks, last4: { branded: qwSum("brandedClicks"), nonBranded: qwSum("nonBrandedClicks"), hidden: qwSum("hiddenClicks") } },
  note: "Searches from the last 90 days of Search Console, branded searches left out. Potential is an estimate: extra clicks a month at a typical click rate." };

const demo = {
  schema: 1,
  brand: { id: "example-plumbing", name: NAME, short: "Example Plumbing", domain: "example-plumbing.test", category: "Plumber", area: "Fernley Cross",
    fictional: true },
  snapshot: {
    asOf: AS_OF,
    reach: { status: "ok", asOf: AS_OF, source: "Google Maps top 20 at each point (demo data)", centre: "Fernley Cross", lat: CENTRE.lat, lng: CENTRE.lng, spacingKm: SPACING, points: 49, queries },
    site, reviews, ai, gsc, bing, traffic, crawlers, pages, keywords, quickWins,
  },
};
writeFileSync(join(OUT, "example-plumbing.json"), JSON.stringify(demo, null, 1) + "\n");

// ── a made-up town: a market-town grid with a river, a ring road and villages on the grid points ──
const town = { origin: [CENTRE.lat, CENTRE.lng], units: "metres east/north of the business", credit: "Fictional town, generated by tools/make-demo.mjs", buildings: [], roads: [], water: [], rivers: [] };
const R = (x) => Math.round(x);
// river: a meander west to east, south of the centre
const river = []; for (let x = -17000; x <= 17000; x += 400) river.push(R(x), R(-1800 + 900 * Math.sin(x / 2300) + 300 * Math.sin(x / 700)));
town.rivers.push(river);
// lake
const lake = []; for (let a = 0; a < Math.PI * 2; a += Math.PI / 14) lake.push(R(-7600 + 900 * Math.cos(a) * (1 + 0.2 * Math.sin(a * 3))), R(6200 + 600 * Math.sin(a)));
town.water.push(lake);
// main roads: two crossing A-roads and a ring
const line = (cls, pts) => town.roads.push([cls, ...pts.flat().map(R)]);
line(0, [[-17000, 400], [-6000, 200], [0, 0], [6000, -300], [17000, -600]]);
line(0, [[300, -17000], [100, -5000], [0, 0], [-200, 6000], [-500, 17000]]);
const ring = []; for (let a = 0; a <= Math.PI * 2 + 0.01; a += Math.PI / 24) ring.push([1900 * Math.cos(a), 1600 * Math.sin(a)]); line(1, ring);
// B-roads out to the villages on each grid point
const villages = [];
for (let r = -3; r <= 3; r++) for (let c = -3; c <= 3; c++) { if (!r && !c) continue; villages.push([c * SPACING * 1000 + (rnd() - 0.5) * 900, r * SPACING * 1000 + (rnd() - 0.5) * 900, 0.25 + rnd() * 0.5]); }
for (const [x, y] of villages) if (rnd() < 0.55) line(2, [[x, y], [x * 0.6 + (rnd() - 0.5) * 900, y * 0.6 + (rnd() - 0.5) * 900], [x * 0.25, y * 0.25]]);
// buildings
const block = (cx, cy, w, d, h, rot) => {
  const cs = Math.cos(rot), sn = Math.sin(rot), p = [[-w, -d], [w, -d], [w, d], [-w, d]].map(([a, b]) => [R(cx + a * cs - b * sn), R(cy + a * sn + b * cs)]);
  town.buildings.push([h, ...p.flat()]);
};
const settle = (cx, cy, radius, n, tall) => {
  for (let i = 0; i < n; i++) {
    const a = rnd() * Math.PI * 2, d = Math.sqrt(rnd()) * radius, x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d;
    const rot = Math.round(rnd() * 4) * (Math.PI / 2) + (rnd() - 0.5) * 0.3;
    block(x, y, 6 + rnd() * 9, 5 + rnd() * 7, d < radius * 0.3 && tall ? 10 + rnd() * 14 : 5 + rnd() * 5, rot);
  }
};
settle(0, 0, 1700, 2600, true);
for (const [x, y, s] of villages) settle(x, y, 300 + 500 * s, Math.round(60 + 260 * s), false);
writeFileSync(join(OUT, "example-plumbing.town.json"), JSON.stringify(town) + "\n");

console.log(`demo: ${queries.map((q) => `${q.query}: first ${q.first}, found ${q.found}, horizon ${q.horizonKm} km`).join("; ")}; town ${town.buildings.length} buildings`);
