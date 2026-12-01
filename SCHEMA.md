# Data schema

Each business you track is one file: `data/<id>.json`. Every view in the hub reads from it: the app and all seven design directions.
After you edit a file, run `node tools/build.mjs`. It checks the file (`tools/validate.mjs`) and bundles it into `data/hub-data.js`.

The demo file `data/example-plumbing.json` is complete and fully fictional. Copy it as a starting point.

```jsonc
{
  "schema": 1,
  "brand": {
    "id": "example-plumbing",          // lower-case letters, digits, dashes; also the file name
    "name": "Example Plumbing Co.",
    "short": "Example Plumbing",       // optional, used where space is tight
    "domain": "example-plumbing.test",
    "category": "Plumber",             // optional
    "area": "Fernley Cross"            // optional, the town you're based in
  },
  "snapshot": {
    "asOf": "2026-11-30T07:00:00Z",    // when the data was last refreshed (shown as "Data as of")
    "reach": { ... }, "site": { ... }, "reviews": { ... }, "ai": { ... },
    "gsc": { ... }, "crawlers": { ... }, "pages": { ... }, "keywords": { ... }
  }
}
```

## Every section has a status

| status | meaning | what the views show |
|---|---|---|
| `"ok"` | data present | the numbers |
| `"not_connected"` | no source yet | "Not connected yet" |
| `"error"` | the last refresh failed; put the reason in `message` | "Could not update" plus the message |

A missing section counts as `not_connected`. **The views never invent a number.** If a section isn't `ok`, they say so.

## `reach`: the Google Maps rank grid
A 7×7 grid of search points around your base. Each point records your position in Google Maps' top 20 for a search.
`scripts/maps-grid.mjs` builds this section, including every derived field. See `connect/maps-grid.md`.

| field | |
|---|---|
| `centre`, `lat`, `lng`, `spacingKm`, `points`, `source`, `asOf` | the grid itself |
| `queries[]` | one entry per search ("plumber near me", "emergency plumber") |

Each `queries[]` entry has:

| field | |
|---|---|
| `query` | the search |
| `cells[]` | `{ r, c, km, lat, lng, rank, empty, first, top3 }`. `r`/`c` run from -3 to 3, and `r < 0` is north. `rank` is a number, or `null` when you're not in the top 20. `empty` is true when the point returned no results at all. `first` is who is #1 there when it isn't you. `top3` lists names. |
| `bands[]` | `{ km, points, first, top3, found }`: the points grouped by rounded distance |
| `first`, `top3`, `found` | how many points you're #1, in the top 3, or anywhere in the top 20 |
| `horizonKm` | the furthest band where you're first at every point, counting out from the centre (`null` if not even the centre) |
| `lastFoundKm`, `goneKm` | the last band where you appear, and the first band after it |
| `firstInstead[]` | `{ name, rating, reviews, points }`: who is #1 where you're not in the top 20 |
| `firstElsewhere[]` | the same, for every point where you're not #1 |
| `competitors[]` | optional: `{ name, isClient, points, first, top3, avgRank, rating, reviews }` |

## `site`: website check
`{ score, domain, summary: { pass, warn, fail }, checks: [{ id, name, status: pass|warn|fail, detail, fix }] }`

The check ids the views recognise are `loads`, `robots`, `llms`, `sitemap`, `meta`, `schema`, `noindex` and `nojs`. Any other id is shown by its `name`.

## `reviews`
`{ rating, count, gained30d?, source, rival?: { name, rating, reviews, points } }`

## `ai`: AI answers
`{ engines: ["chatgpt", "claude", ...], named, answers, source, questions: [{ q, results: { <engine>: { named, position?, brands?: [...] } } }] }`

`named` counts the answers that name you, out of `answers` (questions × engines).

## `gsc`: Google Search Console
`{ property, days, clicks, impressions, ctr, position, prev: { clicks, impressions }, daily: [{ date, clicks, impressions }], topQueries: [{ query, clicks, impressions, position }], topPages: [{ page, clicks, impressions }] }`

## `crawlers`: AI crawler visits
`{ days, total, prevTotal, byTier: { train, search, user }, byBot: [{ bot, tier, reads }], daily: [{ date, reads }], topPages: [{ path, reads }] }`

## `pages`: published pages
`{ sitemap, total, recent: [{ url, lastmod }] }`

## `keywords`: ranked keywords
`{ source, total, top3, top10, items: [{ keyword, volume, position, url }] }`

