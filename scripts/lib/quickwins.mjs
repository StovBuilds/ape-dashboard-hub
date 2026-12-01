// Search Console "quick wins" analyser. Pure functions; scripts/quickwins.mjs fetches and calls it.
// Section shape: SCHEMA.md `quickWins`. Every row is real Search Console data; only `potential` is an
// estimate, and the app labels it as one.
//
//   striking   query x page at average position 8-15 with real impressions (last 90 days), by impressions
//   unanswered high impressions, click rate well under what that position usually gets
//   questions  8+ word searches, or ones starting how/what/why/can/is, word for word
//   branded    branded vs non-branded clicks and impressions per week, 16 months (brand terms per brand)
//   top        the five with the most clicks on the table, for the Overview digest

const DAY = 864e5;
const iso = (d) => d.toISOString().slice(0, 10);

// Typical organic click rate by position (rounded). Public CTR studies differ by a few points; this is a
// yardstick for "well under", not a promise. Past 20 we don't judge.
const CTR_BY_POS = [0, 0.28, 0.16, 0.11, 0.08, 0.06, 0.045, 0.035, 0.028, 0.023, 0.02, 0.014, 0.012, 0.011, 0.01, 0.009, 0.008, 0.007, 0.007, 0.006, 0.006];
export function expectedCtr(pos) {
  if (!(pos >= 1)) return 0;
  const lo = Math.floor(pos), hi = Math.ceil(pos);
  if (lo >= 20) return CTR_BY_POS[20];
  const f = pos - lo;
  return CTR_BY_POS[lo] * (1 - f) + CTR_BY_POS[Math.min(hi, 20)] * f;
}

/** Escape a literal for a regex (works for both JS and Search Console's RE2). */
export const escapeRe = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export const LONG_RE = /^(?:\S+\s+){7,}\S+$/;
export const QUESTION_RE = /^(how|what|why|can|is)\b/i;
const r1 = (n) => Math.round(n * 10) / 10;

/** A page URL as a short path for action text. */
export function pathOf(url) {
  try { const u = new URL(url); return (u.pathname || "/") + (u.search || ""); } catch { return String(url || ""); }
}

/** Group query x page rows by query; keep the page with the most impressions and totals over all pages. */
export function byQuery(rows) {
  const m = new Map();
  for (const r of rows) {
    const q = String(r.query || "").trim();
    if (!q) continue;
    const e = m.get(q) || { query: q, clicks: 0, impressions: 0, posW: 0, pages: [] };
    e.clicks += r.clicks; e.impressions += r.impressions; e.posW += r.position * r.impressions;
    e.pages.push({ page: r.page, impressions: r.impressions, clicks: r.clicks, position: r.position });
    m.set(q, e);
  }
  return [...m.values()].map((e) => {
    e.pages.sort((a, b) => b.impressions - a.impressions);
    const position = e.impressions ? e.posW / e.impressions : null;
    return { query: e.query, page: e.pages[0].page, otherPages: e.pages.length - 1, clicks: e.clicks, impressions: e.impressions,
      ctr: e.impressions ? e.clicks / e.impressions : 0, position: position == null ? null : r1(position) };
  });
}

const monthly = (n, days) => Math.max(0, Math.round((n * 30) / days));

export function analyse({ rows, days = 90, brandRe = null, minStrike = 20, minUnanswered = 40, limit = 25 }) {
  const qs = byQuery(rows).filter((q) => !(brandRe && brandRe.test(q.query)));   // quick wins are about non-branded demand
  const row = (q, kind, potentialCtr, action) => ({ kind, query: q.query, page: q.page, otherPages: q.otherPages, clicks: q.clicks, impressions: q.impressions,
    ctr: Math.round(q.ctr * 10000) / 10000, position: q.position, potential: monthly(q.impressions * Math.max(0, potentialCtr - q.ctr), days), action });

  const striking = qs.filter((q) => q.position >= 7.5 && q.position < 15.5 && q.impressions >= minStrike)
    .sort((a, b) => b.impressions - a.impressions).slice(0, limit)
    .map((q) => row(q, "striking", expectedCtr(3),
      `Push ${pathOf(q.page)}: link to it from your related pages with "${q.query}" in the link text, and work "${q.query}" into its title.`));

  const unanswered = qs.filter((q) => q.position >= 1 && q.position <= 10 && q.impressions >= minUnanswered && q.ctr < expectedCtr(q.position) * 0.35)
    .map((q) => row(q, "unanswered", expectedCtr(q.position),
      `Answer "${q.query}" in the first lines of ${pathOf(q.page)}, then make its title and description promise that answer.`))
    .sort((a, b) => b.potential - a.potential).slice(0, limit);

  const questions = qs.filter((q) => LONG_RE.test(q.query) || QUESTION_RE.test(q.query))
    .sort((a, b) => b.impressions - a.impressions).slice(0, 40)
    .map((q) => row(q, "question", expectedCtr(Math.min(q.position || 20, 3)),
      q.position <= 10
        ? `Answer it word for word in the first lines of ${pathOf(q.page)}.`
        : `Add a section to ${pathOf(q.page)} with this question as its heading and a direct answer under it.`));

  // the digest: most clicks on the table, one row per search
  const seen = new Set(), top = [];
  for (const x of [...unanswered, ...striking, ...questions].sort((a, b) => b.potential - a.potential || b.impressions - a.impressions)) {
    if (seen.has(x.query) || x.potential < 1) continue;
    seen.add(x.query); top.push(x);
    if (top.length === 5) break;
  }
  return { striking, unanswered, questions, top };
}

