# Analytics

How many people visit your site. Fills `analytics`: `{status, days, daily: [{date, sessions, users}], total}`.

> The dashboard stores this section but does not chart it yet.

## Google Analytics 4 (Data API)

1. In Google Cloud, enable the **Google Analytics Data API** and create a **service account** with a JSON key, exactly as in the [Search Console guide](gsc.md).
2. In GA4, open Admin, then Property access management, and add the service account's email as a **Viewer**.
3. Find your **property id** (Admin, Property settings: a number, not the `G-` measurement id).
4. Put the key path in `.env` (`GOOGLE_SERVICE_ACCOUNT_FILE`) and run:

```
node scripts/ga4.mjs --brand my-business --property 123456789
node tools/build.mjs
```

It runs one report (sessions and users by date) for the last 28 days, and one for the whole-period totals, so users are not double counted.

## Plausible, Umami, Cloudflare Web Analytics or anything else

Export or copy daily numbers into a CSV:

```
date,sessions,users
2026-11-29,40,30
2026-11-30,52,41
```

then:

```
node scripts/ga4.mjs --brand my-business --from-csv stats.csv
```

(The script is named after GA4 but the CSV route works for any tool.) Days missing from the CSV count as zero. In CSV mode the total users figure is the busiest single day unless you pass `--total_users 210`, because daily users cannot be added up.
