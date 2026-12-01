# Google Search Console

Shows how many people found you on Google, and for which searches. Fills `gsc`. Free.

**You need:** your site added and verified in Google Search Console.

## Path A: a service account (best for scheduled runs)

1. In the Google Cloud console, create a project (or use an existing one).
2. Enable the **Google Search Console API** for that project.
3. Go to IAM and Admin, then Service Accounts. Create one and, under Keys, add a **JSON key**. A file downloads. Keep it private; it is a password.
4. Open the file and copy the `client_email` value (it ends `iam.gserviceaccount.com`).
5. In Search Console, open Settings, then Users and permissions, and add that email as a user with **Restricted** (read-only) permission.
6. Save the key file somewhere outside this folder, and put its path in `.env`:

```
GOOGLE_SERVICE_ACCOUNT_FILE=/path/to/service-account-key.json
```

## Path B: an OAuth refresh token

Use this if your organisation will not let you create service account keys.

1. In Google Cloud, enable the Search Console API, then create **OAuth client credentials** (type: Desktop app).
2. Using Google's OAuth 2.0 Playground (or any OAuth tool), authorise the scope `https://www.googleapis.com/auth/webmasters.readonly` with your own client id and secret, signed in as someone with access to the property. Exchange the code for tokens and copy the **refresh token**.
3. Put these in `.env`:

```
GOOGLE_CLIENT_ID=YOUR_CLIENT_ID
GOOGLE_CLIENT_SECRET=YOUR_CLIENT_SECRET
GOOGLE_REFRESH_TOKEN=YOUR_REFRESH_TOKEN
```

## Run it

```
node scripts/gsc.mjs --brand my-business --site sc-domain:example.com
node tools/build.mjs
```

`--site` is the property exactly as Search Console shows it: `sc-domain:example.com` for a domain property, or the full address with a trailing slash (`https://www.example.com/`) for a URL-prefix property. Or set `GSC_SITE` in `.env`.

You get daily clicks and impressions for 28 days, the totals, the 28 days before, click-through rate, average position, and your top 10 queries and pages. Search Console runs about three days behind, so the window ends three days ago.

**If it fails:** "403" or "no permission" almost always means the service account's email has not been added to the property.
