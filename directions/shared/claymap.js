// Clay-style 3D town map for the dashboard hub design directions.
// Buildings, roads and water come from a town file (window.HUB_TOWNS[id], metres east/north of the business;
// the bundled demo town is fictional). Rank-grid points glow on top.
// Usage: mountClayMap(el, { town, data, query, theme }) -> { setQuery(q), dispose() }
import * as THREE from './vendor/three.module.js';

const DEF = {
  ground: '#efe9e2', building: '#fbf8f4', road: '#ddd3c8', roadMajor: '#d5c6b6', water: '#cfd9dc',
  fog: '#efe9e2', glowTop: '#ff8a3d', glowMid: '#ffc46b', glowLow: '#f3e3b0', glowNone: '#b9aea4',
  client: '#ff5a1f', key: 2.2, amb: 1.1, tilt: 34, distance: 15000, yaw: -20, heightScale: 3.5, exposure: 1.2, fov: 34, look: [-2200, 0, -600],
  orbit: true, labels: true,
};

export function mountClayMap(el, { town, data, query, theme = {} }) {
  const T = { ...DEF, ...theme };
  const W = () => el.clientWidth || 600, H = () => el.clientHeight || 400;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.setSize(W(), H());
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = T.exposure;
  el.appendChild(renderer.domElement);
  renderer.domElement.style.display = 'block';

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(new THREE.Color(T.fog), T.distance * (T.fogNear ?? 1.1), T.distance * (T.fogFar ?? 3.2)); // fogNear/fogFar: optional multipliers (canvas lane)
  const camera = new THREE.PerspectiveCamera(T.fov, W() / H(), 50, 120000);

  // lights: soft sky + warm key with shadows
  scene.add(new THREE.HemisphereLight(new THREE.Color(T.sky ?? 0xffffff), new THREE.Color(T.ground), T.amb)); // T.sky: optional (ember)
  const key = new THREE.DirectionalLight(new THREE.Color(T.keyColor ?? 0xfff1e0), T.key); // T.keyColor: optional (ember)
  key.position.set(...(T.keyPos ?? [-9000, 7000, 4000])); /* T.keyPos: optional (ember) */ key.target.position.set(-2000, 0, 0); scene.add(key.target);
  key.castShadow = true;
  key.shadow.mapSize.set(4096, 4096);
  const sc = key.shadow.camera; sc.left = -17000; sc.right = 17000; sc.top = 17000; sc.bottom = -17000; sc.near = 100; sc.far = 50000;
  key.shadow.bias = -0.0003; key.shadow.normalBias = 4;
  scene.add(key);

  // ground
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(80000, 80000), new THREE.MeshStandardMaterial({ color: T.ground, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);

  // world: x = east, z = -north
  const flat = (arr, i0) => { const p = []; for (let i = i0; i < arr.length; i += 2) p.push(new THREE.Vector2(arr[i], -arr[i + 1])); return p; };

  // water polygons
  if (town.water?.length) {
    const pos = [];
    for (const w of town.water) {
      const pts = flat(w, 0); if (pts.length < 3) continue;
      const tri = THREE.ShapeUtils.triangulateShape(pts, []);
      for (const t of tri) for (const k of t) pos.push(pts[k].x, 0.6, pts[k].y);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: T.water, roughness: 0.6 })); m.receiveShadow = true; scene.add(m);
  }

  // roads + rivers as flat ribbons
  const ribbon = (lines, widthOf, colour, y) => {
    const pos = [];
    for (const l of lines) {
      const cls = widthOf.cls ? l[0] : 0; const w = widthOf(cls) / 2; const pts = flat(l, widthOf.cls ? 1 : 0);
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i], b = pts[i + 1]; const dx = b.x - a.x, dz = b.y - a.y; const L = Math.hypot(dx, dz) || 1; const nx = -dz / L * w, nz = dx / L * w;
        pos.push(a.x + nx, y, a.y + nz, b.x + nx, y, b.y + nz, b.x - nx, y, b.y - nz, a.x + nx, y, a.y + nz, b.x - nx, y, b.y - nz, a.x - nx, y, a.y - nz);
      }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: colour, roughness: 1 })); m.receiveShadow = true; scene.add(m); return m;
  };
  const roadW = (c) => [34, 22, 14, 10][c]; roadW.cls = true;
  ribbon(town.roads.filter((r) => r[0] >= 2), roadW, T.road, 1.2);
  ribbon(town.roads.filter((r) => r[0] < 2), roadW, T.roadMajor, 1.6);
  ribbon(town.rivers, () => 18, T.water, 1.0);

  // buildings: one merged extrusion
  {
    const pos = [];
    for (const b of town.buildings) {
      const h = b[0] * T.heightScale; const pts = flat(b, 1); const n = pts.length; if (n < 3) continue;
      // walls
      for (let i = 0; i < n; i++) {
        const a = pts[i], c = pts[(i + 1) % n];
        pos.push(a.x, 0, a.y, c.x, 0, c.y, c.x, h, c.y, a.x, 0, a.y, c.x, h, c.y, a.x, h, a.y);
      }
      // roof
      let tri; try { tri = THREE.ShapeUtils.triangulateShape(pts, []); } catch { tri = []; }
      for (const t of tri) for (const k of t) pos.push(pts[k].x, h, pts[k].y);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: T.building, roughness: 0.92, side: THREE.DoubleSide }));
    m.castShadow = true; m.receiveShadow = true; scene.add(m);
  }

  // rank-grid glow points
  const lat0 = data.client.lat * Math.PI / 180, R = 6371000;
  const toXZ = (lat, lng) => [(lng - data.client.lng) * Math.PI / 180 * R * Math.cos(lat0), -(lat - data.client.lat) * Math.PI / 180 * R];
  // heat painted onto a ground overlay: one warm bloom per grid point, coloured by rank
  const SPAN = 40000, RES = 2048;
  const heatCanvas = document.createElement('canvas'); heatCanvas.width = heatCanvas.height = RES;
  const heatTex = new THREE.CanvasTexture(heatCanvas); heatTex.colorSpace = THREE.SRGBColorSpace;
  const heat = new THREE.Mesh(new THREE.PlaneGeometry(SPAN, SPAN), new THREE.MeshBasicMaterial({ map: heatTex, transparent: true, depthWrite: false, ...(T.heatAdditive ? { blending: THREE.AdditiveBlending } : {}) }) /* T.heatAdditive: optional (ember) */);
  heat.rotation.x = -Math.PI / 2; heat.position.y = 2.5; heat.renderOrder = 1; scene.add(heat);
  const toPx = (x, z) => [(x + SPAN / 2) / SPAN * RES, (z + SPAN / 2) / SPAN * RES];
  const rgba = (hex, a) => { const c = new THREE.Color(hex); return `rgba(${c.r * 255 | 0},${c.g * 255 | 0},${c.b * 255 | 0},${a})`; };
  const labelSprite = (text, bg, fg) => {
    const c = document.createElement('canvas'); c.width = 96; c.height = 96; const x = c.getContext('2d');
    x.fillStyle = bg; x.beginPath(); x.arc(48, 48, 40, 0, Math.PI * 2); x.fill();
    x.fillStyle = fg; x.font = '600 44px system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, 48, 51);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false, depthWrite: false, sizeAttenuation: false }));
    sp.renderOrder = 3; return sp;
  };
  const pins = new THREE.Group(); scene.add(pins);
  const colourFor = (r) => r == null ? T.glowNone : r <= 1 ? T.glowTop : r <= 3 ? T.glowMid : T.glowLow;
  function setQuery(q) {
    pins.clear();
    const cells = data.grid.queries[q].cells;
    const x = heatCanvas.getContext('2d'); x.clearRect(0, 0, RES, RES);
    x.globalCompositeOperation = 'source-over';
    for (const c of cells) {
      const [wx, wz] = toXZ(c.lat, c.lng); const [px, py] = toPx(wx, wz); const hit = c.rank != null;
      const lh = T.lostHeat ?? 1; /* v2: lostHeat */ const rad = (hit ? 3300 : 900) * (T.heatScale ?? 1) / SPAN * RES; /* T.heatScale: optional (ember) */ const col = colourFor(c.rank);
      const g = x.createRadialGradient(px, py, 0, px, py, rad);
      g.addColorStop(0, rgba(col, hit ? 0.78 : 0.28 * lh)); g.addColorStop(0.45, rgba(col, hit ? 0.32 : 0.1 * lh)); g.addColorStop(1, rgba(col, 0));
      x.fillStyle = g; x.beginPath(); x.arc(px, py, rad, 0, Math.PI * 2); x.fill();
      // marker disc
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(hit ? 150 : 70, hit ? 150 : 70, 30, 32), new THREE.MeshStandardMaterial({ color: hit ? col : (T.lostDisc ?? col), emissive: hit ? col : '#000000', emissiveIntensity: hit ? 0.7 : 0 })); disc.castShadow = !hit;
      disc.position.set(wx, 18, wz); pins.add(disc);
      if (T.lostDots && !hit && !c.empty) { const l = labelSprite('', T.lostDot ?? 'rgba(255,255,255,0.96)', '#000'); l.scale.set(0.013, 0.013, 1); l.position.set(wx, 200, wz); pins.add(l); } /* v2: lostDots */
      if (T.labels && hit) { const l = labelSprite(String(c.rank), T.labelBg ?? 'rgba(255,255,255,0.92)', T.labelFg ?? '#3a1d0e'); l.scale.set(0.034, 0.034, 1); l.position.set(wx, 420, wz); pins.add(l); }
    }
    // v2: reach rings painted on the ground overlay (reachRingM solid glow, nextRingM dashed)
    const ring = (m, dash, a, w) => { if (!m) return; const [cx, cy] = toPx(0, 0); x.save(); x.beginPath(); x.arc(cx, cy, m / SPAN * RES, 0, Math.PI * 2); x.setLineDash(dash); x.lineWidth = w; x.strokeStyle = rgba(T.ringColor ?? T.client, a); x.shadowColor = rgba(T.ringColor ?? T.client, 0.9); x.shadowBlur = dash.length ? 0 : 26; x.stroke(); if (!dash.length) { x.lineWidth = w * 0.4; x.strokeStyle = 'rgba(255,255,255,0.95)'; x.shadowBlur = 0; x.stroke(); } x.restore(); };
    ring(T.reachRingM, [], 0.95, 9); ring(T.nextRingM, [10, 14], 0.55, 4);
    heatTex.needsUpdate = true;
    // client pin
    const pin = new THREE.Mesh(new THREE.CylinderGeometry(28, 28, 900, 16), new THREE.MeshStandardMaterial({ color: T.client, emissive: T.client, emissiveIntensity: 0.5 }));
    pin.position.set(0, 450, 0); pins.add(pin);
    const head = new THREE.Mesh(new THREE.SphereGeometry(150, 32, 16), new THREE.MeshStandardMaterial({ color: T.client, emissive: T.client, emissiveIntensity: 0.7 }));
    head.position.set(0, 950, 0); pins.add(head);
  }
  setQuery(query);

  let yaw = T.yaw;
  const place = () => {
    const t = T.tilt * Math.PI / 180, y = yaw * Math.PI / 180, d = T.distance;
    camera.position.set(Math.sin(y) * Math.cos(t) * d, Math.sin(t) * d, Math.cos(y) * Math.cos(t) * d);
    camera.lookAt(...T.look);
  };
  place();
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || /[?&]still/.test(location.search);
  let raf = 0, last = performance.now();
  const tick = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (T.orbit && !reduce) { yaw += dt * 1.6; place(); }
    const pulse = 0.85 + 0.15 * Math.sin(now / 600);
    pins.children.forEach((o) => { if (o.isSprite && o.material.blending === THREE.AdditiveBlending && o.material.opacity > 0.5) o.material.opacity = 0.95 * pulse; });
    renderer.render(scene, camera); raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);
  const ro = new ResizeObserver(() => { renderer.setSize(W(), H()); camera.aspect = W() / H(); camera.updateProjectionMatrix(); });
  ro.observe(el);
  el.dataset.ready = '1';
  return { setQuery, dispose() { cancelAnimationFrame(raf); ro.disconnect(); renderer.dispose(); el.innerHTML = ''; } };
}
