#!/usr/bin/env node
// Google Maps rank grid -> snapshot.reach
//
//  A) DataForSEO (paid, your own account):
//     node scripts/maps-grid.mjs --brand my-business --lat 51.5 --lng -0.12 --spacing-km 3 \
//        --query "plumber near me" --query "emergency plumber" --name "My Business Ltd"
//  B) A CSV you filled in by hand (or exported from another rank tracker):
//     node scripts/maps-grid.mjs --brand my-business --csv grid.csv --query "plumber near me" --name "My Business Ltd" \
//        [--lat .. --lng .. --spacing-km ..]
//     columns: r,c,km,rank,first   (optional: top3, names separated by |). Blank rank = not in the top 20.
//
// Options: --place-id <Google place id> (matches you exactly), --centre "Town name", --grid 7, --dry-run,
//          --brand <id> | --file <path>.   Credentials: DATAFORSEO_LOGIN, DATAFORSEO_PASSWORD (in env or .env).
import { readFileSync } from "node:fs";
import { parseArgs, loadBrand, saveSection, secret, die, parseCsv, round } from "./lib.mjs";

const args = parseArgs(process.argv.slice(2), { multi: ["query", "csv"] });
const queries = args.query || [];
if (!queries.length) die('give at least one --query "plumber near me"');
const brand = loadBrand(args);
const myName = args.name || brand.data.brand?.name || die("give --name \"<business name as on Google>\"");
const myPlace = args["place-id"] || null;
const GRID = Number(args.grid || 7), HALF = (GRID - 1) / 2;
const KM_PER_DEG = 111.32;

// ---- helpers ---------------------------------------------------------------------
const norm = (s) => String(s || "").toLowerCase().replace(/&/g, " and ").replace(/\b(limited|ltd|llp|plc)\b/g, " ")
  .replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
const meNorm = norm(myName);
const isMe = (it) => (myPlace && it.placeId === myPlace) || (!!meNorm && norm(it.name) === meNorm);

// ---- build the list of points ------------------------------------------------------
const offsets = [];
for (let r = -HALF; r <= HALF; r++) for (let c = -HALF; c <= HALF; c++) offsets.push({ r, c });

let spacing = args["spacing-km"] !== undefined ? Number(args["spacing-km"]) : null;
const lat0 = args.lat !== undefined ? Number(args.lat) : null, lng0 = args.lng !== undefined ? Number(args.lng) : null;
const pos = (r, c) => {
  if (lat0 == null || lng0 == null || !spacing) return { lat: null, lng: null };
  return { lat: round(lat0 - (r * spacing) / KM_PER_DEG, 5), lng: round(lng0 + (c * spacing) / (KM_PER_DEG * Math.cos((lat0 * Math.PI) / 180)), 5) };
};