/** Monday of the week a date falls in. */
export function weekOf(dateStr) {
  const t = Date.parse(`${dateStr}T00:00:00Z`), dow = (new Date(t).getUTCDay() + 6) % 7;
  return iso(new Date(t - dow * DAY));
}
/** Daily rows (total, branded, non-branded) -> full weeks. Google hides some searches (anonymised queries):
 *  they are in the total but match neither filter, so `hidden` = total - branded - non-branded. */
export function weekly({ total, branded, nonBranded }, today) {
  const thisWeek = weekOf(today);
  const m = new Map();
  const add = (rows, k) => { for (const r of rows || []) { const w = weekOf(r.date); if (w >= thisWeek) continue;
    const e = m.get(w) || { week: w, brandedClicks: 0, nonBrandedClicks: 0, totalClicks: 0, brandedImpressions: 0, nonBrandedImpressions: 0, totalImpressions: 0 };
    e[k + "Clicks"] += r.clicks; e[k + "Impressions"] += r.impressions; m.set(w, e); } };
  add(total, "total"); add(branded, "branded"); add(nonBranded, "nonBranded");
  return [...m.values()].sort((a, b) => a.week.localeCompare(b.week))
    .map((e) => ({ ...e, hiddenClicks: Math.max(0, e.totalClicks - e.brandedClicks - e.nonBrandedClicks), hiddenImpressions: Math.max(0, e.totalImpressions - e.brandedImpressions - e.nonBrandedImpressions) }));
}

/** Build the section. `gsc(site, start, end, dimensions, opts)` returns Search Console rows ({keys, clicks, impressions, ctr, position}). */
export async function quickWins({ gsc, property, brandTerms = [], today = iso(new Date()) }) {
  const end = new Date(Date.parse(`${today}T00:00:00Z`) - 2 * DAY);       // Search Console lags ~2 days
  const start = new Date(end - 89 * DAY), start16 = new Date(end - 485 * DAY);
  const terms = brandTerms.map((t) => String(t).toLowerCase().trim()).filter(Boolean);
  const expr = terms.length ? terms.map(escapeRe).join("|") : null;   // terms are literal text, never patterns
  const brandRe = expr ? new RegExp(expr, "i") : null;
  const qp = [];
  for (let startRow = 0; startRow < 100000; startRow += 25000) {
    const page = await gsc(property, iso(start), iso(end), ["query", "page"], { rowLimit: 25000, startRow });
    qp.push(...page);
    if (page.length < 25000) break;
  }
  const rows = qp.map((r) => ({ query: r.keys[0], page: r.keys[1], clicks: r.clicks, impressions: r.impressions, position: r.position }));
  const daily = (rs) => rs.map((r) => ({ date: r.keys[0], clicks: r.clicks, impressions: r.impressions }));
  const f = (operator) => ({ dimensionFilterGroups: [{ filters: [{ dimension: "query", operator, expression: expr }] }] });
  const [total, branded, nonBranded] = await Promise.all([
    gsc(property, iso(start16), iso(end), ["date"], { rowLimit: 1000 }),
    expr ? gsc(property, iso(start16), iso(end), ["date"], { rowLimit: 1000, ...f("includingRegex") }) : Promise.resolve([]),
    expr ? gsc(property, iso(start16), iso(end), ["date"], { rowLimit: 1000, ...f("excludingRegex") }) : Promise.resolve([]),
  ]);
  const a = analyse({ rows, days: 90, brandRe });
  const weeks = expr ? weekly({ total: daily(total), branded: daily(branded), nonBranded: daily(nonBranded) }, today) : [];
  const last4 = weeks.slice(-4), sum = (k) => last4.reduce((s, w) => s + w[k], 0);
  return {
    status: "ok", property, from: iso(start), to: iso(end), days: 90, weekOf: weekOf(today),
    counts: { striking: a.striking.length, unanswered: a.unanswered.length, questions: a.questions.length, queries: new Set(rows.map((r) => r.query)).size },
    top: a.top, striking: a.striking, unanswered: a.unanswered, questions: a.questions,
    branded: expr ? { terms, from: weeks[0]?.week ?? null, weeks,
      last4: { branded: sum("brandedClicks"), nonBranded: sum("nonBrandedClicks"), hidden: sum("hiddenClicks") } } : null,
    note: "Searches from the last 90 days of Search Console, branded searches left out. Potential is an estimate: extra clicks a month at a typical click rate.",
  };
}
