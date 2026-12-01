# Dashboard hub

A free, self-hosted dashboard for a local business. It shows how far your name travels on Google Maps, who is found instead of you, what AI assistants say when buyers ask, how your website checks out, and your reviews, Search Console and AI-crawler numbers.

Plain static files: no server, no database, no sign-up. Host it anywhere, or just open `index.html`.

![The app, overview](docs/shots/app-desktop.jpg)

Every screenshot here uses the **demo data**: "Example Plumbing Co." in Fernley Cross. The business, the town, every rival and every number are made up.

## What's in it

| | |
|---|---|
| `app/` | **The app.** Overview ("Horizon": how far from your base you stay first on Google Maps), website traffic, AI visibility, SEO and keywords (Google and Bing side by side), quick wins (searches you nearly win on Google, with one thing to do about each), AI crawler visits, the website check, and published pages. Light and dark, works on a phone. |
| `directions/` | **Seven design directions** for the same data, so you can pick the look you like or borrow from them: Daylight glass, Ember night and Map canvas (with a 3D clay map of the town), then Reach, Horizon, Scorecard and Daylight tidied. |
| `data/` | One JSON file per business. Schema: [SCHEMA.md](SCHEMA.md). |
| `connect/` | Step-by-step guides for connecting each data source. |
| `scripts/` | Small zero-dependency Node scripts that pull each source into your data file. |
| `tools/` | `build.mjs` (check and bundle the data), `serve.mjs` (local preview), `make-demo.mjs` (rebuild the demo). |

## Try it

```sh
node tools/serve.mjs     # then open http://localhost:8080/
```

Or double-click `index.html`. The app and most directions work straight from disk. The four with a 3D map (Daylight, Ember, Map canvas, Daylight tidied) need the local server, because browsers block JavaScript modules on `file://`.

## Use it for your own business

1. Copy `data/example-plumbing.json` to `data/<your-id>.json`, and set `brand.id`, `name`, `domain` and `area`. Set every section's `status` to `"not_connected"` for now.
2. Connect what you have. Each guide in [`connect/`](connect/README.md) takes 5 to 20 minutes:
   - **Google Maps rank grid**: DataForSEO (about $0.20 a run) or a CSV you fill in by hand
   - **Google Search Console**: service account or OAuth. `scripts/quickwins.mjs` uses the same login for the Quick wins screen
   - **Bing Webmaster Tools**: API key
   - **Reviews**: Google Places API, or typed in
   - **AI answers**: ask the assistants your buyers' questions and record who gets named
   - **Website check**: the free check at [adaptprogressevolve.com/website-check](https://adaptprogressevolve.com/website-check), or the local checker script
   - **Analytics**: GA4 or first-party (Plausible, Umami, Cloudflare)
   - **AI crawler visits**: from your server or CDN logs
3. Run `node tools/build.mjs`.
4. Delete the demo files (`data/example-plumbing.*`) if you don't want them listed.
5. Put it online: [docs/deploy.md](docs/deploy.md) covers Cloudflare Pages, Netlify, any web host, or just your own computer.

**Your data lives in the files you publish.** If the numbers are private, put the site behind a login. The deploy guide shows how, for free.

**Keep real data out of public repos.** Copy this repo into a *private* one before you add your own business, or keep your files in `data/private/` (ignored by git). `.env`, service-account files, raw logs and CSV exports are ignored too. In this public template, CI runs `node tools/check-public.mjs`, which fails on any non-demo brand file or anything that looks like a key.

## Honest by design
- A view shows a number only when the data has it. Missing sources say "Not connected yet".
- Backdrop photos are illustrative, and the pages say so.
- No tracking, no external calls except Google Fonts on some design directions.

## Screenshots (demo data)

| | |
|---|---|
| ![App on a phone](docs/shots/app-phone.jpg) | ![AI visibility](docs/shots/app-ai-desktop.jpg) |
| ![Website traffic on a phone](docs/shots/app-traffic-phone.jpg) | ![Google and Bing side by side](docs/shots/app-seo-desktop.jpg) |
| ![Quick wins: searches you nearly win](docs/shots/app-quickwins-desktop.jpg) | ![Overview with this week's quick wins, on a phone](docs/shots/app-quickwins-phone.jpg) |
| ![Reach](docs/shots/reach-desktop.jpg) | ![Scorecard](docs/shots/scorecard-desktop.jpg) |
| ![Daylight glass](docs/shots/daylight-desktop.jpg) | ![Map canvas](docs/shots/canvas-desktop.jpg) |

---

**Want it done for you?** [AI by APE](https://adaptprogressevolve.com/) sets this up, keeps it fed every week, and fixes what it finds.

Made by [AI by APE](https://aibyape.com).

MIT licensed. See [LICENSE](LICENSE). three.js is MIT (`directions/shared/vendor/three.LICENSE`). The fonts are under the SIL Open Font License.
