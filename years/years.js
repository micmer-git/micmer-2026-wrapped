(() => {
'use strict';
const $ = id => document.getElementById(id);
const NS = 'http://www.w3.org/2000/svg';
function svg(tag, attrs = {}, text) {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  if (text !== undefined) e.textContent = text;
  return e;
}

const SPORTS = {
  Run: 'Run', Ride: 'Ride', Hike: 'Hike', VirtualRide: 'Virtual ride',
  BackcountrySki: 'Skimo', OpenWaterSwim: 'Open-water swim', Swim: 'Swim', AlpineSki: 'Alpine ski'
};
const sportLabel = s => SPORTS[s] || s;
const fmtNum = n => Math.round(n).toLocaleString('en-US');
const fmtDate = d => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(d + 'T12:00:00Z'));
const fmtTime = s => {
  s = Math.max(0, Math.round(s || 0));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  return (h ? h + ':' + String(m).padStart(2, '0') : String(m)) + ':' + String(sec).padStart(2, '0');
};
const MONTHS = ['J','F','M','A','M','J','J','A','S','O','N','D'];

const map = $('map'), canvas = $('canvas'), ctx = canvas.getContext('2d');
const panel = $('details'), dialog = $('listDialog');

let manifest = null;
let yearByNum = new Map();
const yearCache = new Map(); // lazy-loaded year -> processed activities[]
let currentView = 'all';     // 'all' or number year
let activities = [], byId = new Map();
let selected = null, candidates = [], lastClick = null, cycleMode = 'all';
let W = 1, H = 1, dpr = 1, raf = 0, hover = -1;
const view = { zoom: 1, x: 0, y: 0 };
const MIN = 1, MAX = 16;
let startMenu = null;

// --- Paint toolbox & palette decoration ---
function decoratePaint() {
  const icons = [
    '<path d="M4 12C2 3 20 2 20 10c0 5-8 4-9 8-2 4-5 1-2-1" fill="none" stroke="#000" stroke-dasharray="3 2"/>',
    '<path d="M4 4h16v16H4z" fill="none" stroke="#000" stroke-dasharray="3 2"/>',
    '<path d="M3 15l9-10 9 8-9 9z" fill="#fff" stroke="#000"/><path d="M3 15l5-5 8 8-4 4z" fill="#f8c" stroke="#000"/>',
    '<path d="M5 8l8-4 8 9-9 9z" fill="#ddd" stroke="#000"/><path d="M20 16l-2 4h4z" fill="#00f"/>',
    '<path d="M15 3l6 6-4 3-10 10-4-1 1-4L13 7z" fill="#fff" stroke="#000"/><path d="M15 3l6 6-3 2-6-6z" fill="#000"/>',
    '<circle cx="10" cy="10" r="6" fill="#e8ffff" stroke="#000" stroke-width="2"/><path d="M15 15l6 6" stroke="#000" stroke-width="3"/>',
    '<path d="M4 16L16 4l4 4L8 20l-5 1z" fill="#ff0" stroke="#000"/>',
    '<path d="M10 13L20 3l2 2-10 11z" fill="#840" stroke="#000"/><path d="M9 12l5 5-5 4H2z" fill="#008" stroke="#000"/>',
    '<path d="M5 9h9v13H5z" fill="#ddd" stroke="#000"/><path d="M7 5h5v4H7z" fill="#000"/><path d="M16 3h1m4 1h1m-4 3h1m4 2h1m-5 2h1m5 2h1" stroke="#008" stroke-width="2"/>',
    '<text x="3" y="20" font-size="22" font-family="Arial" font-weight="bold">A</text>',
    '<path d="M3 21L21 3" stroke="#000" stroke-width="2"/>',
    '<path d="M3 19C8 0 14 25 21 4" fill="none" stroke="#000" stroke-width="2"/>',
    '<rect x="3" y="5" width="18" height="14" fill="none" stroke="#000" stroke-width="2"/>',
    '<path d="M3 16L7 4l7 5 7-5-2 16z" fill="none" stroke="#000" stroke-width="2"/>',
    '<ellipse cx="12" cy="12" rx="9" ry="7" fill="none" stroke="#000" stroke-width="2"/>',
    '<rect x="3" y="5" width="18" height="14" rx="4" fill="none" stroke="#000" stroke-width="2"/>'
  ];
  icons.forEach((ic, i) => {
    const el = document.createElement('div');
    el.className = 'tool' + (i === 5 ? ' chosen' : '');
    el.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' + ic + '</svg>';
    $('toolbox').append(el);
  });
  const opts = document.createElement('div');
  opts.className = 'tool-options';
  [2, 4, 7, 10].forEach((h, i) => {
    const el = document.createElement('i');
    el.style.height = h + 'px';
    el.style.background = ['#0050b8', '#a020b0', '#e02060', '#ff8040'][i];
    opts.append(el);
  });
  $('toolbox').append(opts);

  const colors = ['#000000','#ffffff','#808080','#c0c0c0','#800000','#ff0000','#808000','#ffff00','#008000','#00ff00','#008080','#00ffff','#000080','#0000ff','#800080','#ff00ff','#808040','#ffff80','#004040','#00ff80','#0080ff','#80ffff','#004080','#8080ff','#8000ff','#ff0080','#804000','#ff8040'];
  colors.forEach(c => { const el = document.createElement('i'); el.style.background = c; $('palette').append(el); });
}

// --- Explorer geometry & density renderer ---
function geometry() {
  const base = Math.max(1, Math.min(W, H) - 24) / 2;
  return { cx: W / 2, cy: H / 2, base };
}
function project(x, y) {
  const g = geometry(), s = g.base * view.zoom;
  return [g.cx + (x / 1000 - view.x) * s, g.cy + (y / 1000 - view.y) * s];
}
function unproject(x, y) {
  const g = geometry(), s = g.base * view.zoom;
  return [((x - g.cx) / s + view.x) * 1000, ((y - g.cy) / s + view.y) * 1000];
}
function clampView() {
  view.zoom = Math.max(MIN, Math.min(MAX, view.zoom));
  if (view.zoom === MIN) { view.x = 0; view.y = 0; return; }
  const lim = 1.08 - 1 / view.zoom;
  view.x = Math.max(-lim, Math.min(lim, view.x));
  view.y = Math.max(-lim, Math.min(lim, view.y));
}
function zoomAt(z, x = W / 2, y = H / 2) {
  const before = unproject(x, y);
  view.zoom = Math.max(MIN, Math.min(MAX, z));
  const g = geometry(), s = g.base * view.zoom;
  view.x = before[0] / 1000 - (x - g.cx) / s;
  view.y = before[1] / 1000 - (y - g.cy) / s;
  clampView();
  schedule();
}
function resetView() { view.zoom = 1; view.x = 0; view.y = 0; lastClick = null; schedule(); }
function schedule() { if (!raf) raf = requestAnimationFrame(() => { raf = 0; draw(); }); }

const density = document.createElement('canvas');
const dctx = density.getContext('2d');
let densityImage = null, countGrid = new Uint16Array(0);

function getPalette() {
  const n = activities.length;
  if (n < 60) {
    return [[0,255,254,242],[1,65,125,210],[2,20,75,184],[3,130,45,180],[5,220,40,105],[7,240,85,0],[10,224,145,0]];
  }
  if (n < 150) {
    return [[0,255,254,242],[1,105,155,220],[2,50,110,205],[3,20,75,184],[5,130,45,180],[8,220,40,105],[11,240,85,0],[14,224,145,0]];
  }
  return [[0,255,254,242],[1,130,170,226],[2,65,125,210],[4,20,75,184],[6,130,45,180],[9,220,40,105],[12,240,85,0],[16,224,145,0]];
}

function setTransform(c, scale = 1) {
  const g = geometry(), s = g.base * view.zoom / 1000;
  c.setTransform(scale * s, 0, 0, scale * s, scale * (g.cx - view.x * s * 1000), scale * (g.cy - view.y * s * 1000));
}

function drawDensity(dw, dh, ds) {
  if (countGrid.length !== dw * dh) countGrid = new Uint16Array(dw * dh);
  else countGrid.fill(0);
  const g = geometry(), scale = g.base * view.zoom / 1000 * ds;
  const ox = (g.cx - view.x * g.base * view.zoom) * ds;
  const oy = (g.cy - view.y * g.base * view.zoom) * ds;
  for (const a of activities) {
    const p = a.p;
    if (p.length < 4) continue;
    let x0 = p[0] * scale + ox, y0 = p[1] * scale + oy, last = -1;
    for (let k = 2; k < p.length; k += 2) {
      const x1 = p[k] * scale + ox, y1 = p[k + 1] * scale + oy;
      if (!((x0 < -2 && x1 < -2) || (x0 > dw + 2 && x1 > dw + 2) || (y0 < -2 && y1 < -2) || (y0 > dh + 2 && y1 > dh + 2))) {
        const dx = x1 - x0, dy = y1 - y0;
        const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy))));
        for (let j = 0; j <= steps; j++) {
          const x = Math.round(x0 + dx * j / steps), y = Math.round(y0 + dy * j / steps);
          if (x >= 0 && y >= 0 && x < dw && y < dh) {
            const id = y * dw + x;
            if (id !== last) { if (countGrid[id] < 65535) countGrid[id]++; last = id; }
          }
        }
      }
      x0 = x1; y0 = y1;
    }
  }
  if (!densityImage || densityImage.width !== dw || densityImage.height !== dh) densityImage = dctx.createImageData(dw, dh);
  const data = densityImage.data;
  const pal = getPalette();
  const dim = selected !== null;
  for (let i = 0, j = 0; i < countGrid.length; i++, j += 4) {
    const n = countGrid[i];
    let c = pal[0];
    if (n) { for (let k = 1; k < pal.length; k++) { if (n >= pal[k][0]) c = pal[k]; else break; } }
    if (dim && n) {
      data[j] = 255 - (255 - c[1]) * 0.22;
      data[j + 1] = 254 - (254 - c[2]) * 0.22;
      data[j + 2] = 242 - (242 - c[3]) * 0.22;
    } else {
      data[j] = c[1]; data[j + 1] = c[2]; data[j + 2] = c[3];
    }
    data[j + 3] = 255;
  }
  dctx.putImageData(densityImage, 0, 0);
}

