#!/usr/bin/env node
// AI crawler visits -> snapshot.crawlers, from a combined-format access log (nginx, Apache, most CDNs can export it).
//   node scripts/crawlers-from-log.mjs --brand my-business --log /var/log/nginx/access.log [--log access.log.1.gz] [--days 30]
// Counts requests that got a 2xx/3xx answer, by user agent. Needs a log that covers the days you ask for.
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { parseArgs, loadBrand, saveSection, die, iso, addDays } from "./lib.mjs";

const args = parseArgs(process.argv.slice(2), { multi: ["log"] });
if (!args.log?.length) die("give --log <access log file> (repeat it for more files; .gz is fine)");
const days = Number(args.days || 30);
const brand = loadBrand(args);

// Matched case-insensitively inside the user agent. Google-Extended and Applebot-Extended are robots.txt
// tokens only: they normally never show in logs, so they will usually count zero.
const BOTS = [
  ["GPTBot", "train"], ["ClaudeBot", "train"], ["Google-Extended", "train"], ["CCBot", "train"],
  ["OAI-SearchBot", "search"], ["PerplexityBot", "search"], ["Claude-SearchBot", "search"],
  ["ChatGPT-User", "user"], ["Claude-User", "user"], ["Perplexity-User", "user"],
];
const MONTHS = { Jan: 0, Feb: 1, Mar: 2, Apr: 3, May: 4, Jun: 5, Jul: 6, Aug: 7, Sep: 8, Oct: 9, Nov: 10, Dec: 11 };
const LINE = /^\S+ \S+ \S+ \[(\d{1,2})\/(\w{3})\/(\d{4}):(\d\d):(\d\d):(\d\d) ([+-]\d{4})\] "(?:\S+) (\S+)[^"]*" (\d{3}) \S+ "[^"]*" "([^"]*)"/;

const today = new Date(); const end = iso(today);
const startCur = iso(addDays(today, -(days - 1))), startPrev = iso(addDays(today, -(2 * days - 1)));
const daily = new Map(), byBot = new Map(), pages = new Map(); let total = 0, prevTotal = 0, lines = 0, bad = 0;

for (const f of args.log) {
  let buf; try { buf = readFileSync(f); } catch { die(`cannot read ${f}`); }
  if (f.endsWith(".gz")) buf = gunzipSync(buf);
  for (const line of buf.toString("utf8").split("\n")) {
    if (!line.trim()) continue; lines++;
    const m = LINE.exec(line); if (!m) { bad++; continue; }
    const [, dd, mon, yyyy, hh, mi, ss, tz, path, status, ua] = m;
    if (Number(status) >= 400) continue;
    const bot = BOTS.find(([b]) => ua.toLowerCase().includes(b.toLowerCase())); if (!bot) continue;
    const off = (tz[0] === "-" ? -1 : 1) * (Number(tz.slice(1, 3)) * 60 + Number(tz.slice(3)));
    const day = iso(new Date(Date.UTC(+yyyy, MONTHS[mon], +dd, +hh, +mi, +ss) - off * 60000));
    if (day >= startCur && day <= end) {
      total++; daily.set(day, (daily.get(day) || 0) + 1);
      const b = byBot.get(bot[0]) || { bot: bot[0], tier: bot[1], reads: 0 }; b.reads++; byBot.set(bot[0], b);
      const p = path.split("?")[0]; pages.set(p, (pages.get(p) || 0) + 1);
    } else if (day >= startPrev && day < startCur) prevTotal++;
  }
}
if (bad > lines * 0.5) die(`${bad} of ${lines} log lines did not look like the combined log format. Check the log format.`);

const series = [];
for (let i = days - 1; i >= 0; i--) { const d = iso(addDays(today, -i)); series.push({ date: d, reads: daily.get(d) || 0 }); }
const bots = [...byBot.values()].sort((a, b) => b.reads - a.reads);
const byTier = { train: 0, search: 0, user: 0 };
for (const b of bots) byTier[b.tier] += b.reads;
saveSection(brand, "crawlers", {
  status: "ok", asOf: null, days, total, prevTotal, byTier, byBot: bots, daily: series,
  topPages: [...pages].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([path, reads]) => ({ path, reads })),
});
if (!args["no-warn"] && prevTotal === 0) console.log("Note: nothing found in the previous period. If your log is shorter than twice --days, prevTotal will be too low.");
