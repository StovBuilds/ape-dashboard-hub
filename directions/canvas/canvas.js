import { mountClayMap } from '../shared/claymap-v1.js';

const still = /[?&]still/.test(location.search) || matchMedia('(prefers-reduced-motion: reduce)').matches;
if (still) document.documentElement.classList.add('still');

const brand = HubData.brand(); const data = HubData.v1(brand); const town = HubData.town(brand);
document.title = 'Map canvas · ' + data.client.name;

document.documentElement.style.setProperty('--h0', innerHeight + 'px');
const css = getComputedStyle(document.documentElement);
const tok = (n) => css.getPropertyValue(n).trim();
const phone = matchMedia('(max-width: 760px)').matches;

const queries = Object.keys(data.grid.queries);
let query = queries[0];

// Dusk claymap theme: lilac-grey clay, apricot fog that melts into the CSS sky behind the canvas.
const theme = {
  ground: '#ebe2ea', building: '#fdf9fb', road: '#ddd1dd', roadMajor: '#d3c3d2', water: '#c8cfe8',
  fog: tok('--dusk-horizon'),
  glowTop: tok('--dusk-glow-top'), glowMid: tok('--dusk-glow-mid'), glowLow: tok('--dusk-glow-low'), glowNone: tok('--dusk-glow-none'),
  client: tok('--dusk-client'),
  labelBg: 'rgba(255,252,253,0.94)', labelFg: '#2a2140',
  key: 2.0, amb: 1.25, exposure: 1.12,
  ...(phone
    ? { tilt: 22, distance: 17000, yaw: -20, fov: 48, look: [-300, 0, -1500], fogNear: 1.0, fogFar: 2.3, heatScale: 0.85 }
    : { tilt: 17, distance: 15500, yaw: -20, fov: 42, look: [-300, 0, -1200], fogNear: 1.05, fogFar: 2.5, heatScale: 0.8 }),
};
const map = mountClayMap(document.getElementById('map'), { town, data, query, theme });

// ---- fill --------------------------------------------------------------
const set = (k, v) => document.querySelectorAll(`[data-f="${k}"]`).forEach((e) => { e.textContent = v; });
const fmtDate = (d) => new Date(d + 'T12:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const c = data.client;
const NA = 'Not connected yet';
const $ = (id) => document.getElementById(id);
set('clientShort', c.name);
set('area', c.area || 'your area');
set('gridKm', Math.round(data.grid.spacingKm * (data.grid.size - 1)));
set('gridDate', data.grid.date ? fmtDate(data.grid.date) : '');
set('gridSource', data.grid.source || 'Google Maps');
const ai = data.aiAnswers;
if (ai) {
  set('aiNamed', ai.named); set('aiOf', ai.of);
  $('ai-bar').style.width = (ai.of ? ai.named / ai.of * 100 : 0) + '%';
  $('ai-sample').hidden = !ai.sample;
} else { set('aiNamed', '–'); set('aiOf', '–'); $('ai-sub').textContent = NA; }
const w = data.websiteCheck;
if (w.score != null) {
  set('webScore', w.score);
  $('web-bar').style.width = w.score + '%';
  $('web-open').textContent = w.open.length ? `${w.open.length} to fix: ${w.open.join(', ').replace(/^([A-Z])([^A-Z])/, (m, c, r) => c.toLowerCase() + r)}` : 'Nothing to fix';
} else { set('webScore', '–'); $('web-open').textContent = NA; }
const rv = data.reviewsThisMonth;
if (rv) { set('revGained', rv.gained); $('rev-sample').hidden = !rv.sample; } else { set('revGained', '–'); }
if (c.reviews != null && c.rating != null) { set('revTotal', c.reviews); set('rating', c.rating.toFixed(1)); } else { $('rev-sub').textContent = NA; }

function render() {
  const q = data.grid.queries[query];
  const cells = q.cells.length;
  set('query', query); set('cells', cells);
  set('top1', q.cells.filter((x) => x.rank === 1).length);
  set('top3', q.cells.filter((x) => x.rank != null && x.rank <= 3).length);
  const comps = [...q.competitors].sort((a, b) => b.points - a.points || (a.avgRank ?? 99) - (b.avgRank ?? 99));
  const max = Math.max(1, ...comps.map((x) => x.points));
  document.getElementById('rows').innerHTML = comps.map((b, i) => {
    const chip = b.isClient ? '<span class="chip chip-you">You</span>' : '';
    const rating = b.rating != null ? `${Number(b.rating).toFixed(1)} ★ · ${b.reviews} reviews` : 'No rating yet';
    return `<li class="row${b.isClient ? ' you' : ''}">
      <span class="pos">${i + 1}</span>
      <span class="nm" title="${esc(b.name)}">${esc(b.name)}</span>
      <span class="pts">${b.points}<small> pts</small></span>
      <span class="meta">${chip}<span>${rating}</span></span>
      <span class="avg">${b.avgRank != null ? "avg #" + b.avgRank.toFixed(1) : ""}</span>
      <span class="meter" aria-hidden="true"><span style="width:${b.points / max * 100}%"></span></span>
    </li>`;
  }).join('');
}

// ---- search switchers (top bar on desktop, on the map on phone) ------------
for (const fs of document.querySelectorAll('.switch')) {
  const name = fs.id;
  fs.insertAdjacentHTML('beforeend', queries.map((q) => `
    <label class="ds-segmented-control__item"><input class="ds-segmented-control__input" type="radio" name="${name}" value="${esc(q)}"${q === query ? ' checked' : ''}><span class="ds-segmented-control__label">${esc(q.replace(/^./, (s) => s.toUpperCase()))}</span></label>`).join(''));
  fs.addEventListener('change', (e) => {
    query = e.target.value;
    document.querySelectorAll(`.switch input[value="${CSS.escape(query)}"]`).forEach((i) => { i.checked = true; });
    map.setQuery(query); render();
  });
}
render();
