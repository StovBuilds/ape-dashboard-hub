#!/usr/bin/env node
// Small local website check -> snapshot.site. Fetches only YOUR site; calls no third-party API.
//   node scripts/website-check.mjs --brand my-business --url https://www.example.com
// For the fuller free check, use https://adaptprogressevolve.com/website-check in a browser.
import { parseArgs, loadBrand, saveSection, die } from "./lib.mjs";

const args = parseArgs();
const brand = loadBrand(args);
const url = args.url || (brand.data.brand?.domain ? `https://${brand.data.brand.domain}` : die("give --url https://www.example.com"));
const origin = new URL(url).origin;
const UA = "Mozilla/5.0 (compatible; ape-dashboard-hub-check/1.0)";

async function get(u, ua = UA) {
  try {
    const res = await fetch(u, { headers: { "user-agent": ua, accept: "text/html,*/*" }, redirect: "follow", signal: AbortSignal.timeout(15000) });
    return { ok: res.ok, status: res.status, type: res.headers.get("content-type") || "", robotsTag: res.headers.get("x-robots-tag") || "", text: res.ok ? (await res.text()).slice(0, 2_000_000) : "" };
  } catch (e) { return { ok: false, status: 0, type: "", robotsTag: "", text: "", error: String(e.cause?.code || e.message) }; }
}
const R = (id, name, status, detail, fix = "Nothing to do.") => ({ id, name, status, detail, fix });

// -- fetch ----------------------------------------------------------------------------
const home = await get(origin + "/");
const asBot = await get(origin + "/", "Mozilla/5.0 (compatible; GPTBot/1.2; +https://openai.com/gptbot)");
const robots = await get(origin + "/robots.txt");
const llms = await get(origin + "/llms.txt");
const checks = [];

// -- loads ------------------------------------------------------------------------------
checks.push(!home.ok
  ? R("loads", "Loads for search engines and AI assistants", "fail", `Home page ${home.status ? `returned ${home.status}` : `did not load (${home.error})`}.`, "Make sure the home page loads for everyone, with no login or blocking page in front.")
  : !asBot.ok ? R("loads", "Loads for search engines and AI assistants", "warn", `Home page loads normally but returned ${asBot.status || "an error"} to an AI crawler's user agent.`, "Check your firewall or bot protection is not blocking AI crawlers you want to be found by.")
  : R("loads", "Loads for search engines and AI assistants", "pass", `Home page returned ${home.status} to a browser and to an AI crawler user agent.`));

// -- robots -----------------------------------------------------------------------------
const SEARCH_BOTS = ["oai-searchbot", "perplexitybot", "chatgpt-user", "claude-user", "claude-searchbot"], TRAIN_BOTS = ["gptbot", "claudebot", "google-extended"];
function blocked(txt, bot) {
  const groups = []; let cur = null, lastWasUA = false;
  for (const raw of txt.split(/\r?\n/)) {
    const line = raw.replace(/#.*/, "").trim(); const m = /^([a-z-]+)\s*:\s*(.*)$/i.exec(line); if (!m) continue;
    const k = m[1].toLowerCase(), v = m[2].trim();
    if (k === "user-agent") { if (!lastWasUA) { cur = { agents: [], rules: [] }; groups.push(cur); } cur.agents.push(v.toLowerCase()); lastWasUA = true; }
    else { lastWasUA = false; if (cur && (k === "disallow" || k === "allow")) cur.rules.push([k, v]); }
  }
  const g = groups.find((x) => x.agents.includes(bot)) || groups.find((x) => x.agents.includes("*"));
  return !!g && g.rules.some(([k, v]) => k === "disallow" && v === "/") && !g.rules.some(([k, v]) => k === "allow" && v === "/");
}
if (!robots.ok || /<html/i.test(robots.text.slice(0, 500))) {
  checks.push(R("robots", "AI crawlers allowed in robots.txt", "warn", "No robots.txt found, so nothing is blocked, but you also point nobody to your sitemap.", "Add a robots.txt that allows crawlers and lists your sitemap."));
} else {
  const bs = SEARCH_BOTS.filter((b) => blocked(robots.text, b)), bt = TRAIN_BOTS.filter((b) => blocked(robots.text, b));
  checks.push(bs.length ? R("robots", "AI crawlers allowed in robots.txt", "fail", `robots.txt blocks ${bs.join(", ")}.`, "Remove the Disallow lines for the AI crawlers you want to be found by.")
    : bt.length ? R("robots", "AI crawlers allowed in robots.txt", "warn", `robots.txt blocks ${bt.join(", ")} (crawlers that collect training data). Search and answer crawlers are allowed.`, "Fine if you chose that. If you want maximum reach, allow them too.")
    : R("robots", "AI crawlers allowed in robots.txt", "pass", "robots.txt does not block the main AI crawlers."));
}

// -- llms.txt -------------------------------------------------------------------------------
checks.push(llms.ok && !/html/i.test(llms.type) && llms.text.trim().length > 20
  ? R("llms", "llms.txt", "pass", `/llms.txt found (${llms.text.trim().length} characters).`)
  : R("llms", "llms.txt", "warn", "No /llms.txt found.", "Add /llms.txt: a short plain-text summary of who you are, where you work and what you do."));

// -- sitemap ----------------------------------------------------------------------------------
const smUrl = /^sitemap:\s*(\S+)/im.exec(robots.text || "")?.[1] || origin + "/sitemap.xml";
let sm = await get(smUrl), locs = [];
const locsOf = (t) => [...t.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/gi)].map((m) => m[1]);
if (sm.ok && /<sitemapindex/i.test(sm.text)) { const first = locsOf(sm.text)[0]; if (first) { const sub = await get(first); locs = locsOf(sub.text); } }
else if (sm.ok) locs = locsOf(sm.text);
checks.push(sm.ok && locs.length
  ? R("sitemap", "Sitemap", "pass", `${new URL(smUrl).pathname} lists ${/<sitemapindex/i.test(sm.text) ? "at least " : ""}${locs.length} page${locs.length === 1 ? "" : "s"}.`)
  : R("sitemap", "Sitemap", "warn", `No usable sitemap at ${new URL(smUrl).pathname}.`, "Add a sitemap.xml listing every page, and point to it from robots.txt."));