// ---- source A: DataForSEO ----------------------------------------------------------
async function fetchPoint(auth, query, lat, lng) {
  const url = secret("DATAFORSEO_URL") || "https://api.dataforseo.com/v3/serp/google/maps/live/advanced";
  const body = [{ keyword: query, location_coordinate: `${lat},${lng},13z`, language_code: "en", depth: 20 }];
  for (let attempt = 0; ; attempt++) {
    try {
      const res = await fetch(url, { method: "POST", headers: { authorization: `Basic ${auth}`, "content-type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(90000) });
      if ((res.status === 429 || res.status >= 500) && attempt < 2) { await new Promise((r) => setTimeout(r, 2000 * (attempt + 1))); continue; }
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(`DataForSEO answered ${res.status}${j.status_message ? `: ${j.status_message}` : ""}`);
      const task = j.tasks?.[0];
      if (!task || task.status_code !== 20000) throw new Error(`DataForSEO task failed: ${task?.status_message || j.status_message || "unknown"}`);
      const items = (task.result?.[0]?.items || []).filter((i) => i.type === "maps_search" || i.title)
        .sort((a, b) => (a.rank_group ?? 99) - (b.rank_group ?? 99)).slice(0, 20)
        .map((i) => ({ name: i.title, placeId: i.place_id || null, rating: i.rating?.value ?? null, reviews: i.rating?.votes_count ?? null }));
      return { items, cost: j.cost || 0 };
    } catch (e) {
      if (attempt < 2 && /fetch failed|timeout|aborted/i.test(String(e))) continue;
      throw e;
    }
  }
}

async function runDataForSeo() {
  if (lat0 == null || lng0 == null || !spacing) die("DataForSEO mode needs --lat, --lng and --spacing-km");
  const total = offsets.length * queries.length;
  if (args["dry-run"]) {
    console.log(`Dry run: ${offsets.length} points x ${queries.length} search(es) = ${total} calls, about $${(total * 0.002).toFixed(2)} at the rough $0.002 per call. Check current DataForSEO pricing. Nothing was sent.`);
    process.exit(0);
  }
  const auth = Buffer.from(`${secret("DATAFORSEO_LOGIN", true)}:${secret("DATAFORSEO_PASSWORD", true)}`).toString("base64");
  console.log(`Asking DataForSEO for ${total} points (this costs money on your account)...`);
  const out = []; let spent = 0;
  for (const query of queries) {
    const jobs = offsets.map((o) => ({ ...o, ...pos(o.r, o.c) }));
    const results = new Array(jobs.length); let next = 0;
    await Promise.all(Array.from({ length: 5 }, async () => {
      while (next < jobs.length) {
        const i = next++; const j = jobs[i];
        const { items, cost } = await fetchPoint(auth, query, j.lat, j.lng);
        spent += cost; results[i] = { r: j.r, c: j.c, list: items, partial: false };
      }
    }));
    out.push({ query, points: results });
  }
  console.log(`Done. DataForSEO reports a cost of about $${spent.toFixed(4)}.`);
  return out;
}

// ---- source B: CSV -------------------------------------------------------------------
function runCsv() {
  const files = args.csv;
  if (files.length !== queries.length) die("give one --query per --csv file, in the same order");
  const out = [];
  files.forEach((file, qi) => {
    const rows = parseCsv(readFileSync(file, "utf8"));
    if (!rows.length || !("r" in rows[0]) || !("c" in rows[0])) die(`${file}: needs the columns r,c,km,rank,first`);
    if (!spacing) {
      const axis = rows.filter((x) => (Number(x.r) === 0) !== (Number(x.c) === 0) && x.km !== "");
      if (axis.length) { const v = axis.map((x) => Number(x.km) / Math.max(Math.abs(Number(x.r)), Math.abs(Number(x.c)))).sort((a, b) => a - b); spacing = round(v[Math.floor(v.length / 2)], 2); }
      else die("could not work out the spacing: give --spacing-km");
    }
    const points = rows.map((x) => {
      const rank = x.rank === "" ? null : Number(x.rank);
      if (rank !== null && !Number.isFinite(rank)) die(`${file}: rank "${x.rank}" at r=${x.r}, c=${x.c} is not a number`);
      const names = x.top3 ? x.top3.split("|").map((s) => s.trim()).filter(Boolean) : (x.first ? [x.first] : []);
      const list = names.map((name) => ({ name, placeId: null, rating: null, reviews: null }));
      if (rank === 1 && !list.some(isMe)) list.unshift({ name: myName, placeId: myPlace, rating: null, reviews: null });
      return { r: Number(x.r), c: Number(x.c), km: x.km === "" ? undefined : Number(x.km), csvRank: rank, csvFirst: x.first || null, empty: rank === null && !x.first && !x.top3, list, partial: true };
    });
    out.push({ query: queries[qi], points });
  });
  return out;
}

// ---- derive ----------------------------------------------------------------------------
function derive(query, points) {
  const ratings = new Map();
  const cells = points.map((p) => {
    for (const it of p.list) if (it.rating != null) ratings.set(it.name, { rating: it.rating, reviews: it.reviews });
    const idx = p.csvRank !== undefined ? null : p.list.findIndex(isMe);
    const rank = p.csvRank !== undefined ? p.csvRank : idx >= 0 ? idx + 1 : null;
    const empty = p.empty ?? p.list.length === 0;
    const first = rank === 1 ? null : (p.csvFirst ?? p.list.find((it) => !isMe(it))?.name ?? null);
    const top3 = p.list.slice(0, 3).map((it) => (isMe(it) ? myName : it.name));
    const km = p.km ?? round(Math.hypot(p.r, p.c) * spacing, 1);
    return { r: p.r, c: p.c, km, ...pos(p.r, p.c), rank, empty, first, top3, _list: p.list, _partial: p.partial };
  });
  cells.sort((a, b) => a.r - b.r || a.c - b.c);

  const bandMap = new Map();
  for (const c of cells) {
    const k = Math.round(c.km);
    const b = bandMap.get(k) || { km: k, points: 0, first: 0, top3: 0, found: 0 };
    b.points++; if (c.rank === 1) b.first++; if (c.rank !== null && c.rank <= 3) b.top3++; if (c.rank !== null) b.found++;
    bandMap.set(k, b);
  }
  const bands = [...bandMap.values()].sort((a, b) => a.km - b.km);
  let horizonKm = null;
  for (const b of bands) { if (b.first === b.points) horizonKm = b.km; else break; }
  const foundBands = bands.filter((b) => b.found > 0);
  const lastFoundKm = foundBands.length ? foundBands[foundBands.length - 1].km : null;
  const goneKm = lastFoundKm === null ? null : (bands.find((b) => b.km > lastFoundKm && b.found === 0)?.km ?? null);

  const tally = (pred) => {
    const m = new Map();
    for (const c of cells) if (c.first && pred(c)) m.set(c.first, (m.get(c.first) || 0) + 1);
    return [...m].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([name, points]) => ({ name, rating: ratings.get(name)?.rating ?? null, reviews: ratings.get(name)?.reviews ?? null, points }));
  };

  const comp = new Map();
  const get = (name, isClient) => comp.get(name) || comp.set(name, { name, isClient, points: 0, first: 0, top3: 0, ranks: [] }).get(name);
  get(myName, true);
  for (const c of cells) {
    c._list.forEach((it, i) => {
      const e = get(isMe(it) ? myName : it.name, isMe(it));
      e.points++; if (i === 0) e.first++; if (i < 3) e.top3++; e.ranks.push(i + 1);
    });
  }
  const me = comp.get(myName), myRating = [...cells.flatMap((c) => c._list)].find(isMe);
  const competitors = [...comp.values()].sort((a, b) => (b.isClient - a.isClient) || b.points - a.points).slice(0, 8).map((e) => ({
    name: e.name, isClient: e.isClient,
    points: e.isClient ? cells.filter((c) => c.rank !== null).length : e.points,
    first: e.isClient ? cells.filter((c) => c.rank === 1).length : e.first,
    top3: e.isClient ? cells.filter((c) => c.rank !== null && c.rank <= 3).length : e.top3,
    avgRank: cells.some((c) => c._partial) ? null : e.isClient ? (cells.filter((c) => c.rank !== null).length ? round(cells.filter((c) => c.rank !== null).reduce((a, c) => a + c.rank, 0) / cells.filter((c) => c.rank !== null).length, 1) : null) : round(e.ranks.reduce((a, b) => a + b, 0) / e.ranks.length, 1),
    rating: e.isClient ? (myRating?.rating ?? null) : (ratings.get(e.name)?.rating ?? null),
    reviews: e.isClient ? (myRating?.reviews ?? null) : (ratings.get(e.name)?.reviews ?? null),
  }));
  void me;

  return {
    query,
    cells: cells.map(({ _list, _partial, ...c }) => c),
    bands,
    first: cells.filter((c) => c.rank === 1).length,
    top3: cells.filter((c) => c.rank !== null && c.rank <= 3).length,
    found: cells.filter((c) => c.rank !== null).length,
    horizonKm, lastFoundKm, goneKm,
    firstInstead: tally((c) => c.rank === null),
    firstElsewhere: tally((c) => c.rank !== 1),
    competitors,
  };
}

// ---- go --------------------------------------------------------------------------------------
const raw = args.csv ? runCsv() : await runDataForSeo();
const centre = args.centre || brand.data.snapshot.reach?.centre || brand.data.brand?.area || null;
const built = raw.map((q) => derive(q.query, q.points));
saveSection(brand, "reach", {
  status: "ok",
  asOf: null,
  source: args.csv ? "Google Maps top 20 at each point (manual / CSV)" : "Google Maps top 20 at each point (DataForSEO)",
  centre, lat: lat0, lng: lng0, spacingKm: spacing,
  points: built[0].cells.length,
  queries: built,
});