function draw() {
  if (currentView === 'all' || W < 4 || H < 4) return;
  const g = geometry();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#fffef2';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const ds = Math.min(dpr, 1.5);
  const dw = Math.max(1, Math.round(W * ds)), dh = Math.max(1, Math.round(H * ds));
  if (density.width !== dw || density.height !== dh) { density.width = dw; density.height = dh; }
  drawDensity(dw, dh, ds);
  ctx.drawImage(density, 0, 0, canvas.width, canvas.height);

  setTransform(ctx, dpr);
  const unit = 1000 / (g.base * view.zoom);
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  if (hover >= 0 && hover !== selected && byId.has(hover)) {
    ctx.strokeStyle = 'rgba(0,0,100,.9)';
    ctx.lineWidth = 2.4 * unit;
    ctx.stroke(byId.get(hover).path);
  }
  if (selected !== null && byId.has(selected)) {
    const a = byId.get(selected), p = a.p;
    ctx.strokeStyle = '#ffffff'; ctx.globalAlpha = 1; ctx.lineWidth = 8 * unit; ctx.stroke(a.path);
    ctx.strokeStyle = '#800000'; ctx.lineWidth = 5.4 * unit; ctx.stroke(a.path);
    ctx.strokeStyle = '#ff1010'; ctx.lineWidth = 3.2 * unit; ctx.stroke(a.path);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    for (const [idx, fill] of [[0, '#00c000'], [p.length - 2, '#ffff00']]) {
      const [x, y] = project(p[idx], p[idx + 1]);
      ctx.fillStyle = '#000'; ctx.fillRect(x - 5, y - 5, 10, 10);
      ctx.fillStyle = fill; ctx.fillRect(x - 3.5, y - 3.5, 7, 7);
    }
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  $('zoomLevel').textContent = Math.round(view.zoom * 100) + '%';
  $('zoomOut').disabled = view.zoom <= MIN + 0.001;
  $('zoomIn').disabled = view.zoom >= MAX - 0.001;
}

function segmentDistance(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy;
  const t = l ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l)) : 0;
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