// -- pages to sample --------------------------------------------------------------------------
const sample = [{ url: origin + "/", res: home }];
for (const u of locs.filter((u) => u.replace(/\/$/, "") !== origin).slice(0, 9)) sample.push({ url: u, res: await get(u) });
const pages = sample.filter((p) => p.res.ok && /html/i.test(p.res.type + p.res.text.slice(0, 200)));

const metaDesc = (h) => (/<meta[^>]+name=["']description["'][^>]*>/i.exec(h)?.[0].match(/content=["']([^"']*)["']/i)?.[1] || "").trim();
const title = (h) => (/<title[^>]*>([^<]*)<\/title>/i.exec(h)?.[1] || "").trim();
const missing = pages.filter((p) => !metaDesc(p.res.text) || !title(p.res.text));
checks.push(!pages.length ? R("meta", "Title and meta description on every page", "fail", "No page could be read.", "Fix the page loading problem first.")
  : !metaDesc(home.text) || !title(home.text) ? R("meta", "Title and meta description on every page", "fail", "The home page has no " + (!title(home.text) ? "title" : "meta description") + ".", "Give the home page a title and a one-sentence description.")
  : missing.length ? R("meta", "Title and meta description on every page", "warn", `${missing.length} of ${pages.length} pages checked have no title or meta description.`, "Write one sentence per page saying what it is for.")
  : R("meta", "Title and meta description on every page", "pass", `All ${pages.length} pages checked have a title and meta description.`));

// -- schema ------------------------------------------------------------------------------------
const types = new Set();
const collect = (n) => { if (!n || typeof n !== "object") return; if (Array.isArray(n)) return n.forEach(collect); if (n["@type"]) [].concat(n["@type"]).forEach((t) => types.add(t)); collect(n["@graph"]); };
for (const m of (home.text || "").matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) { try { collect(JSON.parse(m[1])); } catch { /* ignore bad JSON */ } }
checks.push(types.size ? R("schema", "Structured data", "pass", `Found ${[...types].join(", ")}.`)
  : R("schema", "Structured data", "warn", "No JSON-LD structured data on the home page.", "Add LocalBusiness structured data: name, address, phone, opening hours, area served."));

// -- noindex -------------------------------------------------------------------------------------
const noidx = pages.filter((p) => /noindex/i.test(p.res.robotsTag) || /<meta[^>]+name=["']robots["'][^>]*noindex/i.test(p.res.text));
checks.push(noidx.length ? R("noindex", "Accidental noindex", "fail", `${noidx.length} page${noidx.length === 1 ? " is" : "s are"} marked noindex, including ${new URL(noidx[0].url).pathname}.`, "Remove the noindex tag or header from pages you want found.")
  : R("noindex", "Accidental noindex", "pass", `None of the ${pages.length} pages checked is marked noindex.`));

// -- text without JavaScript ----------------------------------------------------------------------
const words = (home.text || "").replace(/<(script|style|noscript)[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]+>/g, " ").replace(/&[a-z#0-9]+;/gi, " ").split(/\s+/).filter(Boolean).length;
checks.push(!home.ok ? R("nojs", "Text readable without JavaScript", "fail", "Home page did not load.", "Fix the page loading problem first.")
  : words >= 100 ? R("nojs", "Text readable without JavaScript", "pass", `Main text is in the HTML (about ${words} words).`)
  : words >= 30 ? R("nojs", "Text readable without JavaScript", "warn", `Only about ${words} words are in the HTML before JavaScript runs.`, "Make sure your main text, services and contact details are in the page itself, not added by scripts.")
  : R("nojs", "Text readable without JavaScript", "fail", `Almost no text (${words} words) is in the HTML. AI crawlers and some search engines will see an empty page.`, "Serve your main text in the HTML (server-side or pre-rendered), not only through JavaScript."));

const points = { pass: 100, warn: 50, fail: 0 };
const summary = { pass: 0, warn: 0, fail: 0 };
for (const c of checks) summary[c.status]++;
saveSection(brand, "site", {
  status: "ok", asOf: null, domain: new URL(url).hostname,
  score: Math.round(checks.reduce((a, c) => a + points[c.status], 0) / checks.length),
  summary, source: "Local check (scripts/website-check.mjs)", checks,
});
for (const c of checks) console.log(`${c.status.toUpperCase().padEnd(4)} ${c.id.padEnd(8)} ${c.detail}`);
