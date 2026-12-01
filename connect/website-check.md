# Website check

Can search engines and AI assistants read your site? Fills `site`.

## Option 1: the free online check (best)

Open https://adaptprogressevolve.com/website-check in a browser and enter your address. Copy the score and the list of open items into `snapshot.site` in your brand file, using the shape in the example file: `score`, a `summary` of pass, warn and fail counts, and `checks` each with `id`, `name`, `status` (`pass`, `warn` or `fail`), `detail` and `fix`.

## Option 2: the small local checker

```
node scripts/website-check.mjs --brand my-business --url https://www.example.com
node tools/build.mjs
```

It only fetches your own site. It checks eight things:

| id | What it looks at |
|---|---|
| `loads` | Home page loads for a browser and for an AI crawler's user agent |
| `robots` | `robots.txt` does not block AI crawlers (blocking only training crawlers is a warning, a choice) |
| `llms` | `/llms.txt` exists |
| `sitemap` | A sitemap exists and lists pages |
| `meta` | Title and meta description on the home page and up to nine pages from the sitemap |
| `schema` | JSON-LD structured data on the home page |
| `noindex` | No sampled page is marked noindex |
| `nojs` | The home page has real text in the HTML, before JavaScript runs |

The score is the average: a pass counts 100, a warning 50, a fail 0. It is a quick health check, not an audit. The online check above looks deeper.