function hitTest(x, y, tolerance = 12) {
  if (x < 0 || y < 0 || x > W || y > H) return [];
  const [wx, wy] = unproject(x, y);
  const g = geometry(), scale = g.base * view.zoom / 1000;
  const worldTol = tolerance / scale;
  const hits = [];
  for (const a of activities) {
    if (wx < a.minX - worldTol || wx > a.maxX + worldTol || wy < a.minY - worldTol || wy > a.maxY + worldTol) continue;
    const p = a.p; let best = Infinity;
    for (let k = 0; k < p.length - 2; k += 2) {
      const d = segmentDistance(wx, wy, p[k], p[k + 1], p[k + 2], p[k + 3]);
      if (d < best) best = d;
    }
    best *= scale;
    if (best <= tolerance) hits.push({ i: a.i, distance: best });
  }
  hits.sort((a, b) => a.distance - b.distance || a.i - b.i);
  return hits;
}

function renderProfile(a) {
  const box = $('profileBox'), el = $('profile');
  el.replaceChildren();
  const p = a.profile;
  if (!Array.isArray(p) || p.length < 2) { box.hidden = true; return; }
  box.hidden = false;
  let min = Math.min(...p), max = Math.max(...p);
  const low = min, high = max;
  if (max - min < 10) { const mid = (max + min) / 2; min = mid - 5; max = mid + 5; }
  const sw = Math.max(240, el.clientWidth || 320);
  const sh = Math.max(52, el.clientHeight || 92);
  el.setAttribute('viewBox', '0 0 ' + sw + ' ' + sh);
  const left = 42, right = sw - 8, top = 8, bottom = sh - 8;
  const X = k => left + k / (p.length - 1) * (right - left);
  const Y = v => bottom - (v - min) / (max - min) * (bottom - top);
  for (let k = 0; k <= 2; k++) {
    const y = top + (bottom - top) * k / 2;
    el.append(svg('line', { x1: left, x2: right, y1: y, y2: y, stroke: '#d0d0c8', 'stroke-dasharray': '3 3' }));
    const v = max - (max - min) * k / 2;
    el.append(svg('text', { x: left - 6, y: y + 4, 'text-anchor': 'end', 'font-size': 11, fill: '#333', 'font-family': 'Arial, sans-serif' }, String(Math.round(v))));
  }
  const pts = p.map((v, k) => X(k).toFixed(1) + ',' + Y(v).toFixed(1)).join(' ');
  el.append(svg('polygon', { points: left + ',' + bottom + ' ' + pts + ' ' + right + ',' + bottom, fill: '#80ffff' }));
  el.append(svg('polyline', { points: pts, fill: 'none', stroke: '#000080', 'stroke-width': 2, 'stroke-linejoin': 'round' }));
  el.append(svg('path', { d: 'M' + left + ' ' + top + 'V' + bottom + 'H' + right, fill: 'none', stroke: '#808080' }));
  $('profileRange').textContent = low.toLocaleString('en-US') + '–' + high.toLocaleString('en-US') + ' m';
}

