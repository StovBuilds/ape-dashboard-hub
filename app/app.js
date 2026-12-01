// Dashboard hub: the app view. Reads window.HUB_DATA (data/hub-data.js, built from data/*.json by
// tools/build.mjs; schema in SCHEMA.md). No server, no sign-in: host it anywhere static, or open the file.
// Based on the AI by APE client dashboard (MIT).
// Security: every API string is untrusted. All DOM is built with createElement + textContent
// (h()/s() below); nothing from the API ever reaches innerHTML, and URLs are only linked when
// they parse as http(s). No inline script anywhere (the Worker sends a strict CSP).
(() => {
  'use strict';

  // ── DOM HELPERS ───────────────────────────────────────────────────────────────────────────────
  const $ = (sel) => document.querySelector(sel);
  const SVGNS = 'http://www.w3.org/2000/svg';
  function setAttrs(el, attrs) {
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === 'style') for (const [p, val] of Object.entries(v)) el.style.setProperty(p, String(val));
      else if (k === 'on') for (const [ev, fn] of Object.entries(v)) el.addEventListener(ev, fn);
      else el.setAttribute(k, v === true ? '' : String(v));
    }
    return el;
  }
  function add(el, kids) {
    for (const k of kids.flat(Infinity)) {
      if (k == null || k === false || k === '') continue;
      el.append(k.nodeType ? k : document.createTextNode(String(k)));
    }
    return el;
  }
  const h = (tag, attrs, ...kids) => add(setAttrs(document.createElement(tag), attrs), kids);
  const s = (tag, attrs, ...kids) => add(setAttrs(document.createElementNS(SVGNS, tag), attrs), kids);

  // icons are constants (never API data): [tag, attrs] lists on a 24 grid
  const P = (d) => ['path', { d }];
  const ICON = {
    home: [P('M4 11 12 4l8 7M6 10v9h4v-5h4v5h4v-9')],
    spark: [P('M12 3l2 5.5 5.5 2-5.5 2-2 5.5-2-5.5-5.5-2 5.5-2L12 3Z')],
    search: [['circle', { cx: 11, cy: 11, r: 6 }], P('m16 16 4 4')],
    bot: [['rect', { x: 5, y: 8, width: 14, height: 10, rx: 3 }], P('M12 4v4M9.5 13h.01M14.5 13h.01')],
    bulb: [P('M9 18h6M10 21h4M8 14a6 6 0 1 1 8 0c-.7.6-1 1.3-1 2H9c0-.7-.3-1.4-1-2Z')],
    doc: [P('M7 3h7l4 4v14H7zM14 3v4h4M10 12h5M10 16h5')],
    report: [P('M5 20V10M10 20V4M15 20v-7M20 20v-12')],
    click: [P('m9 9 10 4-4.5 1.5L13 19 9 9ZM5 3v3M3 5h3M3.5 9.5 5 8')],
    check: [P('m5 12.5 4.5 4.5L19 7.5')],
    cal: [['rect', { x: 4, y: 5, width: 16, height: 15, rx: 2.5 }], P('M4 10h16M8 3v4M16 3v4')],
    eye: [P('M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z'), ['circle', { cx: 12, cy: 12, r: 2.5 }]],
    plug: [P('M9 3v5M15 3v5M7 8h10v3a5 5 0 0 1-10 0V8ZM12 16v5')],
    warn: [P('M12 4 2.5 20h19L12 4ZM12 10v4.5M12 17.5h.01')],
    grid: [['rect', { x: 4, y: 4, width: 7, height: 7, rx: 1.5 }], ['rect', { x: 13, y: 4, width: 7, height: 7, rx: 1.5 }], ['rect', { x: 4, y: 13, width: 7, height: 7, rx: 1.5 }], ['rect', { x: 13, y: 13, width: 7, height: 7, rx: 1.5 }]],
    chev: [P('m6 9 6 6 6-6')],
    sun: [['circle', { cx: 12, cy: 12, r: 4 }], P('M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M18.4 5.6 17 7M7 17l-1.4 1.4')],
    moon: [P('M20 14.5A8 8 0 0 1 9.5 4a7 7 0 1 0 10.5 10.5Z')],
    bolt: [P('M13 3 5 14h6l-1 7 8-11h-6z')],
    globe: [['circle', { cx: 12, cy: 12, r: 8.5 }], P('M3.5 12h17M12 3.5c2.4 2.3 3.5 5.2 3.5 8.5s-1.1 6.2-3.5 8.5c-2.4-2.3-3.5-5.2-3.5-8.5s1.1-6.2 3.5-8.5Z')],
    shield: [P('M12 3.5 5 6v5.5c0 4.2 2.9 7.6 7 9 4.1-1.4 7-4.8 7-9V6l-7-2.5Z'), P('m9 12 2.2 2.2L15.5 10')],
  };
  const ic = (name, cls = 'ico') => s('svg', { class: cls, viewBox: '0 0 24 24', 'aria-hidden': 'true', fill: 'none', stroke: 'currentColor' }, ICON[name].map(([t, a]) => s(t, a)));

  // ── FORMATTING (en-GB; dates as "26 Nov") ─────────────────────────────────────────────────────
  const isNum = (n) => typeof n === 'number' && Number.isFinite(n);
  const NF = new Intl.NumberFormat('en-GB');
  const fmt = (n) => (isNum(n) ? NF.format(n) : '');
  const fmtDec = (n, d = 1) => (isNum(n) ? new Intl.NumberFormat('en-GB', { minimumFractionDigits: d, maximumFractionDigits: d }).format(n) : '');
  const PCT = new Intl.NumberFormat('en-GB', { style: 'percent', maximumFractionDigits: 1 });
  const PCT0 = new Intl.NumberFormat('en-GB', { style: 'percent', maximumFractionDigits: 0 });
  const DAY_UTC = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
  const DAY_LON = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' });
  const TIME_LON = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false });
  const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
  function toDate(v) {
    if (typeof v !== 'string') return null;
    const d = new Date(DATE_ONLY.test(v) ? v + 'T00:00:00Z' : v);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  // "2026-11-25" → "25 Nov" (calendar date); a timestamp → the London date
  const fmtDay = (v) => { const d = toDate(v); return d ? (DATE_ONLY.test(v) ? DAY_UTC : DAY_LON).format(d) : ''; };
  const fmtAsOf = (v) => { const d = toDate(v); return d ? `${DAY_LON.format(d)}, ${TIME_LON.format(d)}` : ''; };
  const str = (v) => (v == null ? '' : String(v));
  const arr = (v) => (Array.isArray(v) ? v : []);
  const ok = (sec) => !!sec && sec.status === 'ok';

  /** Only http(s) URLs become links; anything else (javascript:, data:, junk) is shown as text. */
  function safeUrl(v) {
    try { const u = new URL(str(v)); return u.protocol === 'https:' || u.protocol === 'http:' ? u : null; } catch { return null; }
  }
  function extLink(url, text, cls = 'ds-text-link') {
    const u = safeUrl(url);
    const label = text || str(url);
    if (!u) return h('span', { class: 'clip', title: str(url) }, label);
    return h('a', { class: cls + ' clip', href: u.href, target: '_blank', rel: 'noopener noreferrer', title: u.href }, label);
  }
  const pathOf = (url) => { const u = safeUrl(url); return u ? (u.pathname + u.search) || '/' : str(url); };

  // ── STATE, API, CACHE ─────────────────────────────────────────────────────────────────────────
  const S = { me: null, tok: 0, obs: [], live: [], cache: new Map() };
  const TTL = 5 * 60 * 1000;
  class ApiError extends Error { constructor(status) { super('api ' + status); this.status = status; } }

  // The hosted app fetches these paths from its API; the hub answers them from window.HUB_DATA instead.
  const HUB = () => (window.HUB_DATA && Array.isArray(window.HUB_DATA.brands) ? window.HUB_DATA.brands : []);
  const HUB_ORG = { id: 'hub', name: 'Your businesses' };
  const isOk = (x) => x && x.status === 'ok';
  const brandRow = (b) => ({ brand: { id: b.brand.id, slug: b.brand.id, name: b.brand.name, domain: b.brand.domain || '' }, snapshot: b.snapshot ? derive(b.snapshot) : null });
  // SCHEMA.md: `traffic` and `search` may be written directly; if not, they are derived here from the
  // sections the scripts write today (`analytics` from ga4.mjs, `bing` beside `gsc`). Nothing is invented.
  function derive(sn) {
    const out = { ...sn };
    const an = sn.analytics;
    if (!sn.traffic && isOk(an)) {
      const daily = (Array.isArray(an.daily) ? an.daily : []).map((d) => ({ date: d.date, sessions: d.sessions, pageviews: d.pageviews ?? null }));
      out.traffic = { status: 'ok', days: an.days || daily.length, source: an.source, sessions: an.total && typeof an.total === 'object' ? an.total.sessions : an.total, pageviews: null, prev: null, daily, topPages: [], referrers: [], devices: [], aiReferrals: null, signups: null };
    }
    const g = sn.gsc, bg = sn.bing;
    if (!sn.search && (isOk(g) || isOk(bg))) {
      const engines = [isOk(g) ? 'gsc' : null, isOk(bg) ? 'bing' : null].filter(Boolean);
      const days = new Map();
      for (const e of engines) for (const d of (Array.isArray(sn[e].daily) ? sn[e].daily : [])) {
        const row = days.get(d.date) || { date: d.date, gscClicks: null, gscImpressions: null, bingClicks: null, bingImpressions: null };
        row[e + 'Clicks'] = d.clicks; row[e + 'Impressions'] = d.impressions; days.set(d.date, row);
      }
      const tot = (x) => ({ clicks: x.clicks, impressions: x.impressions });
      out.search = { status: 'ok', engines, days: sn.gsc && sn.gsc.days || 28, daily: [...days.values()].sort((a, z) => String(a.date).localeCompare(String(z.date))),
        totals28: Object.fromEntries(engines.map((e) => [e, tot(sn[e])])), prev28: Object.fromEntries(engines.map((e) => [e, sn[e].prev ? tot(sn[e].prev) : null])),
        bingQueries: isOk(bg) && Array.isArray(bg.topQueries) ? bg.topQueries : [], note: 'Search Console and Bing Webmaster Tools.' };
    }
    return out;
  }
  function hubTotals(rows) {
    const t = { visits: 0, visitsCmp: 0, visitsPrev: 0, bingClicks: 0, bingClicksPrev: 0, gscClicks: 0, gscClicksPrev: 0, gscImpressions: 0, aiReads: 0, aiReadsPrev: 0, keywordsTop10: 0, keywordsTotal: 0, pages: 0, aiNamed: 0, aiAnswers: 0 };
    for (const { snapshot: s } of rows) {
      if (!s) continue;
      if (isOk(s.traffic)) { t.visits += s.traffic.sessions || 0; if (s.traffic.prev && s.traffic.last30) { t.visitsCmp += s.traffic.last30.sessions || 0; t.visitsPrev += s.traffic.prev.sessions || 0; } }
      if (isOk(s.search) && s.search.totals28 && s.search.totals28.bing) { t.bingClicks += s.search.totals28.bing.clicks || 0; t.bingClicksPrev += (s.search.prev28 && s.search.prev28.bing && s.search.prev28.bing.clicks) || 0; }
      if (isOk(s.gsc)) { t.gscClicks += s.gsc.clicks || 0; t.gscClicksPrev += (s.gsc.prev && s.gsc.prev.clicks) || 0; t.gscImpressions += s.gsc.impressions || 0; }
      if (isOk(s.crawlers)) { t.aiReads += s.crawlers.total || 0; t.aiReadsPrev += s.crawlers.prevTotal || 0; }
      if (isOk(s.keywords)) { t.keywordsTop10 += s.keywords.top10 || 0; t.keywordsTotal += s.keywords.total || 0; }
      if (isOk(s.pages)) t.pages += s.pages.total || 0;
      if (isOk(s.ai)) { t.aiNamed += s.ai.named || 0; t.aiAnswers += s.ai.answers || 0; }
    }
    return t;
  }
  async function api(path) {
    const all = HUB();
    if (!all.length) throw new ApiError(404);
    if (path === '/api/me') return { user: { name: 'You', email: '' }, orgs: [{ ...HUB_ORG, role: 'owner', brands: all.map((b) => brandRow(b).brand) }] };
    let m = path.match(/^\/api\/brands\/([^/]+)$/);
    if (m) { const b = all.find((x) => x.brand.id === decodeURIComponent(m[1])); if (!b) throw new ApiError(404); return brandRow(b); }
    m = path.match(/^\/api\/orgs\/([^/]+)\/overview$/);
    if (m) { const rows = all.map(brandRow); return { org: HUB_ORG, brands: rows, totals: hubTotals(rows) }; }
    throw new ApiError(404);
  }
  function cached(key) { const c = S.cache.get(key); return c && c.data && Date.now() - c.t < TTL ? c.data : null; }
  function load(key, path, after) {
    const hit = cached(key);
    if (hit) return Promise.resolve(hit);
    const c = S.cache.get(key);
    if (c && c.p) return c.p;
    const p = api(path).then((data) => { S.cache.set(key, { t: Date.now(), data }); if (after) after(data); return data; },
      (e) => { S.cache.delete(key); throw e; });
    S.cache.set(key, { p });
    return p;
  }
  const loadBrand = (id) => load('b:' + id, '/api/brands/' + encodeURIComponent(id));
  // the org roll-up carries every brand's snapshot, so it also warms the brand cache: switching is instant
  const loadOrg = (id) => load('o:' + id, '/api/orgs/' + encodeURIComponent(id) + '/overview', (d) => {
    for (const row of arr(d.brands)) if (row && row.brand && row.brand.id) S.cache.set('b:' + row.brand.id, { t: Date.now(), data: row });
  });

  // ── ROUTES ────────────────────────────────────────────────────────────────────────────────────
  const NAV = [
    ['Insights', [['overview', 'Overview', 'home'], ['traffic', 'Website traffic', 'globe'], ['ai', 'AI visibility', 'spark'], ['seo', 'SEO & keywords', 'search'], ['crawlers', 'AI crawler visits', 'bot']]],
    ['Content', [['wins', 'Quick wins', 'bolt'], ['opps', 'Page opportunities', 'bulb'], ['site', 'Website check', 'shield'], ['pages', 'Published pages', 'doc']]],
    ['Reporting', [['reports', 'Reports', 'report']]],
  ];
  const TITLES = Object.fromEntries(NAV.flatMap((g) => g[1]).map((i) => [i[0], i[1]]));
  const SOON = new Set(['reports']);
  const ALL_SCREENS = new Set(['overview', 'opps', 'reports']);
  const enc = encodeURIComponent;
  const hrefAll = (orgId, screen = 'overview') => `#/org/${enc(orgId)}/all/${screen}`;
  const hrefBrand = (brandId, screen = 'overview') => `#/brand/${enc(brandId)}/${screen}`;
  const orgs = () => arr(S.me && S.me.orgs);
  const findOrg = (id) => orgs().find((o) => o.id === id);
  function findBrand(id) {
    for (const o of orgs()) { const i = arr(o.brands).findIndex((b) => b.id === id); if (i >= 0) return { org: o, brand: o.brands[i], index: i }; }
    return null;
  }
  function defaultHref() {
    const o = orgs()[0];
    if (!o) return null;
    const bs = arr(o.brands);
    return bs.length === 1 ? hrefBrand(bs[0].id) : hrefAll(o.id);
  }
  function parseRoute() {
    const m = /^#\/(org|brand)\/([^/]+)\/(.+)$/.exec(location.hash);
    if (!m) return null;
    let id; try { id = decodeURIComponent(m[2]); } catch { return null; }
    const rest = m[3].split('/');
    if (m[1] === 'org') {
      const org = findOrg(id);
      if (!org || rest[0] !== 'all') return null;
      return { scope: 'all', org, screen: ALL_SCREENS.has(rest[1]) ? rest[1] : 'overview' };
    }
    const f = findBrand(id);
    if (!f) return null;
    return { scope: 'brand', org: f.org, brand: f.brand, index: f.index, screen: TITLES[rest[0]] ? rest[0] : 'overview' };
  }

  // ── SMALL BUILDING BLOCKS ─────────────────────────────────────────────────────────────────────
  const badge = (text, tone, lead) => h('span', { class: 'ds-status-badge', 'data-tone': tone && tone !== 'neutral' ? tone : null },
    lead || h('span', { class: 'ds-status-badge__glyph', 'aria-hidden': 'true' }), text);
  const muted = (text, title) => h('span', { class: 'muted', title }, text);
  const initials = (name) => (str(name).match(/[A-Za-z0-9]+/g) || ['?']).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
  const avatar = (name, hue, shape) => h('span', { class: 'ds-avatar', 'data-size': 'sm', 'data-shape': shape, 'data-hue': hue, 'aria-hidden': 'true' }, initials(name));
  const hueOf = (i) => (i % 6) + 1;
  const grid = (cls, ...kids) => h('div', { class: 'grid ' + cls }, kids);
  const note = (text) => h('p', { class: 'note' }, text);

  function phead(title, sub, meta) {
    return h('div', { class: 'phead' }, h('div', null, h('h1', null, title), sub ? h('p', null, sub) : null), h('div', { class: 'phead__meta' }, meta));
  }
  const asOfBadge = (v, label = 'Data as of') => (fmtAsOf(v) ? badge(`${label} ${fmtAsOf(v)}`, null, ic('cal')) : null);
  function brandSub(brand) {
    const u = safeUrl('https://' + str(brand.domain));
    return [str(brand.name), ' · ', u && brand.domain ? h('a', { href: u.href, target: '_blank', rel: 'noopener noreferrer' }, str(brand.domain)) : str(brand.domain)];
  }

  function panel(title, body, { sub, acts, flush } = {}) {
    return h('section', { class: 'ds-card panel', 'data-flush': flush ? true : null },
      h('header', { class: 'ds-card__header' },
        h('div', { style: { flex: '1', 'min-width': '0' } }, h('h2', { class: 'ds-card__title' }, title), sub ? h('p', { class: 'panel__sub' }, sub) : null),
        acts ? h('div', { class: 'ds-card__header-actions' }, acts) : null),
      h('div', { class: 'ds-card__body' }, body));
  }

  /** heads: strings, "#" prefix = numeric column. rows: arrays of nodes/strings. */
  function table(heads, rows, { minw = 0, rowAttrs } = {}) {
    const num = heads.map((x) => x.startsWith('#'));
    return h('div', { class: 'ds-data-table', 'data-frame': 'none' }, h('div', { class: 'ds-data-table__scroll' },
      h('table', { class: 'ds-data-table__table', style: { '--_min-w': minw + 'px', 'min-width': minw + 'px' } },
        h('thead', { class: 'ds-data-table__head' }, h('tr', { class: 'ds-data-table__row' },
          heads.map((x, i) => h('th', { class: 'ds-data-table__th' + (num[i] ? ' ds-data-table__num' : ''), scope: 'col' }, num[i] ? x.slice(1) : x)))),
        h('tbody', null, rows.map((r, ri) => setAttrs(h('tr', { class: 'ds-data-table__row' },
          r.map((c, i) => h('td', { class: 'ds-data-table__td' + (num[i] ? ' ds-data-table__num' : '') }, c))), rowAttrs ? rowAttrs(ri) : null))))));
  }
  const primary = (text) => h('span', { class: 'ds-data-table__primary' }, text);
  const share = (v, max, label) => h('span', { style: { display: 'inline-grid', 'grid-template-columns': '56px auto', gap: 'var(--ds-space-2)', 'align-items': 'center' } },
    h('span', { class: 'meter', 'aria-hidden': 'true', style: { '--_v': (max > 0 ? Math.round((v / max) * 100) : 0) + '%' } }, h('i')), h('span', null, label));

  // ── HONEST STATES (docs/API.md: never numbers unless status is "ok") ──────────────────────────
  const SOURCE = { quickWins: 'Search Console quick wins', traffic: 'Site analytics', search: 'Search engine tracking', site: 'The website check', gsc: 'Google Search Console', crawlers: 'AI crawler tracking', pages: 'The sitemap', keywords: 'Keyword rank tracking', ai: 'AI answer checks' };
  const stateTitle = (sec) => (sec && sec.status === 'error' ? 'Could not update' : 'Not connected yet');
  function stateText(sec, key) {
    if (sec && sec.status === 'error') return str(sec.message) || 'The last data pull failed.';
    return `${SOURCE[key]} ${key === 'ai' ? 'are' : 'is'} not set up for this brand yet. Numbers will appear here once ${key === 'ai' ? 'they are' : 'it is'}.`;
  }
  function stateNode(sec, key) {
    const err = !!sec && sec.status === 'error';
    return h('div', { class: 'state', 'data-kind': err ? 'error' : 'empty', role: err ? 'alert' : null },
      h('div', { class: 'state__row' }, h('span', { class: 'chip', 'data-shape': 'round', 'aria-hidden': 'true' }, ic(err ? 'warn' : 'plug')), h('b', null, stateTitle(sec))),
      h('p', null, stateText(sec, key)));
  }
  /** A panel that shows `build()` only when the section is ok, otherwise the honest state. */
  function gated(sec, key, title, build, opts = {}) {
    if (ok(sec)) return panel(title, build(), opts);
    return panel(title, stateNode(sec, key));
  }
  function bigState(icon, title, text, action) {
    return h('section', { class: 'ds-card panel' }, h('div', { class: 'bigstate' },
      h('span', { class: 'chip', 'aria-hidden': 'true' }, ic(icon)), h('h2', null, title), h('p', null, text), action));
  }

  // ── KPI CARDS ─────────────────────────────────────────────────────────────────────────────────
  /** Δ vs the previous period. goodUp=false would flip the colour; direction is always drawn. */
  function deltaNode(cur, prev, suffix) {
    if (!isNum(cur) || !isNum(prev)) return null;
    if (prev === 0) return cur === 0 ? null : h('span', { class: 'muted' }, 'No earlier period to compare');
    const d = (cur - prev) / prev;
    const trend = d > 0 ? 'up' : d < 0 ? 'down' : 'flat';
    const tone = d > 0 ? 'positive' : d < 0 ? 'negative' : 'neutral';
    return h('span', { class: 'ds-stat__delta', 'data-trend': trend, 'data-tone': tone }, `${PCT.format(Math.abs(d))} ${suffix}`);
  }
  function kpi({ label, icon, hue, sec, key, value, unit, meta, spark }) {
    const chip = h('span', { class: 'chip kpi__chip', 'data-hue': hue, 'aria-hidden': 'true' }, ic(icon));
    if (sec !== true && !ok(sec)) {
      const err = !!sec && sec.status === 'error';
      return h('div', { class: 'ds-card kpi' }, chip, h('div', { class: 'ds-stat', 'data-state': err ? 'error' : 'empty' },
        h('span', { class: 'ds-stat__label' }, label), h('span', { class: 'ds-stat__value' }, stateTitle(sec)),
        err ? h('span', { class: 'ds-stat__meta' }, str(sec.message) || 'The last data pull failed.') : null));
    }
    return h('div', { class: 'ds-card kpi' }, chip, h('div', { class: 'ds-stat' },
      h('span', { class: 'ds-stat__label' }, label),
      h('span', { class: 'ds-stat__value' }, value, unit ? [' ', h('span', { class: 'ds-stat__unit' }, unit)] : null),
      h('span', { class: 'ds-stat__meta' }, meta)), spark);
  }
  const daysOf = (sec, fallback) => (isNum(sec && sec.days) ? sec.days : fallback);
  const kpiClicks = (g) => kpi({ label: `Google clicks, ${daysOf(g, 28)} days`, icon: 'click', hue: '3', sec: g, value: fmt(g && g.clicks),
    meta: ok(g) ? deltaNode(g.clicks, g.prev && g.prev.clicks, `on previous ${daysOf(g, 28)} days`) : null,
    spark: ok(g) ? sparkline(arr(g.daily).map((d) => d.clicks)) : null });
  const kpiReads = (c) => kpi({ label: `AI crawler reads, ${daysOf(c, 30)} days`, icon: 'bot', hue: '4', sec: c, value: fmt(c && c.total),
    meta: ok(c) ? deltaNode(c.total, c.prevTotal, `on previous ${daysOf(c, 30)} days`) : null,
    spark: ok(c) ? sparkline(arr(c.daily).map((d) => d.reads)) : null });
  const kpiVisits = (t) => kpi({ label: `Visits, ${daysOf(t, 30)} days`, icon: 'globe', hue: '2', sec: t, value: fmt(t && t.sessions),
    meta: ok(t) ? (t.prev && t.last30 ? deltaNode(t.last30.sessions, t.prev.sessions, `on previous ${daysOf(t, 30)} days`) : muted(`${fmt(t.pageviews)} page views`)) : null,
    spark: ok(t) ? sparkline(arr(t.daily).slice(-30).map((d) => d.sessions)) : null });
  const kpiTop10 = (k) => kpi({ label: 'Keywords in top 10', icon: 'search', hue: '1', sec: k, value: fmt(k && k.top10),
    unit: ok(k) && isNum(k.total) ? `of ${fmt(k.total)} ranked` : null, meta: ok(k) && isNum(k.top3) ? muted(`${fmt(k.top3)} in the top 3`) : null });
  const kpiPages = (p) => kpi({ label: 'Pages in sitemap', icon: 'doc', hue: '7', sec: p, value: fmt(p && p.total),
    meta: ok(p) && arr(p.recent)[0] && fmtDay(p.recent[0].lastmod) ? muted(`Latest change ${fmtDay(p.recent[0].lastmod)}`) : null });

  // ── CHARTS (inline SVG at real pixel size; thin marks, one axis, hover tooltips) ──────────────
  function chartBox(height, draw, label, cls = '') {
    const box = h('div', { class: 'chart ' + cls, role: 'img', 'aria-label': label, style: { 'min-height': height + 'px' } });
    let last = 0;
    const ro = new ResizeObserver((es) => {
      const w = Math.floor(es[0].contentRect.width);
      if (w < 40 || w === last) return;
      last = w;
      box.replaceChildren(s('svg', { width: w, height, viewBox: `0 0 ${w} ${height}` }, draw(w, height)));
    });
    ro.observe(box);
    S.obs.push(ro);
    return box;
  }
  function ticks(max) {
    const m = max > 0 ? max : 1;
    const raw = m / 4, mag = 10 ** Math.floor(Math.log10(raw)), n = raw / mag;
    let step = (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * mag;
    if (step < 1) step = 1;
    const top = Math.ceil(m / step) * step, out = [];
    for (let v = 0; v <= top + step / 2; v += step) out.push(v);
    return out;
  }
  /** points: [{label, value}] · kind "line" or "cols" · unit e.g. "clicks" */
  function seriesChart(points, { kind = 'line', unit, color, height = 200, label }) {
    const pts = points.filter((p) => isNum(p.value));
    if (!pts.length) return note('No daily figures for this period yet.');
    const vals = pts.map((p) => p.value);
    const aria = `${label}. ${pts.length} days, lowest ${fmt(Math.min(...vals))}, highest ${fmt(Math.max(...vals))}.`;
    return chartBox(height, (W, H) => {
      const tk = ticks(Math.max(...vals)), top = tk[tk.length - 1];
      const pad = { l: fmt(top).length * 7 + 14, r: 10, t: 10, b: 24 };
      const pw = W - pad.l - pad.r, ph = H - pad.t - pad.b, n = pts.length;
      const slot = pw / n, x = (i) => pad.l + slot * i + slot / 2, y = (v) => pad.t + ph - (v / top) * ph;
      const out = [];
      for (const v of tk) out.push(s('line', { class: 'gridline', x1: pad.l, x2: W - pad.r, y1: y(v), y2: y(v) }), s('text', { x: pad.l - 8, y: y(v) + 4, 'text-anchor': 'end' }, fmt(v)));
      const every = Math.max(1, Math.ceil(64 / slot));
      pts.forEach((p, i) => { if ((n - 1 - i) % every === 0) out.push(s('text', { x: x(i), y: H - 6, 'text-anchor': i === n - 1 ? 'end' : 'middle', dx: i === n - 1 ? slot / 2 : 0 }, p.label)); });
      const g = s('g', { style: color ? { '--_c': color } : null });
      if (kind === 'line') {
        const d = pts.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p.value).toFixed(1)}`).join('');
        g.append(s('path', { class: 'area', d: `${d}L${x(n - 1).toFixed(1)} ${y(0)}L${x(0).toFixed(1)} ${y(0)}Z` }), s('path', { class: 'line', d }));
      }
      const bw = Math.max(2, Math.min(10, slot * 0.6));
      pts.forEach((p, i) => {
        const pt = s('g', { class: 'pt' });
        if (kind === 'cols') {
          const bh = Math.max(p.value > 0 ? 2 : 0, y(0) - y(p.value));
          pt.append(s('rect', { class: 'col', x: x(i) - bw / 2, y: y(0) - bh, width: bw, height: bh, rx: Math.min(2, bw / 2) }));
        } else {
          pt.append(s('line', { class: 'rule', x1: x(i), x2: x(i), y1: pad.t, y2: y(0) }), s('circle', { class: 'dot', cx: x(i), cy: y(p.value), r: 4 }));
        }
        pt.append(s('rect', { class: 'hit', x: pad.l + slot * i, y: pad.t, width: slot, height: ph, 'data-tip-title': p.label, 'data-tip': `${fmt(p.value)} ${unit}` }));
        g.append(pt);
      });
      out.push(g);
      return out;
    }, aria);
  }
  function sparkline(values) {
    const v = values.filter(isNum);
    if (v.length < 2) return null;
    const box = chartBox(30, (W, H) => {
      const max = Math.max(...v, 1), x = (i) => 1 + (i * (W - 2)) / (v.length - 1), y = (val) => H - 2 - (val / max) * (H - 4);
      return s('path', { class: 'line', style: { 'stroke-width': '1.5' }, d: v.map((val, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(val).toFixed(1)}`).join('') });
    }, '', 'sparkbox');
    box.removeAttribute('role'); box.removeAttribute('aria-label'); box.setAttribute('aria-hidden', 'true');
    return box;
  }
  /** Several series on ONE axis (same unit), e.g. Google vs Bing clicks. series: [{ name, color, values }] aligned to
   *  labels; a null value is a day that series has not reported (gap, not zero). Legend above; ≤4 series also get an
   *  end label; one hover target per day lists every series. */
  function multiChart(labels, series, { unit, height = 220, label }) {
    const all = series.flatMap((x) => x.values.filter(isNum));
    if (!all.length) return note('No daily figures for this period yet.');
    const legend = h('ul', { class: 'legend' }, series.map((x) => {
      const tot = x.values.filter(isNum).reduce((a, v) => a + v, 0);
      return h('li', null, h('i', { style: { '--_c': x.color } }), x.name, h('b', null, fmt(tot)));
    }));
    const aria = `${label}. ${series.map((x) => `${x.name} total ${fmt(x.values.filter(isNum).reduce((a, v) => a + v, 0))} ${unit}`).join('; ')}.`;
    const box = chartBox(height, (W, H) => {
      const tk = ticks(Math.max(...all)), top = tk[tk.length - 1], n = labels.length;
      const endLab = series.length <= 4 && W >= 420 + Math.max(0, ...series.map((x) => x.name.length - 8)) * 6;
      const pad = { l: fmt(top).length * 7 + 14, r: endLab ? Math.max(...series.map((x) => x.name.length)) * 6.2 + 14 : 10, t: 10, b: 24 };
      const pw = W - pad.l - pad.r, ph = H - pad.t - pad.b;
      const slot = pw / n, x = (i) => pad.l + slot * i + slot / 2, y = (v) => pad.t + ph - (v / top) * ph;
      const out = [];
      for (const v of tk) out.push(s('line', { class: 'gridline', x1: pad.l, x2: W - pad.r, y1: y(v), y2: y(v) }), s('text', { x: pad.l - 8, y: y(v) + 4, 'text-anchor': 'end' }, fmt(v)));
      const every = Math.max(1, Math.ceil(64 / slot));
      labels.forEach((l, i) => { if ((n - 1 - i) % every === 0) out.push(s('text', { x: x(i), y: H - 6, 'text-anchor': i === n - 1 ? 'end' : 'middle', dx: i === n - 1 ? slot / 2 : 0 }, l)); });
      const ends = [];
      for (const ser of series) {
        let d = '', pen = false, lastI = -1;
        ser.values.forEach((v, i) => { if (!isNum(v)) { pen = false; return; } d += `${pen ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`; pen = true; lastI = i; });
        out.push(s('path', { class: 'line', d, style: { '--_c': ser.color } }));
        if (endLab && lastI >= 0) ends.push({ ser, i: lastI, y: y(ser.values[lastI]) });
      }
      // end labels: nudge apart so two lines ending close together stay readable
      ends.sort((a, z) => a.y - z.y);
      for (let k = 1; k < ends.length; k++) if (ends[k].y - ends[k - 1].y < 13) ends[k].y = ends[k - 1].y + 13;
      for (const e of ends) out.push(s('circle', { class: 'enddot', cx: x(e.i), cy: y(e.ser.values[e.i]), r: 3, style: { '--_c': e.ser.color } }),
        s('text', { x: W - pad.r + 8, y: e.y + 4 }, e.ser.name));
      labels.forEach((l, i) => {
        const pt = s('g', { class: 'pt' });
        pt.append(s('line', { class: 'rule', x1: x(i), x2: x(i), y1: pad.t, y2: y(0) }));
        for (const ser of series) if (isNum(ser.values[i])) pt.append(s('circle', { class: 'dot', cx: x(i), cy: y(ser.values[i]), r: 4, style: { '--_c': ser.color } }));
        pt.append(s('rect', { class: 'hit', x: pad.l + slot * i, y: pad.t, width: slot, height: ph, 'data-tip-title': l,
          'data-tip': series.map((ser) => `${ser.name} ${isNum(ser.values[i]) ? fmt(ser.values[i]) : 'not reported yet'}`).join(' · ') + ` ${unit}` }));
        out.push(pt);
      });
      return out;
    }, aria);
    return [legend, box];
  }
  /** Horizontal share bars for a short ranked list (top pages, referrers). rows: [{ name, value, mono }] */
  function rankList(rows, { unit, empty }) {
    const rs = rows.filter((r) => r && isNum(r.value) && str(r.name));
    if (!rs.length) return note(empty);
    const max = Math.max(...rs.map((r) => r.value), 1);
    return h('ol', { class: 'ranklist' }, rs.map((r) => h('li', { 'data-tip-title': r.name, 'data-tip': `${fmt(r.value)} ${unit}` },
      h('span', { class: 'ranklist__name' + (r.mono ? ' mono' : '') }, r.name), h('span', { class: 'ranklist__val' }, fmt(r.value)),
      h('span', { class: 'ranklist__bar', style: { '--_v': (r.value / max * 100).toFixed(1) + '%' } }))));
  }
  const dailyPoints = (list, field) => arr(list).map((d) => ({ label: fmtDay(d.date) || str(d.date), value: d[field] }));

  // crawler tiers: colour follows the tier everywhere
  const TIER = {
    search: { label: 'AI search index', what: 'Indexes pages for AI search', c: 'var(--viz-accent)' },
    user: { label: 'Fetching for a person', what: 'An assistant fetching a page live for someone', c: 'var(--viz-4)' },
    train: { label: 'Model training', what: 'Collects pages for model training', c: 'var(--viz-1)' },
  };
  const tierOf = (t) => TIER[t] || { label: str(t) || 'Other', what: '', c: 'var(--ds-rule-strong)' };
  function tierMix(byTier) {
    const parts = ['search', 'user', 'train'].map((k) => [k, isNum(byTier && byTier[k]) ? byTier[k] : 0]);
    const total = parts.reduce((a, p) => a + p[1], 0);
    if (!total) return note('No AI crawler reads in this period.');
    const pct = (v) => PCT0.format(v / total);
    return [
      h('div', { class: 'mix', role: 'img', 'aria-label': parts.map((p) => `${tierOf(p[0]).label} ${fmt(p[1])}`).join(', ') },
        parts.filter((p) => p[1] > 0).map((p) => h('span', { style: { '--_v': p[1], '--_c': tierOf(p[0]).c }, 'data-tip-title': tierOf(p[0]).label, 'data-tip': `${fmt(p[1])} page reads · ${pct(p[1])}` }))),
      h('dl', { class: 'tiers' }, parts.map((p) => [
        h('dt', null, h('i', { style: { '--_c': tierOf(p[0]).c } }), h('span', null, tierOf(p[0]).label, h('small', null, tierOf(p[0]).what))),
        h('dd', null, fmt(p[1])), h('dd', { class: 'muted' }, pct(p[1]))])),
    ];
  }
  function posCell(p) {
    if (!isNum(p)) return muted('Not ranked');
    const on = p <= 3 ? 4 : p <= 10 ? 3 : p <= 20 ? 2 : 1;
    return [h('span', { class: 'bars4', title: p <= 3 ? 'Top 3' : p <= 10 ? 'Page one' : p <= 20 ? 'Page two' : 'Beyond page two' }, [0, 1, 2, 3].map((i) => h('i', { 'data-on': i < on ? true : null }))), fmt(p)];
  }

  // ── TABLES SHARED BY SCREENS ──────────────────────────────────────────────────────────────────
  const queriesTable = (g, limit) => table(['Query', '#Clicks', '#Impressions', '#Avg position'],
    arr(g.topQueries).slice(0, limit).map((q) => [primary(str(q.query)), fmt(q.clicks), fmt(q.impressions), isNum(q.position) ? fmtDec(q.position) : '']), { minw: 400 });
  const emptyRows = (list, text) => (arr(list).length ? null : note(text));

  // ── HORIZON: how far a local business is found on Google Maps (snapshot.reach / .site / .reviews) ──
  // One idea per screen: the distance you stay first, then the strip of search points by distance.
  // Everything shown comes from the snapshot; a section without data shows an honest state.
  const HZ = { q: new Map() };
  const hzIcon = (paths) => h('span', { class: 'hz-ic', 'aria-hidden': 'true' }, s('svg', { viewBox: '0 0 24 24' }, paths.map((d) => s('path', { d }))));
  const HZI = {
    bolt: ['M13 3 5 14h6l-1 7 8-11h-6z'],
    people: ['M9 13a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z', 'M2 20c1-4 4-5 7-5s6 1 7 5', 'M17 6a3 3 0 0 1 0 6'],
    chat: ['M4 5h16v11H9l-5 4z'],
    site: ['M5 5h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z', 'M3 10h18'],
    star: ['m12 3 2.7 5.6 6.1.8-4.5 4.2 1.2 6-5.5-3-5.5 3 1.2-6L3.2 9.4l6.1-.8z'],
  };
  const pl = (n, w) => `${fmt(n)} ${w}${n === 1 ? '' : 's'}`;
  const kmTxt = (v) => (isNum(v) ? fmtDec(v, Number.isInteger(v) ? 0 : 1) : '');
  const hzCard = (cls, icon, title, tag, ...body) => h('section', { class: 'hz-card ' + (cls || '') },
    h('h2', { class: 'hz-lab' }, hzIcon(HZI[icon]), h('span', null, title), tag ? h('span', { class: 'hz-tag' }, tag) : null), body);

  // the website check's own ids → a short action (fix list) and a short label (chips); unknown ids fall back to its name
  const HZ_FIX = { loads: 'Let AI assistants read the site', robots: 'Check the AI crawler rules', llms: 'Publish an llms.txt', sitemap: 'Add a sitemap',
    meta: 'Write the missing page descriptions', schema: 'Complete the business details for Google', noindex: 'Unhide pages from search', nojs: 'Make the text readable without JavaScript' };
  const HZ_CHIP = { loads: 'AI crawlers blocked', robots: 'Crawler rules', llms: 'No llms.txt', sitemap: 'No sitemap', meta: 'Page descriptions',
    schema: 'Business details', noindex: 'Hidden pages', nojs: 'Needs JavaScript' };
  const hzOpen = (site) => arr(site.checks).filter((c) => c && (c.status === 'fail' || c.status === 'warn')).sort((a, z) => (a.status === z.status ? 0 : a.status === 'fail' ? -1 : 1));
  const clip = (t, n) => (t.length <= n ? t : t.slice(0, t.lastIndexOf(' ', n - 1)).replace(/[,;:]$/, '') + '…');

  function hzZones(q) {
    const bands = arr(q.bands).filter((b) => b && isNum(b.km));
    const zoneOf = (b) => (isNum(q.horizonKm) && b.km <= q.horizonKm ? 'z1' : isNum(q.goneKm) && b.km >= q.goneKm ? 'z3' : 'z2');
    return { bands, zoneOf };
  }

  function hzStrip(q) {
    const { bands, zoneOf } = hzZones(q);
    const zones = { z1: [0, 0, 0], z2: [0, 0, 0], z3: [0, 0, 0] };
    for (const b of bands) { const z = zones[zoneOf(b)]; z[0]++; z[1] += b.first || 0; z[2] += b.points || 0; }
    // with no "yours" zone the middle zone is simply where you show; count the points you show at
    const solo = !zones.z1[0];
    const LABEL = { z1: ['Yours'], z2: [solo ? 'Where you show' : 'Fading'], z3: ['Not in the top 20'] };
    const zoneRow = h('div', { class: 'hz-zones', style: { '--_n': bands.length } },
      Object.entries(zones).filter(([, z]) => z[0]).map(([k, z]) => {
        const shown = k === 'z3' || (k === 'z2' && solo) ? bands.filter((b) => zoneOf(b) === k).reduce((n, b) => n + (b.found || 0), 0) : z[1];
        return h('div', { class: 'hz-zone ' + k, style: { 'grid-column': 'span ' + z[0] } }, h('b', null, LABEL[k][0]), h('span', null, `${fmt(shown)} of ${fmt(z[2])}${z[0] > 1 ? ' points' : ''}`));
      }));
    const cells = arr(q.cells);
    const cols = h('div', { class: 'hz-cols', style: { '--_n': bands.length } }, bands.map((b) => {
      const here = cells.filter((c) => c && c.km === b.km).map((c) => (c.rank === 1 ? 'w' : isNum(c.rank) ? 'w2' : c.empty ? 'e' : ''))
        .sort((a, z) => (a === z ? 0 : a === 'w' || (a === 'w2' && z !== 'w') ? -1 : 1));
      return h('div', { class: 'hz-col ' + zoneOf(b), role: 'img', 'aria-label': `${b.km === 0 ? 'Your base' : kmTxt(b.km) + ' km'}: first at ${b.first || 0} of ${b.points || 0} points, in the top 20 at ${b.found || 0}` },
        h('div', { class: 'hz-pts', 'aria-hidden': 'true' }, here.map((c) => h('i', { class: c || null }))),
        h('div', { class: 'hz-km', 'aria-hidden': 'true' }, b.km === 0 ? 'Home' : kmTxt(b.km), b.km === 0 ? null : h('span', null, ' km')),
        h('div', { class: 'hz-ct', 'aria-hidden': 'true' }, `${fmt(b.first || 0)} of ${fmt(b.points || 0)}`));
    }));
    return h('div', { class: 'hz-strip' }, zoneRow, cols,
      h('p', { class: 'hz-key' }, h('i', { class: 'w' }), 'First', h('i', { class: 'w2' }), 'In the top 20', h('i'), 'Not in the top 20', h('i', { class: 'e' }), 'No results at that point'));
  }

  function hzClaim(q, centre) {
    const where = centre ? ` from ${centre}` : '';
    if (isNum(q.horizonKm) && q.horizonKm > 0) {
      const tail = isNum(q.goneKm) ? `By ${kmTxt(q.goneKm)} km, nobody searching can see you.`
        : isNum(q.lastFoundKm) ? `You still show in the top 20 out to ${kmTxt(q.lastFoundKm)} km.` : '';
      return [h('div', { class: 'hz-big' }, kmTxt(q.horizonKm), h('small', null, 'km')),
        h('h1', null, `That is how far${where} you stay first on Google Maps. `, tail ? h('em', null, tail) : null)];
    }
    const pts = arr(q.cells).length || 49;
    return [h('div', { class: 'hz-big' }, fmt(q.found || 0), h('small', null, `of ${fmt(pts)}`)),
      h('h1', null, `Search points${where} where you show in Google Maps' top 20. `,
        h('em', null, !q.found ? 'Other businesses take every place at the points we checked.' : q.first ? `You come first at ${fmt(q.first)} of them.` : 'You are not first at any of them yet.'))];
  }

  function hzFix(q, site) {
    const { bands, zoneOf } = hzZones(q);
    const rows = [];
    const pts = arr(q.cells).length;
    if (!q.found && pts) {
      rows.push(["Get into Google Maps' top 20", `You don't show in the top 20 at any of the ${fmt(pts)} points for this search yet. Reviews and a complete Google profile come first.`, `${pl(pts, 'point')} in play`]);
    } else if (!isNum(q.horizonKm) && q.found > q.first) {
      rows.push(['Come first in more places', `You show at ${fmt(q.found)} points but come first at ${fmt(q.first)}. Reviews and service-area pages move this.`, `${pl(q.found - q.first, 'point')} in play`]);
    }
    let next = isNum(q.horizonKm) ? bands.filter((b) => zoneOf(b) === 'z2') : [];
    if (!next.length && isNum(q.horizonKm)) next = bands.filter((b) => zoneOf(b) === 'z3').slice(0, 1);
    const inPlay = next.reduce((n, b) => n + (b.points - (b.first || 0)), 0);
    if (next.length && inPlay > 0) {
      const lo = next[0].km, hi = next[next.length - 1].km;
      rows.push([lo === hi ? `Win the ${kmTxt(lo)} km ring` : `Win the ${kmTxt(lo)} to ${kmTxt(hi)} km band`,
        'Pages and service areas for the towns at that distance', `${pl(inPlay, 'point')} in play`]);
    }
    if (ok(site)) for (const c of hzOpen(site)) if (rows.length < 3)
      rows.push([HZ_FIX[c.id] || str(c.name), clip(str(c.detail).split(/(?<=\.)\s/)[0], 110), c.status === 'fail' ? 'Fix first' : 'Website check']);
    if (!rows.length) return [note('Nothing open right now: you are first everywhere we checked and the website check passed.')];
    return [h('ol', { class: 'hz-fix' }, rows.map(([t, d, tag], i) => h('li', { class: i === 0 ? 'on' : null },
      h('i', null, String(i + 1).padStart(2, '0')), h('div', null, h('b', null, t), d ? h('small', null, d) : null), h('em', null, tag)))),
      h('p', { class: 'hz-sub' }, 'From your Google Maps grid and website check. No guesses at what each fix is worth.')];
  }

  function hzRivals(q) {
    const instead = arr(q.firstInstead), list = instead.length ? instead : arr(q.firstElsewhere);
    if (!list.length) return [note('Nobody else came first at any point we checked.')];
    const max = Math.max(...list.slice(0, 4).map((x) => x.points || 0), 1);
    return [h('div', { class: 'hz-rivals' }, list.slice(0, 4).map((x) => h('div', { class: 'hz-rival' },
      h('b', null, str(x.name).replace(/ Ltd$/i, '')), h('span', null, pl(x.points, 'point')),
      h('div', { class: 'hz-bar', 'aria-hidden': 'true' }, h('i', { style: { width: Math.round(((x.points || 0) / max) * 100) + '%' } }))))),
      h('p', { class: 'hz-note' }, instead.length ? ['First place at the points where you are ', h('b', null, 'not in the top 20'), '.'] : 'First place at the points where you are not first.')];
  }

  function horizon(b, sn) {
    const r = sn.reach, qs = arr(r.queries).filter((q) => q && q.query);
    if (!qs.length) return [phead('Overview', brandSub(b)), bigState('plug', 'No data yet', 'The Google Maps check has not run for this business yet.')];
    let qi = Math.min(HZ.q.get(b.id) || 0, qs.length - 1);
    const q = qs[qi], site = sn.site, rev = sn.reviews, ai = sn.ai;
    const seg = qs.length > 1 ? h('div', { class: 'hz-seg', role: 'group', 'aria-label': 'Search' }, qs.map((x, i) => {
      const btn = h('button', { type: 'button', class: i === qi ? 'on' : null, 'aria-pressed': i === qi ? 'true' : 'false' }, str(x.query).replace(/^./, (c) => c.toUpperCase()));
      btn.addEventListener('click', () => { HZ.q.set(b.id, i); show(horizon(b, sn)); });
      return btn;
    })) : h('span', { class: 'hz-chip' }, str(q.query).replace(/^./, (c) => c.toUpperCase()));
    const hero = h('section', { class: 'hz-hero', 'aria-label': 'How far you are found on Google Maps' },
      h('div', { class: 'hz-top' },
        h('span', { class: 'hz-chip' }, h('u', { 'aria-hidden': 'true' }), 'How far your name travels on Google Maps'),
        h('div', { class: 'hz-row' }, seg, fmtDay(r.asOf) ? h('span', { class: 'hz-chip' }, `Checked ${fmtDay(r.asOf)}`) : null)),
      h('div', { class: 'hz-claim' }, hzClaim(q, str(r.centre))),
      hzStrip(q));

    const siteCard = ok(site)
      ? hzCard('', 'site', 'Website check', null, h('div', { class: 'hz-num' }, h('div', { class: 'hz-big' }, fmt(site.score)), h('span', null, '/ 100')),
        h('div', { class: 'hz-miss' }, hzOpen(site).slice(0, 3).map((c) => h('span', null, HZ_CHIP[c.id] || str(c.name)))))
      : hzCard('', 'site', 'Website check', site && site.status === 'error' ? 'Could not update' : 'Not run yet', note(site && site.status === 'error' ? str(site.message) || 'The last check failed.' : 'We have not checked this website yet.'));
    const rival = rev && rev.rival && isNum(rev.rival.reviews) ? rev.rival : null;
    const revCard = ok(rev) && isNum(rev.count)
      ? hzCard('', 'star', 'Reviews', null, h('div', { class: 'hz-num' }, h('div', { class: 'hz-big' }, fmt(rev.count)), h('span', null, isNum(rev.rating) ? `at ${fmtDec(rev.rating)} ★` : 'on Google')),
        rival ? h('div', { class: 'hz-miss' }, h('span', { class: 'q' }, `${str(rival.name).replace(/ Ltd$/i, '')}: ${fmt(rival.reviews)}${isNum(rival.rating) ? ' at ' + fmtDec(rival.rating) : ''}`)) : null)
      : hzCard('', 'star', 'Reviews', 'Not connected', note('No Google reviews found for this listing yet.'));
    const aiCard = ok(ai) && isNum(ai.answers) && ai.answers > 0
      ? hzCard('', 'chat', 'AI answers', null, h('div', { class: 'hz-num' }, h('div', { class: 'hz-big' }, fmt(ai.named)), h('span', null, `of ${fmt(ai.answers)} answers name you`)),
        h('p', { class: 'hz-soon' }, `${fmt(arr(ai.questions).length)} questions a customer might ask, put to ${arr(ai.engines).length} assistants${fmtDay(ai.asOf) ? ', checked ' + fmtDay(ai.asOf) : ''}.`),
        h('p', { class: 'hz-note' }, h('a', { class: 'ds-text-link', href: hrefBrand(b.id, 'ai') }, 'See the questions')))
      : hzCard('', 'chat', 'AI answers', 'Coming soon', h('p', { class: 'hz-soon' }, 'Whether ChatGPT, Claude and Gemini name you when someone asks for what you do. We have not run this check for you yet; your results will appear here.'));

    return [
      h('div', { class: 'hz' }, hero,
        h('div', { class: 'hz-cards' },
          hzCard('dark', 'bolt', 'Fix next, to push the horizon out', null, hzFix(q, site)),
          hzCard('', 'people', 'Who is found instead', null, hzRivals(q)),
          aiCard,
          h('div', { class: 'hz-stack' }, siteCard, revCard)),
        h('p', { class: 'hz-foot' }, `${str(r.source) || 'Google Maps'}: ${fmt(arr(q.cells).length)} search points ${kmTxt(r.spacingKm)} km apart around ${str(r.centre) || 'your base'}. Backdrop photo is illustrative.`)),
      winsDigest(b, sn.quickWins),
    ];
  }

  // ── BRAND SCREENS ─────────────────────────────────────────────────────────────────────────────
  const link = (href, text) => h('p', { style: { margin: '0' } }, h('a', { class: 'ds-text-link', href }, text));
  const V = {
    overview(b, sn) {
      if (ok(sn.reach)) return horizon(b, sn);
      const g = sn.gsc, c = sn.crawlers;
      return [
        phead('Overview', brandSub(b), asOfBadge(sn.asOf)),
        grid('g4', kpiVisits(sn.traffic), kpiClicks(g), kpiReads(c), kpiTop10(sn.keywords)),
        winsDigest(b, sn.quickWins),
        grid('g21',
          ok(sn.traffic)
            ? panel('Visits per day', seriesChart(dailyPoints(arr(sn.traffic.daily).slice(-30), 'sessions'), { unit: 'visits', label: 'Visits per day' }),
              { sub: 'Our own analytics, last 30 days', acts: h('a', { class: 'ds-text-link', href: hrefBrand(b.id, 'traffic') }, 'See website traffic') })
            : gated(g, 'gsc', 'Google clicks per day', () => seriesChart(dailyPoints(g.daily, 'clicks'), { unit: 'clicks', label: 'Google clicks per day' }),
              { sub: `Search Console, last ${daysOf(g, 28)} days`, acts: h('a', { class: 'ds-text-link', href: hrefBrand(b.id, 'seo') }, 'See SEO & keywords') }),
          gated(c, 'crawlers', 'AI crawler reads by tier', () => [
            h('div', { class: 'hero-num' }, fmt(c.total), h('small', null, `page reads, ${daysOf(c, 30)} days`)),
            tierMix(c.byTier), link(hrefBrand(b.id, 'crawlers'), 'See crawler visits')])),
        gated(g, 'gsc', 'Top queries', () => emptyRows(g.topQueries, 'No queries recorded in this period.') || queriesTable(g, 8),
          { sub: `Google searches that led to clicks, last ${daysOf(g, 28)} days`, flush: arr(g && g.topQueries).length > 0 }),
      ];
    },

    ai(b, sn) {
      const a = sn.ai;
      const head = phead('AI visibility', 'What AI assistants say when buyers ask. The same questions are asked on every check.', [ok(a) ? asOfBadge(a.asOf, 'Checked') : null, asOfBadge(sn.asOf)]);
      if (!ok(a)) return [head, panel('AI answer checks', stateNode(a, 'ai'))];
      const engines = arr(a.engines).map(str), qs = arr(a.questions);
      const ENGINE = { chatgpt: ['ChatGPT', 'var(--viz-1)'], claude: ['Claude', 'var(--viz-2)'], gemini: ['Gemini', 'var(--viz-3)'], perplexity: ['Perplexity', 'var(--viz-4)'] };
      const eName = (e) => (ENGINE[e] ? ENGINE[e][0] : e.charAt(0).toUpperCase() + e.slice(1));
      const res = (q, e) => (q && q.results && typeof q.results === 'object' ? q.results[e] : null);
      const per = engines.map((e) => ({ e, asked: qs.filter((q) => res(q, e)).length, named: qs.filter((q) => { const r = res(q, e); return r && r.named === true; }).length }));
      const none = qs.filter((q) => engines.every((e) => { const r = res(q, e); return !r || r.named !== true; })).length;
      const cell = (r) => {
        if (!r) return muted('Not checked');
        const names = arr(r.brands).map(str).filter(Boolean);
        // brands missing (not recorded for that run) shows nothing, rather than claiming none were named
        return [r.named === true ? badge('Named', 'success') : badge('Not named'), Array.isArray(r.brands) ? h('span', { class: 'cellsub' }, names.length ? names.join(', ') : 'No brands named') : null];
      };
      return [
        head,
        grid('g3',
          kpi({ label: 'Answers naming you', icon: 'spark', sec: true, value: fmt(a.named), unit: `/ ${fmt(a.answers)}`, meta: muted(`${fmt(qs.length)} questions across ${fmt(engines.length)} assistants`) }),
          kpi({ label: 'Questions tracked', icon: 'bulb', hue: '4', sec: true, value: fmt(qs.length), meta: muted('Asked the same way on every check') }),
          kpi({ label: 'Questions with no mention', icon: 'eye', hue: '1', sec: true, value: fmt(none), unit: `of ${fmt(qs.length)}`, meta: muted('No assistant named you') })),
        grid('g21',
          panel('Buyer questions', emptyRows(qs, 'No questions have been checked yet.') || table(['Question', ...engines.map(eName)], qs.map((q) => [primary(str(q.q)), ...engines.map((e) => cell(res(q, e)))]), { minw: 200 + engines.length * 170 }),
            { sub: `Named in ${fmt(a.named)} of ${fmt(a.answers)} answers. Under each result: the brands that answer named.`, flush: qs.length > 0 }),
          panel('Named by assistant', [
            h('dl', { class: 'engines' }, per.map((p) => [
              h('dt', null, eName(p.e)),
              h('dd', null, h('div', { class: 'meter', role: 'img', 'aria-label': `${eName(p.e)}: named in ${p.named} of ${p.asked} answers`, style: { '--_v': (p.asked ? Math.round((p.named / p.asked) * 100) : 0) + '%', '--_c': ENGINE[p.e] ? ENGINE[p.e][1] : 'var(--viz-accent)' } }, h('i'))),
              h('dd', null, `${fmt(p.named)} of ${fmt(p.asked)}`)])),
            note('How many of the tracked questions each assistant answered with your brand named.')])),
      ];
    },

    seo(b, sn) {
      const g = sn.gsc, k = sn.keywords, days = daysOf(g, 28);
      const items = arr(k && k.items);
      return [
        phead('SEO & keywords', 'Google Search Console figures and where your keywords rank.', asOfBadge(sn.asOf)),
        grid('g4', kpiClicks(g),
          kpi({ label: `Impressions, ${days} days`, icon: 'eye', hue: '1', sec: g, value: fmt(g && g.impressions), meta: ok(g) ? deltaNode(g.impressions, g.prev && g.prev.impressions, `on previous ${days} days`) : null }),
          kpi({ label: 'Click-through rate', icon: 'check', hue: '7', sec: g, value: ok(g) && isNum(g.ctr) ? PCT.format(g.ctr) : '', meta: muted('Clicks divided by impressions') }),
          kpi({ label: 'Average position', icon: 'search', sec: g, value: ok(g) ? fmtDec(g.position) : '', meta: muted('Across all queries, lower is better') })),
        grid('g2',
          gated(g, 'gsc', 'Clicks per day', () => seriesChart(dailyPoints(g.daily, 'clicks'), { unit: 'clicks', label: 'Google clicks per day' }), { sub: `Search Console, last ${days} days` }),
          gated(g, 'gsc', 'Impressions per day', () => seriesChart(dailyPoints(g.daily, 'impressions'), { unit: 'impressions', label: 'Google impressions per day', color: 'var(--viz-1)' }), { sub: `Search Console, last ${days} days` })),
        searchEngines(sn.search),
        grid('g2',
          gated(g, 'gsc', 'Top queries', () => emptyRows(g.topQueries, 'No queries recorded in this period.') || queriesTable(g, 25), { sub: `Last ${days} days`, flush: arr(g && g.topQueries).length > 0 }),
          gated(g, 'gsc', 'Top pages', () => emptyRows(g.topPages, 'No pages recorded in this period.') || table(['Page', '#Clicks', '#Impressions'],
            arr(g.topPages).slice(0, 25).map((p) => [extLink(p.page, pathOf(p.page), 'ds-text-link mono'), fmt(p.clicks), fmt(p.impressions)]), { minw: 380 }), { sub: `Last ${days} days`, flush: arr(g && g.topPages).length > 0 })),
        gated(k, 'keywords', 'Keyword rankings', () => emptyRows(items, 'No ranked keywords found yet.') || table(['Keyword', '#Searches / mo', '#Position', 'Ranking page'],
          items.map((it) => [primary(str(it.keyword)), isNum(it.volume) ? fmt(it.volume) : muted('n/a'), posCell(it.position), it.url ? extLink(it.url, pathOf(it.url), 'ds-text-link mono') : muted('None')]), { minw: 620 }),
          { sub: ok(k) ? [str(k.source), str(k.source) ? ' · ' : '', `${fmt(k.total)} ranked, ${fmt(k.top10)} in the top 10, ${fmt(k.top3)} in the top 3`] : null, flush: items.length > 0 }),
      ];
    },

    crawlers(b, sn) {
      const c = sn.crawlers, days = daysOf(c, 30);
      const head = phead('AI crawler visits', 'Which AI tools read your pages, and why.', asOfBadge(sn.asOf));
      if (!ok(c)) return [head, panel('AI crawler visits', stateNode(c, 'crawlers'))];
      const bots = [...arr(c.byBot)].filter((x) => x && isNum(x.reads)).sort((x, y) => y.reads - x.reads);
      const maxBot = bots.length ? bots[0].reads : 0;
      const tp = arr(c.topPages), maxPage = Math.max(0, ...tp.map((p) => (isNum(p.reads) ? p.reads : 0)));
      return [
        head,
        grid('g21',
          panel('Page reads per day', [
            h('div', { class: 'hero-num' }, fmt(c.total), h('small', null, 'page reads')),
            h('p', { class: 'note' }, deltaNode(c.total, c.prevTotal, `on previous ${days} days`)),
            seriesChart(dailyPoints(c.daily, 'reads'), { kind: 'cols', unit: 'page reads', label: 'AI crawler page reads per day' })], { sub: `All AI crawlers, last ${days} days` }),
          panel('By tier', [tierMix(c.byTier), note('"Fetching for a person" means someone asked an assistant and it opened your page to answer.')], { sub: 'Why each crawler came' })),
        grid('g21',
          panel('By crawler', emptyRows(bots, 'No crawler visits in this period.') || table(['Crawler', 'Tier', '#Page reads'],
            bots.map((x) => [primary(str(x.bot)), h('span', { class: 'ds-status-badge', title: tierOf(x.tier).what }, h('span', { class: 'ds-status-badge__glyph', 'aria-hidden': 'true', style: { background: tierOf(x.tier).c } }), tierOf(x.tier).label), share(x.reads, maxBot, fmt(x.reads))]), { minw: 440 }), { flush: bots.length > 0 }),
          panel('Most-read pages', emptyRows(tp, 'No page reads in this period.') || table(['Page', '#Reads'],
            tp.map((p) => [h('span', { class: 'mono clip' }, str(p.path)), share(isNum(p.reads) ? p.reads : 0, maxPage, fmt(p.reads))]), { minw: 300 }), { flush: tp.length > 0 })),
      ];
    },

    pages(b, sn) {
      const p = sn.pages;
      const head = phead('Published pages', 'Pages in your sitemap and the ones that changed most recently.', asOfBadge(sn.asOf));
      if (!ok(p)) return [head, panel('Published pages', stateNode(p, 'pages'))];
      const recent = arr(p.recent);
      return [
        head,
        grid('g3',
          kpiPages(p),
          kpi({ label: 'Recently changed', icon: 'cal', hue: '3', sec: true, value: fmt(recent.length), meta: muted('Pages listed below') }),
          h('div', { class: 'ds-card kpi' }, h('span', { class: 'chip kpi__chip', 'data-hue': '1', 'aria-hidden': 'true' }, ic('grid')),
            h('div', { class: 'ds-stat' }, h('span', { class: 'ds-stat__label' }, 'Sitemap'), h('span', { class: 'ds-stat__meta' }, extLink(p.sitemap, str(p.sitemap)))))),
        panel('Recent pages', emptyRows(recent, 'The sitemap does not list any dated pages yet.') || table(['Page', 'Last changed'],
          recent.map((r) => [extLink(r.url, pathOf(r.url), 'ds-text-link mono'), h('span', { class: 'nw' }, fmtDay(r.lastmod) || muted('No date'))]), { minw: 360 }),
          { sub: 'Newest first, from the sitemap', flush: recent.length > 0 }),
      ];
    },
  };

  // ── INSIGHTS (SCHEMA.md `insights`, optional): stored answers, plain untrusted text ──────────
  const NO_SUMMARY = "No summary yet for this brand. They're written daily.";
  const OPPS_NOTE = 'Suggested from your dashboard data.';
  const insOf = (sn) => (sn && ok(sn.insights) ? sn.insights : null);
  const oppPages = (ins) => arr(ins && ins.pages).filter((p) => p && typeof p === 'object' && str(p.title));
  const typePill = (p) => (p.type === 'improve' ? badge('Improve page', 'info') : badge('New page', 'success'));
  const plural = (n, one, many) => `${fmt(n)} ${n === 1 ? one : many}`;
  function oppCard(p) {
    const url = p.type === 'improve' ? safeUrl(p.url) : null;
    const fact = (label, value) => (value ? [h('dt', null, label), h('dd', null, value)] : null);
    return h('article', { class: 'ds-card opp' },
      h('div', { class: 'opp__top' }, h('h3', null, str(p.title)), typePill(p)),
      h('dl', { class: 'opp__facts' },
        fact('Target search', str(p.query)), fact('Why', str(p.why)), fact('Evidence', str(p.evidence)),
        url ? fact('Page to improve', extLink(url.href, pathOf(url.href), 'ds-text-link mono')) : null));
  }
  const oppsNote = () => h('p', { class: 'note oppsnote' }, ic('spark'), h('span', null, OPPS_NOTE));
  // ── GOOGLE vs BING (snapshot.search, docs/API.md) ─────────────────────────────────────────────
  const ENG = { gsc: ['Google', 'var(--viz-1)'], bing: ['Bing', 'var(--viz-3)'] };
  function searchEngines(se) {
    if (!ok(se)) return panel('Google and Bing compared', stateNode(se, 'search'));
    const engines = arr(se.engines).filter((e) => ENG[e]);
    const daily = arr(se.daily), labels = daily.map((d) => fmtDay(d.date) || str(d.date));
    const ser = (field) => engines.map((e) => ({ name: ENG[e][0], color: ENG[e][1], values: daily.map((d) => (isNum(d[e + field]) ? d[e + field] : null)) }));
    const t = se.totals28 || {}, p = se.prev28 || {};
    // Google's own tiles sit above (Search Console API); here only Bing gets tiles, so the page never shows two Google totals
    const bt = t.bing, bp = p.bing;
    const tiles = engines.includes('bing') ? grid('g2',
      kpi({ label: 'Bing clicks, 28 days', icon: 'click', hue: '3', sec: true, value: fmt(bt && bt.clicks), meta: bt && bp ? deltaNode(bt.clicks, bp.clicks, 'on previous 28 days') : muted('No earlier period yet') }),
      kpi({ label: 'Bing impressions, 28 days', icon: 'eye', hue: '3', sec: true, value: fmt(bt && bt.impressions), meta: bt && bp ? deltaNode(bt.impressions, bp.impressions, 'on previous 28 days') : muted('No earlier period yet') })) : null;
    const bq = arr(se.bingQueries);
    return [
      tiles,
      grid('g2',
        panel('Clicks per day, Google and Bing', multiChart(labels, ser('Clicks'), { unit: 'clicks', label: 'Clicks per day from Google and Bing' }), { sub: str(se.note) || `Last ${daysOf(se, 90)} days` }),
        panel('Impressions per day, Google and Bing', multiChart(labels, ser('Impressions'), { unit: 'impressions', label: 'Impressions per day from Google and Bing' }), { sub: `How often you appeared in results, last ${daysOf(se, 90)} days` })),
      engines.includes('bing') ? panel('Top Bing queries', emptyRows(bq, 'Bing has not shown you for any query in the last 28 days.') || table(['Query', '#Clicks', '#Impressions', '#Avg position'],
        bq.map((q) => [primary(str(q.query)), fmt(q.clicks), fmt(q.impressions), isNum(q.position) ? fmtDec(q.position) : '']), { minw: 400 }),
        { sub: 'Bing Webmaster Tools, last 28 days', flush: bq.length > 0 }) : null,
    ];
  }

  V.traffic = (b, sn) => {
    const t = sn.traffic, days = daysOf(t, 30);
    const head = phead('Website traffic', 'People visiting your site, from our own cookie-free analytics.', asOfBadge(sn.asOf));
    if (!ok(t)) return [head, panel('Website traffic', stateNode(t, 'traffic'))];
    const daily = arr(t.daily), labels = daily.map((d) => fmtDay(d.date) || str(d.date));
    const ai = t.aiReferrals;
    const devTotal = arr(t.devices).reduce((a, d) => a + (isNum(d.pageviews) ? d.pageviews : 0), 0);
    const DEV = ['var(--viz-1)', 'var(--viz-3)', 'var(--viz-4)', 'var(--viz-2)'];
    return [
      head,
      grid('g4',
        kpiVisits(t),
        kpi({ label: `Page views, ${days} days`, icon: 'doc', hue: '1', sec: isNum(t.pageviews) ? t : { status: 'not_connected' }, value: fmt(t.pageviews), meta: t.prev && t.last30 ? deltaNode(t.last30.pageviews, t.prev.pageviews, `on previous ${days} days`) : muted('No earlier period yet') }),
        kpi({ label: 'Visits from AI assistants', icon: 'spark', hue: '4', sec: true, value: ai ? fmt(ai.total) : '', unit: ai ? `in ${days} days` : null,
          meta: ai ? muted(arr(ai.byAssistant).slice(0, 3).map((x) => `${x.assistant} ${fmt(x.visits)}`).join(' · ') || 'None yet') : muted('This site does not record them yet') }),
        kpi({ label: 'Sign-ups', icon: 'check', hue: '3', sec: true, value: isNum(t.signups) ? fmt(t.signups) : '', unit: isNum(t.signups) ? `in ${days} days` : null,
          meta: muted(isNum(t.signups) ? 'Real accounts created' : 'This site does not report sign-ups') })),
      panel('Visits and page views per day', multiChart(labels, [
        { name: 'Page views', color: 'var(--viz-1)', values: daily.map((d) => d.pageviews) },
        { name: 'Visits', color: 'var(--viz-accent)', values: daily.map((d) => d.sessions) }].filter((x) => x.values.some(isNum)), { unit: '', label: 'Visits and page views per day', height: 240 }),
        { sub: `Last ${fmt(daily.length)} days` }),
      grid('g21',
        panel('Most-viewed pages', rankList(arr(t.topPages).map((p) => ({ name: str(p.path), value: p.pageviews, mono: true })), { unit: 'page views', empty: 'No page views in this period.' }), { sub: `Last ${days} days` }),
        panel('Where visitors came from', rankList(arr(t.referrers).map((r) => ({ name: str(r.referrer), value: r.pageviews })), { unit: 'page views', empty: 'No referrers recorded. Most visits came direct.' }), { sub: `Other sites that sent visitors, last ${days} days` })),
      grid('g2',
        panel('AI assistants that sent visitors', ai ? rankList(arr(ai.byAssistant).map((x) => ({ name: str(x.assistant), value: x.visits })), { unit: 'visits', empty: 'No visits from AI assistants in this period yet.' }) : note('This site does not record AI-assistant visits yet.'),
          { sub: 'Someone clicked through from an assistant\'s answer' }),
        panel('Devices', devTotal ? [
          h('div', { class: 'mix', role: 'img', 'aria-label': arr(t.devices).map((d) => `${str(d.device)} ${fmt(d.pageviews)}`).join(', ') },
            arr(t.devices).filter((d) => d.pageviews > 0).slice(0, 4).map((d, i) => h('span', { style: { '--_v': d.pageviews, '--_c': DEV[i] }, 'data-tip-title': str(d.device), 'data-tip': `${fmt(d.pageviews)} page views · ${PCT0.format(d.pageviews / devTotal)}` }))),
          h('ul', { class: 'legend' }, arr(t.devices).filter((d) => d.pageviews > 0).slice(0, 4).map((d, i) => h('li', null, h('i', { style: { '--_c': DEV[i] } }), str(d.device), h('b', null, PCT0.format(d.pageviews / devTotal)))))]
          : note('No device data in this period.'), { sub: `Share of page views, last ${days} days` })),
    ];
  };

  V.site = (b, sn) => {
    const st = sn.site;
    const head = phead('Website check', 'Can search engines and AI assistants read your site? Checked weekly.', [ok(st) ? asOfBadge(st.asOf, 'Checked') : null]);
    if (!ok(st)) return [head, panel('Website check', stateNode(st, 'site'))];
    const sm = st.summary || {};
    const TONE = { pass: ['Pass', 'success'], warn: ['Worth fixing', 'warning'], fail: ['Fix this', 'danger'] };
    const order = { fail: 0, warn: 1, pass: 2 };
    const checks = arr(st.checks).filter((c) => c && TONE[c.status]).sort((a, z) => order[a.status] - order[z.status]);
    const BOT = { browser: 'A normal browser', google: 'Googlebot', chatgpt: 'ChatGPT', claude: 'Claude', perplexity: 'Perplexity' };
    const cr = st.crawlers && typeof st.crawlers === 'object' ? Object.entries(st.crawlers) : [];
    return [
      head,
      grid('g4',
        kpi({ label: 'Score', icon: 'shield', hue: '3', sec: true, value: fmt(st.score), unit: '/ 100', meta: muted(st.pagesChecked ? `${fmt(st.pagesChecked)} pages checked` : str(st.domain)) }),
        kpi({ label: 'Passed', icon: 'check', hue: '3', sec: true, value: fmt(sm.pass) }),
        kpi({ label: 'Worth fixing', icon: 'warn', hue: '4', sec: true, value: fmt(sm.warn) }),
        kpi({ label: 'Fix this', icon: 'warn', hue: '2', sec: true, value: fmt(sm.fail) })),
      grid('g21',
        panel('What we checked', emptyRows(checks, 'No checks recorded.') || table(['Check', 'Result', 'What we found'],
          checks.map((c) => [primary(str(c.name)), badge(TONE[c.status][0], TONE[c.status][1]), [h('span', null, str(c.detail)), c.status !== 'pass' && str(c.fix) ? h('span', { class: 'cellsub' }, 'Fix: ' + str(c.fix)) : null]]), { minw: 560 }),
          { flush: checks.length > 0 }),
        panel('Who can open the home page', cr.length ? table(['Visitor', 'Answer'], cr.map(([k, code]) => [primary(BOT[k] || k), code === 200 ? badge('Opens (200)', 'success') : badge(`Blocked or failed (${str(code)})`, 'danger')]), { minw: 260 }) : note('Not recorded on this check.'),
          { sub: 'The same page fetched as each of these', flush: cr.length > 0 })),
    ];
  };

  // ── QUICK WINS (SCHEMA.md `quickWins`): Search Console searches you nearly win ─────────────
  const WIN_KIND = { striking: ['Almost page one', 'info'], unanswered: ['Seen, not clicked', 'warning'], question: ['Question', 'accent'] };
  function winItem(x, i, { numbered, kind } = {}) {
    const url = safeUrl(x.page);
    const facts = [isNum(x.position) ? `Position ${fmtDec(x.position)}` : null, `${fmt(x.impressions)} ${x.impressions === 1 ? 'view' : 'views'}`, `${fmt(x.clicks)} ${x.clicks === 1 ? 'click' : 'clicks'}`,
      x.otherPages > 0 ? `${fmt(x.otherPages)} other ${x.otherPages === 1 ? 'page' : 'pages'} also show` : null].filter(Boolean).join(' · ');
    return h('li', { class: 'win' },
      numbered ? h('span', { class: 'win__n', 'aria-hidden': 'true' }, String(i + 1).padStart(2, '0')) : null,
      h('div', { class: 'win__body' },
        h('div', { class: 'win__head' }, h('span', { class: 'win__q' }, str(x.query)), kind && WIN_KIND[x.kind] ? badge(WIN_KIND[x.kind][0], WIN_KIND[x.kind][1]) : null,
          isNum(x.potential) && x.potential > 0 ? h('span', { class: 'win__pot', title: 'Estimate: extra clicks a month at a typical click rate' }, `+${fmt(x.potential)} ${x.potential === 1 ? 'click' : 'clicks'}/mo`) : null),
        h('p', { class: 'win__facts' }, facts, url ? [' · ', extLink(url.href, pathOf(url.href), 'ds-text-link mono')] : null),
        h('p', { class: 'win__act' }, ic('bolt'), h('span', null, str(x.action)))));
  }
  function winList(list, opts = {}) {
    const rows = arr(list).filter((x) => x && str(x.query));
    if (!rows.length) return note(opts.empty || 'Nothing here this week.');
    const show = opts.show || rows.length;
    const first = h('ol', { class: 'wins' }, rows.slice(0, show).map((x, i) => winItem(x, i, opts)));
    if (rows.length <= show) return first;
    return [first, h('details', { class: 'wins__more' }, h('summary', null, `Show ${fmt(rows.length - show)} more`),
      h('ol', { class: 'wins', start: show + 1 }, rows.slice(show).map((x, i) => winItem(x, i + show, opts))))];
  }
  function winsDigest(b, q) {
    if (!ok(q) || !arr(q.top).length) return null;
    return panel('Quick wins this week', winList(q.top, { numbered: true, kind: true }),
      { sub: `From Search Console, week of ${fmtDay(q.weekOf) || str(q.weekOf)}`, acts: h('a', { class: 'ds-text-link', href: hrefBrand(b.id, 'wins') }, 'See all quick wins') });
  }

  V.wins = (b, sn) => {
    const q = sn.quickWins;
    const head = phead('Quick wins', 'Searches you nearly win on Google, and the one thing to do about each.', [ok(q) && fmtDay(q.weekOf) ? badge(`Week of ${fmtDay(q.weekOf)}`, null, ic('cal')) : null, asOfBadge(sn.asOf)]);
    if (!ok(q)) return [head, panel('Quick wins', stateNode(q, 'quickWins'))];
    const br = q.branded, last4 = br && br.last4;
    const known = last4 ? last4.branded + last4.nonBranded : 0;
    const weeks = arr(br && br.weeks), labels = weeks.map((w) => fmtDay(w.week) || str(w.week));
    const BR = [['Branded', 'var(--viz-accent)', 'branded'], ['Non-branded', 'var(--viz-1)', 'nonBranded'], ['Not shown by Google', 'var(--ds-rule-strong)', 'hidden']];
    const ser = (unit) => BR.map(([name, color, k]) => ({ name, color, values: weeks.map((w) => w[k + unit]) }));
    const c = q.counts || {};
    return [
      head,
      grid('g4',
        kpi({ label: 'Almost on page one', icon: 'search', hue: '1', sec: true, value: fmt(c.striking), meta: muted('Position 8 to 15') }),
        kpi({ label: 'Seen but not clicked', icon: 'eye', hue: '4', sec: true, value: fmt(c.unanswered), meta: muted('Click rate well under the usual') }),
        kpi({ label: 'Question searches', icon: 'bulb', hue: '3', sec: true, value: fmt(c.questions), meta: muted('Exactly as people typed them') }),
        kpi({ label: 'Branded share of clicks', icon: 'click', hue: '2', sec: true, value: known ? PCT0.format(last4.branded / known) : '', unit: known ? 'last 4 weeks' : null,
          meta: muted(last4 && (last4.hidden + known) ? `${PCT0.format(last4.hidden / (last4.hidden + known))} of clicks Google doesn't attribute to a search` : 'No attributed clicks yet') })),
      panel("This week's top 5", winList(q.top, { numbered: true, kind: true, empty: 'No quick wins this week.' }), { sub: 'The most extra clicks on the table. Potential is an estimate at a typical click rate.' }),
      grid('g2',
        panel('Almost on page one', winList(q.striking, { show: 6, empty: 'No searches at position 8 to 15 with real views yet.' }), { sub: 'Average position 8 to 15 over 90 days, most seen first' }),
        panel('Seen but not clicked', winList(q.unanswered, { show: 6, empty: 'Nothing here: where you show, people click about as often as usual.' }), { sub: 'You show near the top but few people click. The page probably does not answer the search.' })),
      panel('Questions people ask', winList(q.questions, { show: 8, empty: 'No question searches yet.' }), { sub: 'Searches of eight words or more, or starting with how, what, why, can or is, exactly as typed' }),
      br && weeks.length ? grid('g2',
        panel('Clicks per week: branded and not', multiChart(labels, ser('Clicks'), { unit: 'clicks', label: 'Branded, non-branded and unattributed clicks per week' }),
          { sub: `Branded means the search contained ${arr(br.terms).map((t) => `"${str(t)}"`).join(', ')}. Google keeps many searches private; those show as "Not shown by Google".` }),
        panel('Views per week: branded and not', multiChart(labels, ser('Impressions'), { unit: 'views', label: 'Branded, non-branded and unattributed impressions per week' }),
          { sub: `Weekly, since ${fmtDay(br.from) || str(br.from)}` })) : null,
      note(str(q.note)),
    ];
  };

  V.opps = (b, sn) => {
    const ins = insOf(sn), list = oppPages(ins);
    const head = phead('Page opportunities', 'Pages worth writing or improving, picked from your own search data.', ins ? asOfBadge(ins.asOf, 'Updated') : null);
    if (!ins) return [head, bigState('bulb', 'No suggestions yet', NO_SUMMARY)];
    if (!list.length) return [head, bigState('bulb', 'No suggestions yet', 'The latest summary did not suggest any pages. They are written daily.')];
    return [head, oppsNote(), grid('g2', list.map(oppCard))];
  };
  function allOpps(org, data) {
    const rows = arr(data.brands).filter((r) => r && r.brand);
    const withPages = rows.map((r, i) => ({ b: r.brand, i, list: oppPages(insOf(r.snapshot)) })).filter((x) => x.list.length);
    const head = phead('Page opportunities', `${str(org.name)} · ${plural(rows.length, 'brand', 'brands')}`);
    if (!withPages.length) return [head, bigState('bulb', 'No suggestions yet', 'No brand has page suggestions yet. They are written daily.')];
    const rest = rows.length - withPages.length;
    return [head, oppsNote(),
      withPages.map((x) => h('section', { class: 'oppgroup' },
        h('h2', { class: 'oppgroup__head' }, avatar(x.b.name, hueOf(x.i), 'square'), h('a', { href: hrefBrand(x.b.id, 'opps') }, str(x.b.name)), h('small', null, plural(x.list.length, 'suggestion', 'suggestions'))),
        grid('g2', x.list.map(oppCard)))),
      rest ? note(`${plural(rest, 'brand has', 'brands have')} no suggestions yet.`) : null];
  }

  // the panel: three stored answers per brand, a headline list for all brands. Not a chat.
  const agentBody = $('#agentbody');
  const picked = new Map();
  const CHIPS = [['summary', 'Summarise this month'], ['movers', 'Why did searches change?'], ['pages', 'Suggest pages to write']];
  const closeAgentIfNarrow = () => { if (narrow()) setAgent(false); };
  const agentQuiet = (text) => h('div', { class: 'agent__hello' }, h('span', { class: 'chip', 'aria-hidden': 'true' }, ic('spark')), h('p', null, text));
  const textList = (items) => h('ul', null, items.map((x) => h('li', null, x)));
  function moverNode(m) {
    const dir = m.direction === 'up' || m.direction === 'down' ? m.direction
      : isNum(m.clicks) && isNum(m.prevClicks) && m.clicks !== m.prevClicks ? (m.clicks > m.prevClicks ? 'up' : 'down') : null;
    const pair = (a, b, f) => (isNum(a) && isNum(b) ? `${f(a)} → ${f(b)}` : null);
    const clicks = pair(m.prevClicks, m.clicks, fmt), pos = pair(m.prevPosition, m.position, fmtDec);
    return h('div', { class: 'mv' },
      h('div', { class: 'mv__top' }, h('b', null, str(m.query)), dir ? h('span', { class: 'delta ' + dir }, dir === 'up' ? '▲ Up' : '▼ Down') : null),
      clicks || pos ? h('p', { class: 'mv__nums' }, [clicks ? `Clicks ${clicks}` : null, pos ? `Position ${pos}` : null].filter(Boolean).join(' · ')) : null,
      str(m.explanation) ? h('p', null, str(m.explanation)) : null);
  }
  const ANSWER = {
    summary(ins) {
      const sm = ins.summary || {}, bullets = arr(sm.bullets).map(str).filter(Boolean), cav = arr(ins.caveats).map(str).filter(Boolean);
      if (!str(sm.headline) && !bullets.length) return h('p', null, 'The latest summary has no text yet.');
      return [str(sm.headline) ? h('p', { class: 'bubble__lead' }, str(sm.headline)) : null, bullets.length ? textList(bullets) : null,
        cav.length ? h('div', { class: 'bubble__sub' }, h('b', null, 'What the data cannot tell us'), textList(cav)) : null];
    },
    movers(ins) {
      const list = arr(ins.movers).filter((m) => m && typeof m === 'object' && str(m.query));
      if (!list.length) return h('p', null, 'No search changed enough to explain in the latest summary.');
      return [list.map(moverNode), h('p', { class: 'bubble__sub' }, 'Each line shows the previous 28 days → the latest 28 days. A lower position is better.')];
    },
    pages(ins, b) {
      const list = oppPages(ins);
      if (!list.length) return h('p', null, 'The latest summary did not suggest any pages.');
      const all = h('a', { class: 'ds-button-secondary', 'data-size': 'sm', href: hrefBrand(b.id, 'opps') }, h('span', { class: 'ds-button-secondary__label' }, 'See all in Page opportunities'));
      all.addEventListener('click', closeAgentIfNarrow);
      return [list.slice(0, 3).map((p) => h('div', { class: 'mv' },
        h('div', { class: 'mv__top' }, h('b', null, str(p.title)), typePill(p)),
        str(p.query) ? h('p', { class: 'mv__nums' }, `Target search: ${str(p.query)}`) : null,
        str(p.why) ? h('p', null, str(p.why)) : null)), h('div', { class: 'agent__acts' }, all)];
    },
  };
  function agentBrand(b, sn) {
    const ins = insOf(sn);
    if (!ins) return [agentQuiet(NO_SUMMARY)];
    const thread = h('div', { class: 'agent__thread', 'aria-live': 'polite' });
    const chips = CHIPS.map(([k, label]) => h('button', { type: 'button', class: 'ds-suggestion-chips__chip', 'data-k': k, 'aria-pressed': 'false' }, h('span', { class: 'ds-suggestion-chips__text' }, label)));
    const choose = (k) => {
      picked.set(b.id, k);
      for (const c of chips) c.setAttribute('aria-pressed', String(c.dataset.k === k));
      thread.replaceChildren(h('div', { class: 'bubble' }, h('span', { class: 'bubble__q' }, CHIPS.find((c) => c[0] === k)[1]), ANSWER[k](ins, b)));
    };
    for (const c of chips) c.addEventListener('click', () => choose(c.dataset.k));
    choose(ANSWER[picked.get(b.id)] ? picked.get(b.id) : 'summary');
    const stamp = [str(ins.engine), fmtAsOf(ins.asOf) ? `Updated ${fmtAsOf(ins.asOf)}` : null].filter(Boolean).join(' · ');
    return [
      h('p', { class: 'agent__intro' }, `Stored answers for ${str(b.name)}, written from this dashboard's data.`),
      h('div', { class: 'ds-suggestion-chips', role: 'group', 'aria-label': 'Questions' }, chips),
      thread, stamp ? h('p', { class: 'agent__phase' }, stamp) : null];
  }
  function agentAll(data) {
    const rows = arr(data.brands).filter((r) => r && r.brand);
    const head = (r) => { const ins = insOf(r.snapshot); return ins && ins.summary ? str(ins.summary.headline) : ''; };
    const withSum = rows.map((r, i) => ({ b: r.brand, i, text: head(r) })).filter((x) => x.text);
    const rest = rows.length - withSum.length;
    const quiet = rest ? h('p', { class: 'agent__phase' }, `${plural(rest, 'brand has', 'brands have')} no summary yet`) : null;
    if (!withSum.length) return [agentQuiet("No brand has a summary yet. They're written daily.")];
    return [
      h('p', { class: 'agent__intro' }, 'This month in one line per brand. Select a brand for its full summary.'),
      h('ul', { class: 'aglist' }, withSum.map((x) => {
        const a = h('a', { href: hrefBrand(x.b.id) }, avatar(x.b.name, hueOf(x.i), 'square'), h('span', null, h('b', null, str(x.b.name)), h('span', null, x.text)));
        a.addEventListener('click', closeAgentIfNarrow);
        return h('li', null, a);
      })), quiet];
  }
  /** data: the loaded payload, undefined while loading, null when the load failed */
  function paintAgent(r, data) {
    let nodes;
    if (data === undefined) nodes = [h('div', { class: 'skel', 'aria-busy': 'true', 'aria-label': 'Loading', style: { '--_h': '120px' } })];
    else if (!data) nodes = [agentQuiet('We could not load the summaries. Try again in a moment.')];
    else nodes = r.scope === 'all' ? agentAll(data) : agentBrand(data.brand || r.brand, data.snapshot);
    agentBody.replaceChildren(...nodes.flat(Infinity).filter(Boolean));
  }

  const SOON_COPY = {
    reports: ['report', 'Reports · coming soon', 'Your written reports will appear here. There is nothing to show yet.'],
  };
  const soonScreen = (screen) => [phead(TITLES[screen], null, badge('Coming soon')), bigState(...SOON_COPY[screen])];

  // ── ALL BRANDS ────────────────────────────────────────────────────────────────────────────────
  function allOverview(org, data) {
    const rows = arr(data.brands).filter((r) => r && r.brand), t = data.totals || {}, m = rows.length;
    const count = (key) => rows.filter((r) => r.snapshot && ok(r.snapshot[key])).length;
    const latest = rows.map((r) => r.snapshot && r.snapshot.asOf).filter((v) => toDate(v)).sort().pop();
    const total = ({ label, icon, hue, key, value, unit, delta }) => {
      const n = count(key);
      if (!n) return kpi({ label, icon, hue, sec: null });
      return kpi({ label, icon, hue, sec: true, value, unit, meta: [delta, n < m ? h('span', { class: 'from' }, `from ${n} of ${m} brands`) : null] });
    };
    const cellState = (sn, key) => {
      if (!sn) return h('span', { class: 'muted cellstate' }, 'No data yet');
      const sec = sn[key];
      return sec && sec.status === 'error' ? h('span', { class: 'down cellstate', title: str(sec.message) }, 'Could not update') : h('span', { class: 'muted cellstate' }, 'Not connected');
    };
    const val = (sn, key, build) => (sn && ok(sn[key]) ? build(sn[key]) : cellState(sn, key));
    const dPct = (cur, prev) => {
      if (!isNum(cur) || !isNum(prev) || prev === 0) return muted('n/a');
      const d = (cur - prev) / prev;
      return h('span', { class: 'delta ' + (d > 0 ? 'up' : d < 0 ? 'down' : 'muted'), title: `${fmt(prev)} in the previous period` }, `${d > 0 ? '▲' : d < 0 ? '▼' : ''} ${PCT.format(Math.abs(d))}`);
    };
    return [
      phead('All brands', `${str(org.name)} · ${m} ${m === 1 ? 'brand' : 'brands'}`, asOfBadge(latest)),
      grid('g3',
        total({ label: 'Visits, 30 days', icon: 'globe', hue: '2', key: 'traffic', value: fmt(t.visits), delta: deltaNode(t.visitsCmp, t.visitsPrev, 'on previous 30 days') }),
        total({ label: 'Google clicks, 28 days', icon: 'click', hue: '3', key: 'gsc', value: fmt(t.gscClicks), delta: deltaNode(t.gscClicks, t.gscClicksPrev, 'on previous 28 days') }),
        total({ label: 'Bing clicks, 28 days', icon: 'click', hue: '1', key: 'search', value: fmt(t.bingClicks), delta: deltaNode(t.bingClicks, t.bingClicksPrev, 'on previous 28 days') }),
        total({ label: 'AI crawler reads, 30 days', icon: 'bot', hue: '4', key: 'crawlers', value: fmt(t.aiReads), delta: deltaNode(t.aiReads, t.aiReadsPrev, 'on previous 30 days') }),
        total({ label: 'Keywords in top 10', icon: 'search', hue: '1', key: 'keywords', value: fmt(t.keywordsTop10), unit: isNum(t.keywordsTotal) ? `of ${fmt(t.keywordsTotal)} ranked` : null }),
        total({ label: 'AI answers naming you', icon: 'spark', key: 'ai', value: fmt(t.aiNamed), unit: `/ ${fmt(t.aiAnswers)}` })),
      panel('Brand by brand', m ? table(['Brand', '#Visits', '#Google clicks', '#vs previous', '#Bing clicks', '#AI crawler reads', '#Top-10 keywords', '#AI named', '#Data as of'],
        rows.map((r, i) => {
          const sn = r.snapshot, b = r.brand;
          return [
            h('span', { class: 'brandcell' }, avatar(b.name, hueOf(i), 'square'), h('span', null, h('a', { href: hrefBrand(b.id) }, str(b.name)), h('small', null, str(b.domain)))),
            val(sn, 'traffic', (x) => fmt(x.sessions)),
            val(sn, 'gsc', (g) => fmt(g.clicks)),
            sn && ok(sn.gsc) ? dPct(sn.gsc.clicks, sn.gsc.prev && sn.gsc.prev.clicks) : '',
            val(sn, 'search', (x) => (x.totals28 && x.totals28.bing ? fmt(x.totals28.bing.clicks) : muted('n/a'))),
            val(sn, 'crawlers', (c) => fmt(c.total)),
            val(sn, 'keywords', (k) => fmt(k.top10)),
            val(sn, 'ai', (a) => `${fmt(a.named)} / ${fmt(a.answers)}`),
            sn && fmtAsOf(sn.asOf) ? h('span', { class: 'nw muted' }, fmtAsOf(sn.asOf)) : '',
          ];
        }), { minw: 940, rowAttrs: (i) => ({ class: 'ds-data-table__row rowlink', 'data-href': hrefBrand(rows[i].brand.id) }) })
        : note('This organisation has no brands yet.'),
        { sub: 'Select a brand to open it. Visits and AI crawler reads cover 30 days, Google and Bing clicks 28 days.', flush: m > 0 }),
    ];
  }

  // ── CHROME: SWITCHER, NAV, CRUMB, USER ────────────────────────────────────────────────────────
  const app = $('#app'), view = $('#view');
  let switchOpen = false;
  function paintSwitch(r) {
    const cur = r.scope === 'all' ? { name: 'All brands', sub: str(r.org.name), av: avatar(r.org.name, null, 'square') }
      : { name: str(r.brand.name), sub: str(r.brand.domain), av: avatar(r.brand.name, hueOf(r.index), 'square') };
    const screenFor = (scope) => (scope === 'all' ? (ALL_SCREENS.has(r.screen) ? r.screen : 'overview') : r.screen);
    const item = (href, label, value, current, lead) => h('li', { role: 'none' }, h('a', { class: 'ds-menu__item', role: 'menuitem', href, 'aria-current': current ? 'true' : null },
      h('span', { class: 'ds-menu__lead' }, lead), h('span', { class: 'ds-menu__text' }, h('span', { class: 'ds-menu__label' }, label)),
      h('span', { class: 'ds-menu__check', 'aria-hidden': 'true' }, s('svg', { viewBox: '0 0 16 16' }, s('path', { d: 'm3 8.5 3.2 3.2L13 5' })))));
    const multi = orgs().length > 1;
    const list = h('ul', { class: 'ds-menu', role: 'menu', 'aria-label': 'Switch brand' }, orgs().map((o, oi) => [
      oi ? h('li', { class: 'ds-menu__separator', role: 'separator' }) : null,
      multi ? h('li', { class: 'ds-menu__group-label', role: 'presentation' }, str(o.name)) : null,
      arr(o.brands).length !== 1 ? item(hrefAll(o.id, screenFor('all')), 'All brands', null, r.scope === 'all' && r.org.id === o.id, h('span', { class: 'chip', style: { 'inline-size': '24px', 'block-size': '24px' }, 'aria-hidden': 'true' }, ic('grid'))) : null,
      arr(o.brands).map((b, i) => item(hrefBrand(b.id, screenFor('brand')), str(b.name), null, r.scope === 'brand' && r.brand.id === b.id, avatar(b.name, hueOf(i), 'square'))),
    ]));
    const btn = h('button', { type: 'button', class: 'client', id: 'switchbtn', 'aria-haspopup': 'menu', 'aria-expanded': String(switchOpen), 'aria-controls': 'switchpop', 'aria-label': `Switch brand. Showing ${cur.name}` },
      cur.av, h('span', null, h('b', null, cur.name), h('span', null, cur.sub)), ic('chev', 'ico client__chev'));
    const pop = h('div', { class: 'switch__pop', id: 'switchpop', hidden: switchOpen ? null : true }, list);
    btn.addEventListener('click', () => setSwitch(!switchOpen, true));
    pop.addEventListener('keydown', (e) => {
      const items = [...pop.querySelectorAll('.ds-menu__item')], i = items.indexOf(document.activeElement);
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); items[(i + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length].focus(); }
      else if (e.key === 'Escape') { e.stopPropagation(); setSwitch(false); btn.focus(); }
    });
    $('#switch').replaceChildren(btn, pop);
  }
  function setSwitch(open, focus) {
    switchOpen = open;
    const btn = $('#switchbtn'), pop = $('#switchpop');
    if (!btn) return;
    btn.setAttribute('aria-expanded', String(open)); pop.hidden = !open;
    if (open && focus) { const first = pop.querySelector('[aria-current]') || pop.querySelector('.ds-menu__item'); if (first) first.focus(); }
  }
  function paintNav(r) {
    const href = (k) => (r.scope === 'all' ? hrefAll(r.org.id, k) : hrefBrand(r.brand.id, k));
    $('#nav').replaceChildren(...NAV.map(([label, items]) => {
      const shown = items.filter((i) => r.scope === 'brand' || ALL_SCREENS.has(i[0]));
      return shown.length ? h('div', { class: 'navgroup' }, h('div', { class: 'navgroup__label' }, label), h('ul', null, shown.map(([k, text, icon]) =>
        h('li', null, h('a', { class: 'ds-nav-item', href: href(k), 'aria-current': k === r.screen ? 'page' : null },
          h('span', { class: 'ds-nav-item__icon' }, s('svg', { viewBox: '0 0 24 24' }, ICON[icon].map(([t, a]) => s(t, a)))),
          h('span', { class: 'ds-nav-item__label' }, text), SOON.has(k) ? h('span', { class: 'soon' }, 'Soon') : null))))) : null;
    }).filter(Boolean));
  }
  function paintChrome(r) {
    paintSwitch(r); paintNav(r);
    const scopeName = r.scope === 'all' ? 'All brands' : str(r.brand.name);
    const title = r.scope === 'all' && r.screen === 'overview' ? 'Overview' : TITLES[r.screen];
    $('#crumb').replaceChildren(h('span', null, str(r.org.name)), h('span', { 'aria-hidden': 'true' }, '/'), h('span', null, scopeName), h('span', { 'aria-hidden': 'true' }, '/'), h('b', null, title));
    document.title = `${title} · ${scopeName} · Dashboard hub`;
  }
  function paintFresh(asOf) {
    const el = $('#fresh'), t = fmtAsOf(asOf);
    el.hidden = !t;
    if (t) el.replaceChildren(h('b', null, `Data as of ${t}`), h('span', null, 'Your local time'));
  }
  function paintUser() {
    // the one soft line: who built this, for anyone who'd rather not run it themselves
    $('#who').replaceChildren(h('span', null, 'Want it done for you? ', h('a', { class: 'ds-text-link', href: 'https://adaptprogressevolve.com/', target: '_blank', rel: 'noopener' }, 'AI by APE')));
  }

  // ── RENDER ────────────────────────────────────────────────────────────────────────────────────
  const skeleton = () => [h('div', { class: 'skel', style: { '--_h': '56px', 'max-width': '320px' } }), grid('g4', [0, 1, 2, 3].map(() => h('div', { class: 'skel' }))), h('div', { class: 'skel', 'aria-busy': 'true', 'aria-label': 'Loading', style: { '--_h': '280px' } })];
  function errorScreen(e) {
    const retry = h('button', { type: 'button', class: 'ds-button-secondary', 'data-size': 'sm' }, h('span', { class: 'ds-button-secondary__label' }, 'Try again'));
    retry.addEventListener('click', render);
    if (e && e.status === 404) return bigState('warn', 'We could not find that', 'It may have been removed, or your account may not have access to it.', h('a', { class: 'ds-text-link', href: defaultHref() || '#' }, 'Back to the overview'));
    return bigState('warn', 'We could not load this', e && e.status === 0 ? 'Check your connection and try again.' : 'Something went wrong on our side. Try again in a moment.', retry);
  }
  function show(nodes) {
    // observers in S.obs belong to the nodes about to be mounted; S.live to the ones being replaced
    for (const o of S.live) o.disconnect();
    S.live = S.obs; S.obs = [];
    view.replaceChildren(...nodes.flat(Infinity).filter(Boolean));
  }
  async function render() {
    if (!orgs().length) {
      show([bigState('plug', 'No dashboards yet', 'Your account is not linked to a brand yet. Once it is, your numbers will appear here.')]);
      $('#switch').replaceChildren(); $('#nav').replaceChildren(); $('#crumb').replaceChildren(); return;
    }
    const r = parseRoute();
    if (!r) { history.replaceState(null, '', defaultHref()); return render(); }
    const tok = ++S.tok;
    paintChrome(r);
    app.dataset.nav = 'closed';
    const soon = SOON.has(r.screen);
    const key = r.scope === 'all' ? 'o:' + r.org.id : 'b:' + r.brand.id;
    if (soon) show(soonScreen(r.screen)); else if (!cached(key)) show(skeleton());
    if (!cached(key)) paintAgent(r, undefined);
    try {
      if (r.scope === 'all') {
        const data = await loadOrg(r.org.id);
        if (tok !== S.tok) return;
        paintAgent(r, data);
        if (!soon) show((r.screen === 'opps' ? allOpps : allOverview)(r.org, data));
        paintFresh(arr(data.brands).map((x) => x && x.snapshot && x.snapshot.asOf).filter((v) => toDate(v)).sort().pop());
      } else {
        const data = await loadBrand(r.brand.id);
        if (tok !== S.tok) return;
        const b = (data && data.brand) || r.brand, sn = data && data.snapshot;
        paintFresh(sn && sn.asOf);
        paintAgent(r, data || {});
        if (soon) return;
        show(sn ? V[r.screen](b, sn)
          : [phead(TITLES[r.screen], brandSub(b)), bigState('plug', 'No data yet', `We have not collected any numbers for ${str(b.name)} yet. They will appear here after the first data pull.`)]);
      }
    } catch (e) {
      if (tok !== S.tok) return;
      paintFresh(null);
      paintAgent(r, null);
      if (!soon) show([errorScreen(e)]);
    }
  }

  // ── THEME, PANELS, EVENTS ─────────────────────────────────────────────────────────────────────
  const store = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch { /* private mode */ } } };
  const isDark = () => document.documentElement.dataset.mode === 'dark';
  function paintMode() {
    const d = isDark(), b = $('#mode');
    b.replaceChildren(ic(d ? 'sun' : 'moon', ''));
    b.setAttribute('aria-label', d ? 'Switch to light mode' : 'Switch to dark mode');
  }
  $('#mode').addEventListener('click', () => { const m = isDark() ? 'light' : 'dark'; document.documentElement.dataset.mode = m; store.set('hub-dash-mode', m); paintMode(); });

  const narrow = () => matchMedia('(max-width: 1199px)').matches;
  // the panel only opens by default where there is room to spare
  const roomy = () => matchMedia('(min-width: 1500px)').matches;
  function setAgent(open, remember) {
    app.dataset.agent = open ? 'open' : 'closed';
    const b = $('#agentbtn');
    b.setAttribute('aria-expanded', String(open));
    b.setAttribute('aria-label', open ? 'Close insights' : 'Open insights');
    if (remember && !narrow()) store.set('hub-dash-agent', open ? 'open' : 'closed');
  }
  $('#agentbtn').addEventListener('click', () => setAgent(app.dataset.agent !== 'open', true));
  $('#agentclose').addEventListener('click', () => setAgent(false, true));

  $('#navbtn').addEventListener('click', () => { app.dataset.nav = 'open'; });
  for (const v of document.querySelectorAll('.veil')) v.addEventListener('click', () => (v.dataset.for === 'nav' ? (app.dataset.nav = 'closed') : setAgent(false)));
  addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (app.dataset.nav === 'open') app.dataset.nav = 'closed';
    else if (narrow() && app.dataset.agent === 'open') setAgent(false);
    else if (switchOpen) setSwitch(false);
  });
  document.addEventListener('click', (e) => {
    if (switchOpen && !e.target.closest('#switch')) setSwitch(false);
    const row = e.target.closest('tr[data-href]');
    if (row && !e.target.closest('a,button')) location.hash = row.dataset.href;
  });

  // tooltips: text only (title + lines), positioned at the pointer
  const tip = $('#tip');
  document.addEventListener('pointerover', (e) => {
    const t = e.target.closest && e.target.closest('[data-tip]');
    if (!t) { tip.style.opacity = '0'; return; }
    tip.replaceChildren(t.dataset.tipTitle ? h('b', null, t.dataset.tipTitle) : null, t.dataset.tipTitle ? h('br') : null, t.dataset.tip);
    tip.style.opacity = '1';
  });
  document.addEventListener('pointermove', (e) => {
    if (tip.style.opacity !== '1') return;
    const w = tip.offsetWidth, ht = tip.offsetHeight;
    tip.style.left = Math.max(8, Math.min(e.clientX + 14, innerWidth - w - 8)) + 'px';
    tip.style.top = (e.clientY + 16 + ht > innerHeight ? e.clientY - ht - 10 : e.clientY + 16) + 'px';
  });

  addEventListener('hashchange', () => { switchOpen = false; render(); view.focus({ preventScroll: true }); scrollTo(0, 0); });

  // ── BOOT ──────────────────────────────────────────────────────────────────────────────────────
  (async () => {
    paintMode();
    const pref = store.get('hub-dash-agent');
    setAgent(!narrow() && (pref ? pref === 'open' : roomy()));
    show(skeleton());
    try { S.me = await api('/api/me'); } catch (e) { show([errorScreen(e)]); return; }
    paintUser();
    // warm the cache: one roll-up per multi-brand org makes every brand switch instant
    for (const o of orgs()) if (arr(o.brands).length > 1) loadOrg(o.id).catch(() => {});
    render();
  })();
})();
