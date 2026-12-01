# Connect your data

The hub shows whatever is in your brand file, `data/<brand-id>.json`. Each guide below fills one
section of that file. Do them in any order, and skip any you do not need: a missing section just shows as "not connected".

## Before you start

1. Node 18 or newer. No `npm install` needed.
2. A brand file. Copy `data/example-plumbing.json` to `data/my-business.json` and change the `brand` block (id in lower-case letters, digits and dashes; name; domain; area).
3. Secrets live in a `.env` file you create at the top of this folder (copy `.env.example`). It is ignored by git. Scripts never print your keys.

Every script works the same way: it changes exactly one section, keeps the rest of the file, stamps the section's `asOf`,
and then asks you to run `node tools/build.mjs`. Add `--brand my-business` to say which file (or `--file path.json`).
Check a file any time with `node tools/validate.mjs data/my-business.json`.

## The sources

| Guide | Fills | Script | Costs |
|---|---|---|---|
| [Google Search Console](gsc.md) | `gsc` | `scripts/gsc.mjs` | Free |
| [Bing Webmaster Tools](bing.md) | `bing` (stored, not charted yet) | `scripts/bing.mjs` | Free |
| [Google Maps rank grid](maps-grid.md) | `reach` | `scripts/maps-grid.mjs` | Pennies per run with DataForSEO, or free by hand |
| [Reviews](reviews.md) | `reviews` | `scripts/reviews.mjs` | Free by hand, tiny with the Places API |
| [AI answers](ai-answers.md) | `ai` | `scripts/ai-answers.mjs` | Free by hand, paid if you use the API modes |
| [Website check](website-check.md) | `site` | `scripts/website-check.mjs` | Free |
| [Analytics](analytics.md) | `analytics` (stored, not charted yet) | `scripts/ga4.mjs` | Free |
| [AI crawler visits](crawlers.md) | `crawlers` | `scripts/crawlers-from-log.mjs` | Free |

Two sections, `pages` and `keywords`, have no script yet. Type them in by hand, copying the shape from the example file.

## Keeping it fresh

Run the scripts when you like, or put them in a weekly cron job or scheduled task. Always finish with `node tools/build.mjs`.