function selectActivity(i, opts = {}) {
  const a = byId.get(Number(i)); if (!a) return false;
  selected = a.i;
  if (opts.candidates) candidates = opts.candidates.slice();
  else if (!opts.keepCandidates) candidates = activities.map(x => x.i);
  if (!candidates.includes(a.i)) candidates = [a.i];

  $('activityName').textContent = a.name;
  $('date').textContent = fmtDate(a.date); $('date').dateTime = a.date;
  $('sport').textContent = sportLabel(a.sport); $('sportValue').textContent = sportLabel(a.sport);
  $('distance').textContent = Number(a.km).toLocaleString('en-US', { maximumFractionDigits: 1 }) + ' km';
  $('duration').textContent = fmtTime(a.sec);
  $('elevation').textContent = a.elev == null ? '—' : Number(a.elev).toLocaleString('en-US') + ' m';
  const link = $('strava');
  if (typeof a.stravaId === 'string' && /^\d+$/.test(a.stravaId)) {
    link.href = 'https://www.strava.com/activities/' + a.stravaId;
    link.hidden = false; $('noLink').hidden = true;
  } else {
    link.removeAttribute('href'); link.hidden = true; $('noLink').hidden = false;
  }
  const pos = Math.max(0, candidates.indexOf(a.i));
  $('cycleLabel').textContent = cycleMode === 'overlap' ? 'Overlapping paths' : 'All activities';
  $('cycleCount').textContent = (pos + 1) + ' / ' + candidates.length;
  $('prevTrack').disabled = candidates.length < 2; $('nextTrack').disabled = candidates.length < 2;
  hover = -1; $('tooltip').hidden = true;

  panel.inert = false; panel.setAttribute('aria-hidden', 'false');
  document.body.classList.add('has-selection');
  $('announcement').textContent = 'Selected ' + a.name + ', ' + fmtDate(a.date);
  renderProfile(a);
  resizeCanvas();
  schedule();
  return true;
}

function closeDetails() {
  if (selected === null) return;
  selected = null; lastClick = null;
  document.body.classList.remove('has-selection');
  panel.inert = true; panel.setAttribute('aria-hidden', 'true');
  resizeCanvas();
  schedule();
}

function cycle(delta = 1) {
  if (selected === null || candidates.length < 2) return;
  const pos = (candidates.indexOf(selected) + delta + candidates.length) % candidates.length;
  selectActivity(candidates[pos], { keepCandidates: true });
}

function pick(x, y, pointerType = 'mouse') {
  const tol = pointerType === 'touch' ? 18 : 12;
  const hits = hitTest(x, y, tol);
  if (!hits.length) return false;
  const list = hits.map(h => h.i);
  if (lastClick && Math.hypot(x - lastClick.x, y - lastClick.y) < 10 && selected !== null && list.includes(selected)) {
    const next = list[(list.indexOf(selected) + 1) % list.length];
    cycleMode = list.length > 1 ? 'overlap' : 'all';
    selectActivity(next, { candidates: list });
  } else {
    lastClick = { x, y };
    cycleMode = list.length > 1 ? 'overlap' : 'all';
    selectActivity(list[0], { candidates: list });
  }
  return true;
}