## `traffic`: website visits (optional)
Drawn on the app's **Website traffic** screen, and as visits on the Overview and the all-businesses table.

| field | |
|---|---|
| `days`, `sessions`, `pageviews` | totals for the window (usually 30 days) |
| `daily[]` | `{ date, sessions, pageviews }`, oldest first, up to 90 days. A missing `pageviews` is left out of the chart, never drawn as 0 |
| `last30`, `prev` | `{ sessions, pageviews }` summed from `daily` for the last 30 days and the 30 before. The "on previous 30 days" change is shown only when both exist |
| `topPages[]`, `referrers[]`, `devices[]` | `{ path, pageviews }`, `{ referrer, pageviews }`, `{ device, pageviews }` |
| `aiReferrals` | `{ total, byAssistant: [{ assistant, visits }] }`, or `null` when your analytics does not record them |
| `signups` | a number, or `null` when not reported |

If you have no `traffic` section, the app builds a simpler one from `analytics` (written by `scripts/ga4.mjs`): visits per day only.

## `search`: Google and Bing side by side (optional)
Drawn on **SEO & keywords** as one chart per measure (clicks, impressions), both engines on the same axis.

`{ engines: ["gsc", "bing"], days, daily: [{ date, gscClicks, gscImpressions, bingClicks, bingImpressions }], totals28: { gsc: { clicks, impressions }, bing: {...} }, prev28: {...}, bingQueries: [{ query, clicks, impressions, position }], note }`

A `null` day is one that engine has not reported yet (Bing runs a few days behind Google): the chart leaves a gap there.
If you have no `search` section, the app builds it from `gsc` and `bing` (written by `scripts/gsc.mjs` and `scripts/bing.mjs`).

## `quickWins`: searches you nearly win (optional)

Written by `scripts/quickwins.mjs` (analyser: `scripts/lib/quickwins.mjs`) from 90 days of Search Console query × page rows,
plus a weekly branded / non-branded split as far back as Search Console goes (16 months). Branded searches (`--terms`) are
left out of every list.

```json
"quickWins": { "status": "ok", "property": "sc-domain:example.com", "from": "2026-08-31", "to": "2026-11-28", "days": 90, "weekOf": "2026-11-30",
  "counts": { "striking": 6, "unanswered": 4, "questions": 5, "queries": 12 },
  "top": [ /* up to 5 rows from the lists below, shown on the Overview */ ],
  "striking":   [ { "kind": "striking", "query": "...", "page": "https://...", "otherPages": 0, "clicks": 4, "impressions": 420,
                    "ctr": 0.0095, "position": 9.6, "potential": 14, "action": "Push /boiler-repair: ..." } ],
  "unanswered": [ /* same shape */ ], "questions": [ /* same shape */ ],
  "branded": { "terms": ["example plumbing"], "from": "2026-04-06", "weeks": [ { "week": "2026-11-23", "brandedClicks": 3, "nonBrandedClicks": 9,
    "totalClicks": 26, "hiddenClicks": 14, "brandedImpressions": 18, "nonBrandedImpressions": 306, "totalImpressions": 780, "hiddenImpressions": 456 } ],
    "last4": { "branded": 80, "nonBranded": 234, "hidden": 396 } },
  "note": "..." }
```

- **striking**: average position 8 to 15 with 20+ views. **unanswered**: position 1-10, 40+ views, click rate under 35% of
  the usual for that position. **questions**: 8+ words or starting how/what/why/can/is, word for word.
- **potential** is an estimate (extra clicks a month at a typical click rate) and the app says so.
- **hidden**: searches Google keeps private. They count in the total but match neither the branded nor the non-branded filter.

## Other optional sections
- `insights`: short written notes shown in the app's Insights panel: `{ summary: { headline }, ... }`.
- `bing`: written by the Bing script, in the same shape as `gsc`. Feeds `search`.
- `analytics`: written by the GA4 script. Feeds `traffic` when there is no `traffic` section.

The app's **Website check** screen draws `site`, including `crawlers` (`{ browser, google, chatgpt, claude, perplexity }` HTTP status codes) when the check records them.

## The clay map (optional)
Three directions (Daylight, Ember, Daylight tidied) draw a 3D town. They read `data/<id>.town.json`, which holds buildings, roads, water and rivers in metres east and north of your base.

The demo town is generated by `tools/make-demo.mjs`. For a real town, export the buildings and roads from OpenStreetMap (Overpass) into the same shape, and credit "© OpenStreetMap contributors". The other views don't need it.
