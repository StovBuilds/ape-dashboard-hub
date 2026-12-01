// Gets a Google access token, either from a service-account JSON key (signed with node:crypto, RS256)
// or from an OAuth refresh token. Used by gsc.mjs and ga4.mjs. Secrets are never printed.
import { readFileSync } from "node:fs";
import { createSign } from "node:crypto";
import { secret, die, getJson } from "./lib.mjs";

const b64url = (b) => Buffer.from(b).toString("base64url");

export async function googleToken(scope) {
  const keyFile = secret("GOOGLE_SERVICE_ACCOUNT_FILE");
  if (keyFile) {
    let key;
    try { key = JSON.parse(readFileSync(keyFile, "utf8")); } catch { die("could not read the service account key file named in GOOGLE_SERVICE_ACCOUNT_FILE"); }
    if (!key.client_email || !key.private_key) die("that key file is not a Google service account key (no client_email / private_key)");
    const now = Math.floor(Date.now() / 1000);
    const uri = key.token_uri || "https://oauth2.googleapis.com/token";
    const head = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
    const claim = b64url(JSON.stringify({ iss: key.client_email, scope, aud: uri, iat: now, exp: now + 3600 }));
    const sig = createSign("RSA-SHA256").update(`${head}.${claim}`).sign(key.private_key).toString("base64url");
    const r = await getJson(uri, {
      method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${head}.${claim}.${sig}` }),
    });
    return r.access_token;
  }
  const refresh = secret("GOOGLE_REFRESH_TOKEN");
  if (refresh) {
    const r = await getJson(secret("GOOGLE_TOKEN_URL") || "https://oauth2.googleapis.com/token", {
      method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "refresh_token", refresh_token: refresh,
        client_id: secret("GOOGLE_CLIENT_ID", true), client_secret: secret("GOOGLE_CLIENT_SECRET", true),
      }),
    });
    return r.access_token;
  }
  return die("no Google credentials. Set GOOGLE_SERVICE_ACCOUNT_FILE (service account), or GOOGLE_CLIENT_ID + GOOGLE_CLIENT_SECRET + GOOGLE_REFRESH_TOKEN (OAuth). See .env.example.");
}