// --- Pointer / wheel / touch interaction (selection persists across zoom & pan!) ---
const pointers = new Map();
let gesture = null;
function localXY(e) {
  const r = map.getBoundingClientRect();
  return [e.clientX - r.left - map.clientLeft, e.clientY - r.top - map.clientTop];
}

map.addEventListener('pointerdown', e => {
  if (e.button && e.button !== 0) return;
  const [x, y] = localXY(e);
  pointers.set(e.pointerId, { x, y, type: e.pointerType });
  try { map.setPointerCapture(e.pointerId); } catch (_) {}
  if (pointers.size === 1) {
    gesture = { kind: 'drag', startX: x, startY: y, viewX: view.x, viewY: view.y, moved: false, type: e.pointerType };
  } else if (pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    const dist = Math.max(1, Math.hypot(b.x - a.x, b.y - a.y));
    const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    gesture = { kind: 'pinch', startDist: dist, startZoom: view.zoom, world: unproject(mx, my) };
    map.classList.add('dragging');
  }
});

map.addEventListener('pointermove', e => {
  const [x, y] = localXY(e);
  if (pointers.has(e.pointerId)) {
    pointers.set(e.pointerId, { x, y, type: e.pointerType });
    if (gesture && gesture.kind === 'drag' && pointers.size === 1) {
      const dx = x - gesture.startX, dy = y - gesture.startY;
      if (!gesture.moved && Math.hypot(dx, dy) > 5) {
        gesture.moved = true; map.classList.add('dragging'); $('tooltip').hidden = true;
      }
      if (gesture.moved) {
        const g = geometry(), s = g.base * view.zoom;
        view.x = gesture.viewX - dx / s;
        view.y = gesture.viewY - dy / s;
        clampView(); schedule();
      }
    } else if (gesture && gesture.kind === 'pinch' && pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      const dist = Math.max(1, Math.hypot(b.x - a.x, b.y - a.y));
      const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      view.zoom = Math.max(MIN, Math.min(MAX, gesture.startZoom * (dist / gesture.startDist)));
      const g = geometry(), s = g.base * view.zoom;
      view.x = gesture.world[0] / 1000 - (mx - g.cx) / s;
      view.y = gesture.world[1] / 1000 - (my - g.cy) / s;
      clampView(); schedule();
    }
    return;
  }
  if (e.pointerType === 'mouse' && currentView !== 'all') {
    const hits = hitTest(x, y, 9);
    const nh = hits.length ? hits[0].i : -1;
    if (nh !== hover) { hover = nh; schedule(); }
    const tip = $('tooltip');
    if (nh >= 0 && byId.has(nh)) {
      const a = byId.get(nh);
      tip.textContent = a.name + ' · ' + a.km + ' km';
      tip.style.left = Math.min(W - 180, Math.max(6, x + 12)) + 'px';
      tip.style.top = Math.min(H - 36, Math.max(6, y - 28)) + 'px';
      tip.hidden = false;
    } else { tip.hidden = true; }
  }
});

function endPointer(e) {
  const [x, y] = localXY(e);
  const g = gesture;
  pointers.delete(e.pointerId);
  try { if (map.hasPointerCapture(e.pointerId)) map.releasePointerCapture(e.pointerId); } catch (_) {}
  if (pointers.size === 0) {
    map.classList.remove('dragging');
    if (g && g.kind === 'drag' && !g.moved) pick(x, y, g.type);
    gesture = null;
  }
}
map.addEventListener('pointerup', endPointer);
map.addEventListener('pointercancel', endPointer);
map.addEventListener('pointerleave', () => { hover = -1; $('tooltip').hidden = true; schedule(); });
map.addEventListener('wheel', e => {
  e.preventDefault();
  const [x, y] = localXY(e);
  const delta = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? H : 1);
  $('tooltip').hidden = true; lastClick = null;
  zoomAt(view.zoom * Math.exp(-Math.max(-200, Math.min(200, delta)) * 0.0022), x, y);
}, { passive: false });
for (const ev of ['touchstart', 'touchmove']) {
  map.addEventListener(ev, e => { if (e.cancelable) e.preventDefault(); }, { passive: false });
}

$('zoomIn').addEventListener('click', () => zoomAt(view.zoom * 1.5));
$('zoomOut').addEventListener('click', () => zoomAt(view.zoom / 1.5));
$('reset').addEventListener('click', resetView);
$('menuReset').addEventListener('click', resetView);
$('closeDetails').addEventListener('click', closeDetails);
$('prevTrack').addEventListener('click', () => cycle(-1));
$('nextTrack').addEventListener('click', () => cycle(1));

