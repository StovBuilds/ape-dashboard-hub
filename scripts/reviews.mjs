#!/usr/bin/env node
// Google reviews -> snapshot.reviews
//   node scripts/reviews.mjs --brand my-business --rating 4.8 --count 63            (typed in by hand)
//   node scripts/reviews.mjs --brand my-business --place-id ChIJ...                   (Places API (New), needs GOOGLE_PLACES_API_KEY)
// Optional rival: --rival-name "Other Co" --rival-rating 4.6 --rival-count 112   (or --rival-place-id ChIJ...)
// Optional: --gained30d 4 (reviews gained in the last 30 days)
import { parseArgs, loadBrand, saveSection, secret, die, getJson } from "./lib.mjs";

const args = parseArgs();
const brand = loadBrand(args);
const num = (v, what) => { const n = Number(v); if (!Number.isFinite(n)) die(`${what} must be a number`); return n; };

async function place(id) {
  const key = secret("GOOGLE_PLACES_API_KEY", true);
  const base = secret("PLACES_API_BASE") || "https://places.googleapis.com/v1";
  const r = await getJson(`${base}/places/${encodeURIComponent(id)}`, { headers: { "X-Goog-Api-Key": key, "X-Goog-FieldMask": "displayName,rating,userRatingCount" } });
  if (typeof r.rating !== "number") die(`Google returned no rating for place ${id}. Check the place id.`);
  return { name: r.displayName?.text, rating: r.rating, count: r.userRatingCount ?? 0 };
}

let rating, count, source;
if (args["place-id"]) { const p = await place(args["place-id"]); rating = p.rating; count = p.count; source = "Google Places API"; }
else if (args.rating !== undefined && args.count !== undefined) { rating = num(args.rating, "--rating"); count = num(args.count, "--count"); source = "Google Business Profile (typed in)"; }
else die("give --place-id <id>, or --rating 4.8 --count 63");
if (rating < 0 || rating > 5) die("--rating must be between 0 and 5");

const section = { status: "ok", asOf: null, source, rating, count };
if (args.gained30d !== undefined) section.gained30d = num(args.gained30d, "--gained30d");

if (args["rival-place-id"]) {
  const p = await place(args["rival-place-id"]);
  section.rival = { name: args["rival-name"] || p.name, rating: p.rating, reviews: p.count };
} else if (args["rival-name"]) {
  if (args["rival-rating"] === undefined || args["rival-count"] === undefined) die("a rival needs --rival-rating and --rival-count too");
  section.rival = { name: args["rival-name"], rating: num(args["rival-rating"], "--rival-rating"), reviews: num(args["rival-count"], "--rival-count") };
}
// If the reach grid is filled in, note how many points that rival is first at.
const first = brand.data.snapshot.reach?.queries?.[0]?.firstInstead?.find((x) => section.rival && x.name === section.rival.name);
if (first) section.rival.points = first.points;

saveSection(brand, "reviews", section);
