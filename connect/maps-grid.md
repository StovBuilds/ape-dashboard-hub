# Google Maps rank grid

This is the most useful picture in the hub. It fills `reach`.

## What it is

Customers do not search from your front door. They search from where they are. So we draw a **7 by 7 grid of 49 search points** around your business, a few kilometres apart, and at each point ask one question: *who is in Google Maps' top 20 here for this search?*

For each point you get your rank (1 to 20, or "not in the top 20"), who is first when it is not you, and the top three. From that the hub works out:

- **horizon**: how far from the centre you are first at every point.
- **last found / gone**: the furthest ring where you appear at all, and the ring where you vanish.
- **who beats you where**, and which rivals show up most.

Pick **one or two searches** that a real customer would type, such as `plumber near me` or `emergency plumber`. Each one is its own grid.

Pick the spacing to suit the area: 1 to 2 km in a town, 3 to 5 km for rural work. The grid is `spacing x 3` km out to each side.

## Option A: DataForSEO (automatic, paid)

DataForSEO sells Google Maps results by the call, and you pay on your own account. You need your own login and password from them.

The script calls `POST https://api.dataforseo.com/v3/serp/google/maps/live/advanced` once per point, with the keyword, the point's coordinates (`"lat,lng,13z"`), `language_code: "en"` and `depth: 20`, using Basic auth.

**Cost:** roughly **$0.002 per point per search**, so 49 points for 2 searches is about **$0.20 a run**. Prices change, so check DataForSEO's current pricing first. A dry run tells you the number of calls and sends nothing:

```
node scripts/maps-grid.mjs --brand my-business --lat 51.5 --lng -0.12 --spacing-km 3 --query "plumber near me" --dry-run
```

Put your login in `.env` (`DATAFORSEO_LOGIN`, `DATAFORSEO_PASSWORD`), then:

```
node scripts/maps-grid.mjs --brand my-business --lat 51.5 --lng -0.12 --spacing-km 3 \
  --query "plumber near me" --query "emergency plumber" \
  --name "My Business Ltd" --centre "Fernley Cross"
node tools/build.mjs
```

Find your latitude and longitude by right-clicking your business in Google Maps.

**Matching you:** the script finds you in each list by your business **name** (case, punctuation, "Ltd" and "&" are ignored), so `--name` must be the name as it shows on Google. If it is shown differently, or two businesses share a name, add `--place-id <your Google place id>` and it will match on that instead.

## Option B: a CSV (by hand, or from another rank tracker)

If you already use a rank tracker, or want to check a few points yourself in Google Maps, write a file with one row per point:

```
r,c,km,rank,first
-3,-3,12.7,,Swift Flow Plumbers
0,0,0,1,
0,1,3,4,Brightwater Plumbing
```

- `r` is the row, `c` the column, both from -3 to 3. **`r` below 0 is north**, `c` below 0 is west. `0,0` is your business.
- `km` is the distance from the centre. Leave it blank and the script works it out from the spacing.
- `rank` is your position, 1 to 20. **Leave it blank if you are not in the top 20.**
- `first` is the business ranked first there. Leave it blank where you are first.
- Optional `top3`: the top three names separated by `|`. It makes the "who shows up most" table fuller.

Then:

```
node scripts/maps-grid.mjs --brand my-business --csv grid.csv --query "plumber near me" \
  --name "My Business Ltd" --lat 51.5 --lng -0.12 --spacing-km 3
node tools/build.mjs
```

With several searches, give one `--csv` per `--query`, in the same order. In CSV mode you can leave out `--lat` and `--lng`, but then the cells have no map coordinates.

Competitor ratings, review counts and average ranks come only from the DataForSEO option. From a CSV they are left blank, and the competitor counts only use the top three.
