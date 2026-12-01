// Loads a brand from data/ and reshapes it for the design-direction prototypes.
// The prototypes were drawn against two older data shapes; this file is the only place that knows them,
// so every direction renders from the one schema in SCHEMA.md.
//
//   <script src="../../data/hub-data.js"></script>          (and ../../data/<id>.town.js for the clay map)
//   <script src="../shared/legacy.js"></script>
//   const B = HubData.brand();        // ?brand=<id> in the URL, else the first brand
//   const D1 = HubData.v1(B), D2 = HubData.v2(B), town = HubData.town(B);
(function () {
  const arr = (v) => (Array.isArray(v) ? v : []);
  const ok = (s) => s && s.status === 'ok';
  const initials = (n) => String(n || '').replace(/[^A-Za-z0-9 ]/g, '').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('');

  function brands() { return arr(window.HUB_DATA && window.HUB_DATA.brands); }
  function brand() {
    const want = new URLSearchParams(location.search).get('brand');
    const all = brands();
    return all.find((b) => b.brand.id === want) || all[0] || null;
  }
  function town(b) { return (window.HUB_TOWNS || {})[b.brand.id] || null; }

  function client(b) {
    const s = b.snapshot, r = s.reach || {}, rv = s.reviews || {};
    return { name: b.brand.name, short: b.brand.short || b.brand.name, initials: initials(b.brand.short || b.brand.name), domain: b.brand.domain || '',
      category: b.brand.category || '', area: r.centre || b.brand.area || '', lat: r.lat, lng: r.lng,
      rating: ok(rv) ? rv.rating : null, reviews: ok(rv) ? rv.count : null };
  }
  function websiteCheck(b) {
    const s = b.snapshot.site;
    if (!ok(s)) return { score: null, date: '', sample: false, open: [], passes: [] };
    return { score: s.score, date: String(s.asOf || '').slice(0, 10), sample: false,
      open: arr(s.checks).filter((c) => c.status !== 'pass').map((c) => c.name), passes: arr(s.checks).filter((c) => c.status === 'pass').map((c) => c.name) };
  }
  function aiAnswers(b) {
    const a = b.snapshot.ai;
    return ok(a) ? { named: a.named, of: a.answers, sample: false, note: a.source || '' } : null;
  }
  function competitors(q, b) {
    const list = arr(q.competitors);
    if (list.length) return list.map((c) => ({ ...c, domain: c.domain || (c.isClient ? b.brand.domain : ''), sister: !!c.sister }));
    // no competitor table: build one from who is first where
    const m = new Map();
    for (const c of arr(q.cells)) if (c.first) m.set(c.first, (m.get(c.first) || 0) + 1);
    return [{ name: b.brand.name, isClient: true, points: q.found, first: q.first, top3: q.top3, avgRank: null, rating: client(b).rating, reviews: client(b).reviews },
      ...[...m].sort((x, y) => y[1] - x[1]).map(([name, n]) => ({ name, isClient: false, points: n, first: n, top3: n, avgRank: null, rating: null, reviews: null }))];
  }

  // round-1 shape (Daylight, Ember, Map canvas)
  function v1(b) {
    const r = b.snapshot.reach || {}, rv = b.snapshot.reviews || {};
    const queries = {};
    for (const q of arr(r.queries)) queries[q.query] = {
      cells: arr(q.cells).map((c) => ({ r: c.r, c: c.c, lat: c.lat, lng: c.lng, rank: c.rank, empty: !!c.empty, first: c.first || null })),
      found: q.found, first: q.first, top3: q.top3, competitors: competitors(q, b),
    };
    return { client: client(b), websiteCheck: websiteCheck(b), aiAnswers: aiAnswers(b),
      reviewsThisMonth: ok(rv) && typeof rv.gained30d === 'number' ? { gained: rv.gained30d, sample: false, note: '' } : null,
      grid: { spacingKm: r.spacingKm, size: Math.round(Math.sqrt(r.points || 49)), date: String(r.asOf || '').slice(0, 10), source: r.source || '', queries } };
  }

  // round-2 shape (Reach, Horizon, Scorecard, Daylight tidied)
  function v2(b) {
    const r = b.snapshot.reach || {};
    const q = {};
    for (const x of arr(r.queries)) q[x.query] = {
      cells: arr(x.cells).map((c) => [c.r, c.c, c.rank, c.empty ? 1 : 0, c.rank === 1 ? null : (c.first || null)]),
      found: x.found, first: x.first, top3: x.top3, horizonKm: x.horizonKm, lastFoundKm: x.lastFoundKm, goneKm: x.goneKm, bands: arr(x.bands),
      competitors: competitors(x, b),
      beyond: arr(x.firstInstead).map((v) => [v.name, v.points]),
    };
    return { client: client(b), websiteCheck: websiteCheck(b), date: String(r.asOf || '').slice(0, 10), source: r.source || '', spacingKm: r.spacingKm,
      reviews: ok(b.snapshot.reviews) ? b.snapshot.reviews : null, ai: ok(b.snapshot.ai) ? b.snapshot.ai : null, q };
  }

  window.HubData = { brands, brand, town, v1, v2, initials };
})();
