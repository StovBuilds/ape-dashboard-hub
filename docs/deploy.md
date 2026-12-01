# Putting the hub online

The hub is plain static files: HTML, CSS, JavaScript, fonts and images. There's no server code, no database and no sign-in.

**Your data is in the files.** Anyone who can open the site can read `data/*.json` and `data/hub-data.js`. To keep it private, put it behind a login (see "Keep it private" below), or only open it on your own computer.

Before you publish, run `node tools/build.mjs` so `data/hub-data.js` and `app/app.css` are up to date.

## 1. Just open it
Double-click `index.html`. Every page loads its data from script files rather than with `fetch()`, so the app and most directions work from `file://` in any modern browser. The four directions with a 3D map use a JavaScript module, which browsers only load over http, so for those use the local server:

```sh
node tools/serve.mjs        # http://localhost:8080/
```

## 2. Cloudflare Pages (free)
**Dashboard:** Workers & Pages → Create → Pages → Upload assets. Drag the whole folder in.

**Or from the command line:**
```sh
npx wrangler pages deploy . --project-name my-dashboard
```
There is no build command. If you connect a Git repo, set the build command to `node tools/build.mjs` and the output directory to `/`.

**Keep it private:** Zero Trust → Access → Applications → add your `*.pages.dev` or custom domain, and allow only your email. That's free for up to 50 users.

## 3. Netlify (free)
Drag the folder onto app.netlify.com/drop, or:
```sh
npx netlify deploy --dir . --prod
```
**Keep it private:** site password protection is on paid plans. Otherwise use Cloudflare Access or a host with basic auth.

## 4. Any web host
Upload the folder over FTP or SFTP to any shared host. To password-protect it on Apache, add an `.htpasswd` and an `.htaccess` with `AuthType Basic`.

## Updating the numbers
Run the scripts in `scripts/` (see `connect/`), then `node tools/build.mjs`, then re-upload or redeploy.

A weekly cron or a scheduled GitHub Action can do all three. Keep API keys in the job's secrets, never in the repo.