// --- Activity list dialog ---
function renderList() {
  const q = $('search').value.trim().toLocaleLowerCase();
  const filter = $('sportFilter').value;
  const list = $('activityList'); list.replaceChildren();
  const matches = activities.filter(a => (!filter || a.sport === filter) && (!q || (a.name + ' ' + a.date + ' ' + fmtDate(a.date) + ' ' + sportLabel(a.sport)).toLocaleLowerCase().includes(q)));
  const frag = document.createDocumentFragment();
  for (const a of matches) {
    const li = document.createElement('li'), b = document.createElement('button');
    b.type = 'button'; b.dataset.index = String(a.i);
    if (a.i === selected) b.setAttribute('aria-current', 'true');
    const n = document.createElement('span'); n.className = 'li-name'; n.textContent = a.name;
    const d = document.createElement('span'); d.className = 'li-dist'; d.textContent = Number(a.km).toLocaleString('en-US', { maximumFractionDigits: 1 }) + ' km';
    const m = document.createElement('span'); m.className = 'li-meta'; m.textContent = fmtDate(a.date) + ' · ' + sportLabel(a.sport);
    b.append(n, d, m); li.append(b); frag.append(li);
  }
  if (!matches.length) { const li = document.createElement('li'); li.className = 'empty'; li.textContent = 'No matching activities.'; frag.append(li); }
  list.append(frag);
  $('listCount').textContent = matches.length + ' of ' + activities.length + ' activities';
}
function openList() {
  $('search').value = ''; $('sportFilter').value = ''; renderList();
  dialog.showModal();
}
for (const id of ['openList', 'menuList', 'panelList']) $(id).addEventListener('click', openList);
$('closeList').addEventListener('click', () => dialog.close());
$('search').addEventListener('input', renderList);
$('sportFilter').addEventListener('change', renderList);
$('activityList').addEventListener('click', e => {
  const b = e.target.closest('button[data-index]'); if (!b) return;
  dialog.close(); lastClick = null; cycleMode = 'all';
  selectActivity(Number(b.dataset.index));
});

function resizeCanvas() {
  const r = map.getBoundingClientRect();
  W = map.clientWidth || r.width; H = map.clientHeight || r.height;
  if (W < 4 || H < 4) return;
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
  schedule();
}
new ResizeObserver(resizeCanvas).observe(map);

// --- Overview & Year rendering ---
function buildOverview() {
  const yrs = [...manifest.years].reverse(); // newest first in grid
  const totKm = yrs.reduce((s, y) => s + y.km, 0);
  const totTracks = yrs.reduce((s, y) => s + y.gpsTracks, 0);
  const totActs = yrs.reduce((s, y) => s + y.activities, 0);
  const firstYr = manifest.years[0].year, lastYr = manifest.years[manifest.years.length - 1].year;
  $('yearSpanNote').textContent = firstYr + '–' + lastYr + ' · ' + yrs.length + ' years';
  $('taskClock').textContent = firstYr + '–' + lastYr;
  $('overviewTotals').textContent = yrs.length + ' years (' + firstYr + '–' + lastYr + ') · ' + fmtNum(totKm) + ' km · ' + fmtNum(totTracks) + ' GPS tracks · ' + fmtNum(totActs) + ' activities';

  const gYrs = manifest.gridYears;
  const gItems = manifest.years.filter(y => gYrs.includes(y.year));
  const gKm = gItems.reduce((s, y) => s + y.km, 0);
  const gTr = gItems.reduce((s, y) => s + y.gpsTracks, 0);
  $('posterDesc').textContent = '3×3 grid of ' + gYrs[0] + '–' + gYrs[gYrs.length - 1] + ' Paint medals (' + fmtNum(gKm) + ' km, ' + fmtNum(gTr) + ' GPS tracks). Available in 2160×2160 PNG and 1080×1350 for Instagram/X.';

  // Tabs & select
  const tabs = $('yearTabs'); tabs.replaceChildren();
  const sel = $('yearSelect');
  sel.innerHTML = '<option value="all">All years (' + yrs.length + ')</option>';
  for (const y of yrs) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'btn year-tab'; b.dataset.year = String(y.year);
    b.setAttribute('role', 'tab'); b.textContent = String(y.year);
    b.addEventListener('click', () => selectYear(y.year));
    tabs.append(b);
    const o = document.createElement('option');
    o.value = String(y.year); o.textContent = y.year + ' (' + y.gpsTracks + ' tracks · ' + fmtNum(y.km) + ' km)';
    sel.append(o);
  }

  // Overview medal grid
  const grid = $('medalGrid'); grid.replaceChildren();
  for (const y of yrs) {
    const card = document.createElement('button');
    card.type = 'button'; card.className = 'year-card'; card.dataset.openYear = String(y.year);
    card.innerHTML =
      '<div class="yc-bar"><span>' + y.year + '</span><span>' + y.gpsTracks + ' tracks</span></div>' +
      '<div class="yc-img-wrap"><img src="' + y.thumbImg + '" alt="' + y.year + ' Paint medal with ' + y.gpsTracks + ' GPS tracks" loading="lazy"></div>' +
      '<div class="yc-stats">' +
        '<div><b>' + fmtNum(y.km) + ' km</b><span>distance</span></div>' +
        '<div><b>' + fmtNum(y.hours) + ' h</b><span>moving</span></div>' +
        '<div><b>+' + fmtNum(y.elev) + ' m</b><span>climbed</span></div>' +
        '<div><b>' + y.activeDays + ' d</b><span>active days</span></div>' +
      '</div>';
    card.addEventListener('click', () => selectYear(y.year));
    grid.append(card);
  }
}

