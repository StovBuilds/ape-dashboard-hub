# Bing Webmaster Tools

The same idea as Search Console, for Bing. Fills a `bing` section. Free.

> The dashboard charts `gsc` today. The `bing` section is stored alongside it in your file, in the same shape, ready for when it is shown.

**You need:** your site added and verified in Bing Webmaster Tools (you can import it from Search Console).

1. In Bing Webmaster Tools, open **Settings**, then **API access**, and generate an **API key**.
2. Put it in `.env`:

```
BING_WEBMASTER_API_KEY=YOUR_BING_KEY
```

3. Run it. `--site` must match the site exactly as listed in Bing, including `https://` and the trailing slash.

```
node scripts/bing.mjs --brand my-business --site https://www.example.com/
node tools/build.mjs
```

It reads the daily traffic and the per-query stats and stores clicks, impressions, click-through rate, average position, the previous 28 days and your top queries. Bing keeps fewer days of detail than Google, and small sites often have very low numbers. That is normal.