function updateActiveNav() {
  $('tabAll').classList.toggle('active', currentView === 'all');
  $('yearTabs').querySelectorAll('.year-tab').forEach(b => b.classList.toggle('active', Number(b.dataset.year) === currentView));
  $('yearSelect').value = currentView === 'all' ? 'all' : String(currentView);
  $('taskCurrent').textContent = currentView === 'all' ? 'All years' : ('medal-' + currentView + '.bmp');
}

function renderSummary(y) {
  $('summaryTitle').textContent = y.year + ' — Year summary';
  $('paintTitle').textContent = 'medal-' + y.year + '.bmp - Paint';
  $('btnDownloadMedal').href = y.medalImg;
  $('btnDownloadMedal').download = 'micmer-' + y.year + '-medal.png';
  $('menuDownloadMedal').href = y.medalImg;
  $('menuDownloadMedal').download = 'micmer-' + y.year + '-medal.png';

  const stats = [
    ['compass', fmtNum(y.km), 'km'],
    ['clock', fmtNum(y.hours), 'hours'],
    ['pulse', fmtNum(y.activities), 'activities'],
    ['mtn', fmtNum(y.elev), 'm climbed'],
    ['calendar', String(y.activeDays), 'active days']
  ];
  $('summaryStats').innerHTML = stats.map(([ic, v, l]) =>
    '<div class="stat-card"><img src="paint/' + ic + '.png" alt=""><div><div class="sv">' + v + '</div><div class="sl">' + l + '</div></div></div>'
  ).join('');

  $('summarySports').innerHTML = (y.topSports || []).map(s =>
    '<span><b>' + sportLabel(s.sport) + '</b> ' + fmtNum(s.km) + ' km (' + s.n + ')</span>'
  ).join('');

  const m = y.monthlyKm || [];
  const maxM = Math.max(1, ...m);
  $('summaryMonths').innerHTML = MONTHS.map((lbl, idx) => {
    const h = Math.max(2, Math.round(((m[idx] || 0) / maxM) * 24));
    return '<div class="mbar" title="' + lbl + ': ' + fmtNum(m[idx] || 0) + ' km"><i style="height:' + h + 'px"></i><b>' + lbl + '</b></div>';
  }).join('');
}

async function loadYearData(yr) {
  if (yearCache.has(yr)) return yearCache.get(yr);
  const y = yearByNum.get(yr);
  const r = await fetch(y.dataFile);
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const raw = await r.json();
  const proc = raw.activities.map(a => {
    const p = a.p, path = new Path2D();
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (let k = 0; k < p.length; k += 2) {
      if (k === 0) path.moveTo(p[k], p[k + 1]); else path.lineTo(p[k], p[k + 1]);
      if (p[k] < minX) minX = p[k]; if (p[k] > maxX) maxX = p[k];
      if (p[k + 1] < minY) minY = p[k + 1]; if (p[k + 1] > maxY) maxY = p[k + 1];
    }
    return { ...a, path, minX, minY, maxX, maxY };
  });
  yearCache.set(yr, proc);
  return proc;
}

function showOverview(pushHash = true) {
  closeDetails();
  currentView = 'all';
  $('overviewView').hidden = false;
  $('yearView').hidden = true;
  updateActiveNav();
  if (pushHash && location.hash !== '#all') history.replaceState(null, '', '#all');
}

async function selectYear(yr, pushHash = true) {
  yr = Number(yr);
  if (!yearByNum.has(yr)) return false;
  closeDetails();
  currentView = yr;
  const y = yearByNum.get(yr);
  $('overviewView').hidden = true;
  $('yearView').hidden = false;
  renderSummary(y);
  updateActiveNav();
  if (pushHash) history.replaceState(null, '', '#' + yr);

  $('loading').hidden = false;
  $('loading').textContent = 'Loading ' + yr + ' GPS tracks…';
  $('trackCount').textContent = y.gpsTracks + ' tracks';
  view.zoom = 1; view.x = 0; view.y = 0; hover = -1; lastClick = null;

  try {
    activities = await loadYearData(yr);
    if (currentView !== yr) return false;
    byId = new Map(activities.map(a => [a.i, a]));
    const sf = $('sportFilter');
    sf.innerHTML = '<option value="">All sports</option>';
    for (const s of [...new Set(activities.map(a => a.sport))].sort()) {
      const o = document.createElement('option'); o.value = s; o.textContent = sportLabel(s); sf.append(o);
    }
    $('loading').hidden = true;
    resizeCanvas();
    draw();
    return true;
  } catch (err) {
    $('loading').textContent = 'Could not load ' + yr + ' tracks.';
    console.error(err);
    return false;
  }
}

// --- Start menu ---
function closeStart() { if (startMenu) { startMenu.remove(); startMenu = null; } }
$('startBtn').addEventListener('click', e => {
  e.stopPropagation();
  if (startMenu) { closeStart(); return; }
  startMenu = document.createElement('div');
  startMenu.className = 'start-menu';
  const bAll = document.createElement('button');
  bAll.type = 'button'; bAll.textContent = '☷ All years overview';
  bAll.addEventListener('click', () => { closeStart(); showOverview(); });
  startMenu.append(bAll);
  for (const y of [...manifest.years].reverse()) {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = y.year + ' (' + y.gpsTracks + ' tracks)';
    b.addEventListener('click', () => { closeStart(); selectYear(y.year); });
    startMenu.append(b);
  }
  const a = document.createElement('a');
  a.href = '../'; a.textContent = '◀ 2026 Wrapped';
  startMenu.append(a);
  document.body.append(startMenu);
});
document.addEventListener('click', e => { if (startMenu && !startMenu.contains(e.target)) closeStart(); });
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    closeStart();
    if (dialog.open) dialog.close();
    else if (selected !== null) closeDetails();
  }
});

$('tabAll').addEventListener('click', () => showOverview());
$('btnBackOverview').addEventListener('click', () => showOverview());
$('closeYearBtn').addEventListener('click', () => showOverview());
$('yearSelect').addEventListener('change', e => {
  if (e.target.value === 'all') showOverview();
  else selectYear(Number(e.target.value));
});

// --- Boot ---
async function boot() {
  decoratePaint();
  const r = await fetch('data/years.json');
  manifest = await r.json();
  yearByNum = new Map(manifest.years.map(y => [y.year, y]));
  buildOverview();

  if (window.WordArt9) {
    try {
      await WordArt9.load();
      WordArt9.render($('siteTitle'), ['Years in motion'], 'arc', 'chrome');
      await WordArt9.ready();
      WordArt9.fit();
      window.addEventListener('resize', () => WordArt9.fit());
    } catch (_) {}
  }

  const params = new URLSearchParams(location.search);
  const hashYr = /^#(\d{4})$/.test(location.hash) ? Number(location.hash.slice(1)) : null;
  const qYr = params.has('year') ? Number(params.get('year')) : null;
  const initYr = qYr || hashYr;
  if (initYr && yearByNum.has(initYr)) {
    await selectYear(initYr, false);
  } else {
    showOverview(false);
  }

  window.yearsApp = {
    selectYear,
    showOverview,
    getState: () => ({
      view: currentView,
      years: manifest.years.map(y => y.year),
      count: activities.length,
      selected,
      zoom: view.zoom,
      x: view.x,
      y: view.y
    }),
    explore: {
      select: i => { lastClick = null; cycleMode = 'all'; return selectActivity(i); },
      close: closeDetails,
      reset: resetView,
      zoom: z => zoomAt(Number(z)),
      hitTest,
      getPoint: (i, point = 12) => {
        const a = byId.get(Number(i)); if (!a) return null;
        const k = Math.max(0, Math.min(a.p.length / 2 - 1, point)) * 2;
        const [x, y] = project(a.p[k], a.p[k + 1]), r = map.getBoundingClientRect();
        return { x: r.left + map.clientLeft + x, y: r.top + map.clientTop + y };
      }
    }
  };
  document.body.dataset.ready = '1';
}

boot();
})();
