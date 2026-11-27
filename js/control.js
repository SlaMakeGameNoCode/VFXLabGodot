/* VFX.LAB — control channel. Lets the local app server (app/server.mjs) drive this editor
   for the MCP tools: read the field spec, edit layers, render frames, import textures, bake for Godot.
   Commands arrive as server-sent events on /api/events; results go back with POST /api/reply. */
(function () {
'use strict';
if (location.protocol === 'file:') return;
const V = window.VFX, D = V.data, U = V.util, T = THREE;
const H = () => window.__hanabi;
const P = () => H().project;
const HDR = { 'Content-Type': 'application/json', 'X-VFXLab': '1' };

/* ───────── lookups ───────── */
function finder(listName, kind) {
  return ref => {
    const a = P()[listName];
    if (ref == null || ref === '') throw new Error(`missing ${kind} reference`);
    let x = a.find(o => o.id === ref);
    if (!x) {
      const m = a.filter(o => o.name === ref);
      if (m.length > 1) throw new Error(`${kind} name "${ref}" is used ${m.length} times; refer to it by id`);
      x = m[0];
    }
    if (!x) throw new Error(`no ${kind} "${ref}". Known: ${a.map(o => `${o.name} (${o.id})`).join(', ') || 'none'}`);
    return x;
  };
}
const findLayer = finder('layers', 'layer'), findPath = finder('paths', 'path'), findMedia = finder('media', 'media');
const uniqueName = base => { let n = base, i = 2; while (P().layers.some(l => l.name === n)) n = base + ' ' + i++; return n; };
const r3 = v => Math.round(v * 1000) / 1000;

/* ───────── value shorthands the AI may send ───────── */
function toCurve(v, key) {
  if (typeof v === 'string') { if (!D.CURVES[v]) throw new Error(`${key}: unknown curve preset "${v}". Presets: ${Object.keys(D.CURVES).join(', ')}`); return D.clone(D.CURVES[v]); }
  if (!Array.isArray(v) || !v.length) throw new Error(`${key}: a curve is a preset name, [[t,v],...] or [{t,v},...]`);
  if (typeof v[0] === 'number') { const r = []; for (let i = 0; i + 1 < v.length; i += 2) r.push({ t: v[i], v: v[i + 1] }); return r; }
  return v.map(p => Array.isArray(p) ? { t: p[0], v: p[1] } : { t: +p.t, v: +p.v }).sort((a, b) => a.t - b.t);
}
function toGrad(v, key) {
  if (!Array.isArray(v) || !v.length) throw new Error(`${key}: a gradient is ["#hex", ...], [[t,"#hex"], ...] or [{t,c}, ...]`);
  if (typeof v[0] === 'string') return D.gr(...v);
  return v.map(p => Array.isArray(p) ? { t: p[0], c: p[1] } : { t: +p.t, c: p.c }).sort((a, b) => a.t - b.t);
}
const CURVE_KEYS = ['alphaCurve', 'sizeCurve', 'visCurve'];
/* page errors since the last render, so the agent sees broken textures, shaders and so on */
const pageErrors = [];
window.addEventListener('error', e => { if (pageErrors.length < 20) pageErrors.push(String(e.message || e.target && e.target.src || 'error').slice(0, 200)); }, true);
window.addEventListener('unhandledrejection', e => { if (pageErrors.length < 20) pageErrors.push('promise: ' + String(e.reason && e.reason.message || e.reason).slice(0, 200)); });

/* ───────── schema ───────── */
const fnVal = v => typeof v === 'function' ? v() : v;
function fieldSpec(f) {
  if (f.t === 'chips') return null;
  const o = { key: f.k, label: f.label, kind: f.t };
  for (const k of ['min', 'max', 'step', 'lo', 'hi', 'vmax']) if (f[k] != null) o[k] = fnVal(f[k]);
  if (f.opts) o.options = fnVal(f.opts).map(x => Array.isArray(x) ? x[0] : x);
  if (f.names) o.names = Array.isArray(f.names) ? f.names : f.names.split('');
  if (f.hint) o.hint = f.hint;
  if (f.show) o.showWhen = f.show.toString().replace(/^\s*l\s*=>\s*/, '');
  return o;
}
function schemaFor(type) {
  const S = H().SCHEMA[type]; if (!S) throw new Error(`unknown layer type "${type}". Types: ${Object.keys(H().SCHEMA).join(', ')}`);
  return { type, defaults: D.DEFAULTS[type], groups: S.map(g => ({ title: g.title, showWhen: g.show ? g.show.toString().replace(/^\s*l\s*=>\s*/, '') : undefined, fields: g.fields.map(fieldSpec).filter(Boolean) })) };
}
function rangeIndex(type) {
  const idx = {};
  for (const g of H().SCHEMA[type] || []) for (const f of g.fields) if (f.k) idx[f.k] = f;
  return idx;
}

/* ───────── layer prop validation ───────── */
function applyProps(l, props, warn) {
  const def = D.DEFAULTS[l.type], idx = rangeIndex(l.type);
  for (const k of Object.keys(props || {})) {
    let v = props[k];
    if (k === 'id' || k === 'type') { warn.push(`${l.name}: "${k}" cannot be changed`); continue; }
    if (k !== 'name' && !(k in def)) { warn.push(`${l.name}: unknown field "${k}" for ${l.type} (ignored)`); continue; }
    if (CURVE_KEYS.includes(k)) v = toCurve(v, k);
    else if (k === 'grad' && l.type !== 'manga') v = toGrad(v, k);
    else if (k === 'pathId' && v != null) v = findPath(v).id;
    else if (k === 'mediaId' && v != null) v = findMedia(v).id;
    const d = def[k];
    if (Array.isArray(d) && !Array.isArray(v)) throw new Error(`${l.name}.${k} must be an array like ${JSON.stringify(d)}`);
    if (typeof d === 'number' && typeof v !== 'number') throw new Error(`${l.name}.${k} must be a number`);
    if (typeof d === 'boolean' && typeof v !== 'boolean') throw new Error(`${l.name}.${k} must be true or false`);
    const f = idx[k];
    if (f && f.opts && v != null) { const ok = fnVal(f.opts).map(x => Array.isArray(x) ? x[0] : x); if (!ok.includes(v)) throw new Error(`${l.name}.${k} must be one of ${ok.filter(x => x != null).join(', ')}`); }
    if (f && typeof v === 'number' && f.min != null) {
      const mn = fnVal(f.min), mx = fnVal(f.max);
      if (v < mn || v > mx) warn.push(`${l.name}.${k} = ${v} is outside the editor range ${mn}…${mx}`);
    }
    l[k] = D.clone(v);
  }
  if (l.start + l.dur > P().duration + 1e-6 && l.type !== 'occluder') warn.push(`${l.name} ends at ${r3(l.start + l.dur)} s, after the effect (${P().duration} s)`);
}

/* ───────── paths ───────── */
const PLANES = { ground: (a, r) => [Math.cos(a) * r, 0, Math.sin(a) * r], upright: (a, r) => [Math.cos(a) * r, Math.sin(a) * r, 0], side: (a, r) => [0, Math.sin(a) * r, Math.cos(a) * r] };
function pathPoints(o) {
  if (o.points) return o.points;
  if (o.template) { const t = D.TEMPLATES[o.template]; if (!t) throw new Error(`unknown path template "${o.template}". Templates: ${Object.keys(D.TEMPLATES).join(', ')}`); return t().points; }
  if (o.arc) {
    const a = o.arc, c = a.center || [0, 0, 0], r = a.radius || 1.5, from = (a.from ?? 0) * Math.PI / 180, to = (a.to ?? 360) * Math.PI / 180;
    const n = Math.max(3, a.segments || Math.ceil(Math.abs(to - from) / (Math.PI / 8)) + 1), pl = PLANES[a.plane || 'ground'];
    if (!pl) throw new Error('arc.plane must be ground, upright or side');
    const rx = a.scale ? a.scale[0] : 1, ry = a.scale ? a.scale[1] : 1;
    return Array.from({ length: n }, (_, i) => { const t = from + (to - from) * i / (n - 1), p = pl(t, 1); return [c[0] + p[0] * r * rx, c[1] + p[1] * r * (a.plane === 'ground' ? 1 : ry), c[2] + p[2] * r * (a.plane === 'ground' ? ry : 1)]; });
  }
  throw new Error('a path needs points, template or arc');
}

/* ───────── summaries ───────── */
function layerSummary(l) {
  const o = { id: l.id, name: l.name, type: l.type, start: l.start, dur: l.dur };
  if (!l.visible) o.hidden = true;
  if (l.pathId) { const p = P().paths.find(x => x.id === l.pathId); o.path = p ? p.name : '(missing ' + l.pathId + ')'; }
  if (l.mediaId) { const m = P().media.find(x => x.id === l.mediaId); o.media = m ? m.name : '(missing)'; }
  if (l.type === 'particles') Object.assign(o, { count: l.count, emit: l.emit, sprite: l.sprite, size: l.size });
  if (l.type === 'ribbon') Object.assign(o, { width: l.width, noise: l.noise, mode: l.mode });
  if (l.type === 'mesh') Object.assign(o, { prim: l.prim, size: l.size, noise: l.noise });
  if (l.type === 'screen') Object.assign(o, { flashAmt: l.flashAmt, shakeAmp: l.shakeAmp });
  if (l.type === 'media') Object.assign(o, { place: l.place });
  if (l.type === 'text') Object.assign(o, { text: l.text });
  if (l.type === 'manga') Object.assign(o, { mode: l.mode });
  if (l.grad && l.type !== 'manga') o.colors = l.grad.map(s => s.c);
  if ('intensity' in l) o.intensity = l.intensity;
  return o;
}
function info() {
  const p = P(), e = H().eng, c = e.cam;
  return {
    name: p.name, duration: p.duration, loop: p.loop !== false, bg: p.bg, exposure: p.exposure, bloom: p.bloom, look: p.look.name, figure: p.figure,
    camera: { theta: r3(c.theta), phi: r3(c.phi), dist: r3(c.dist), target: c.target.toArray().map(r3) },
    paths: p.paths.map(x => ({ id: x.id, name: x.name, closed: !!x.closed, points: x.points.length, first: x.points[0], last: x.points[x.points.length - 1] })),
    media: p.media.map(m => ({ id: m.id, name: m.name, kind: m.kind, w: m.w, h: m.h, loaded: !!e.media.get(m.id) })),
    layers: p.layers.map(layerSummary)
  };
}

/* ───────── camera ───────── */
const CAMS = { front: { theta: 0, phi: 1.45 }, 'top-down': { theta: 0, phi: .05 }, 'three-quarter': { theta: .5, phi: 1.1 }, side: { theta: Math.PI / 2, phi: 1.45 }, iso: { theta: Math.PI / 4, phi: .955 } };
function setCamera(o) {
  const p = P(), cam = Object.assign({}, p.cam || { theta: .45, phi: 1.22, dist: 9, target: [0, 1.3, 0] });
  if (o.preset) { if (!CAMS[o.preset]) throw new Error(`camera preset must be one of ${Object.keys(CAMS).join(', ')}`); Object.assign(cam, CAMS[o.preset]); }
  for (const k of ['theta', 'phi', 'dist', 'target']) if (o[k] != null) cam[k] = o[k];
  cam.phi = U.clamp(cam.phi, .02, Math.PI - .02);
  p.cam = cam; H().applyCam(cam);
}
function withCamera(mode, fn) {
  const c = H().eng.cam, save = { theta: c.theta, phi: c.phi, dist: c.dist, target: c.target.toArray() };
  if (mode !== 'view' && P().cam) H().applyCam(P().cam);
  try { return fn(); } finally { H().applyCam(save); }
}

/* ───────── edit operations (one undo step per call) ───────── */
const OPS = {
  add_layer(o, w) {
    const type = o.type; if (!D.DEFAULTS[type]) throw new Error(`unknown layer type "${type}"`);
    const l = D.makeLayer(type, {}); l.name = uniqueName((o.props && o.props.name) || D.TYPE_NAMES[type]);
    const props = Object.assign({}, o.props); delete props.name;
    applyProps(l, props, w);
    const a = P().layers; let i = a.length;
    if (o.before) i = a.indexOf(findLayer(o.before)); else if (o.after) i = a.indexOf(findLayer(o.after)) + 1; else if (typeof o.index === 'number') i = U.clamp(o.index, 0, a.length);
    a.splice(i, 0, l); H().eng.syncLayer(l);
    return { id: l.id, name: l.name };
  },
  set_layer(o, w) { const l = findLayer(o.layer); applyProps(l, o.props, w); H().eng.syncLayer(l); return { id: l.id, name: l.name }; },
  remove_layer(o) { const l = findLayer(o.layer), a = P().layers; a.splice(a.indexOf(l), 1); H().eng.removeLayer(l.id); return { removed: l.name }; },
  duplicate_layer(o, w) {
    const s = findLayer(o.layer), l = D.clone(s); l.id = D.newId('L'); l.name = uniqueName((o.props && o.props.name) || s.name + ' copy');
    const props = Object.assign({}, o.props); delete props.name; applyProps(l, props, w);
    const a = P().layers; a.splice(a.indexOf(s) + 1, 0, l); H().eng.syncLayer(l); return { id: l.id, name: l.name };
  },
  move_layer(o) {
    const l = findLayer(o.layer), a = P().layers; a.splice(a.indexOf(l), 1);
    let i = a.length; if (o.before) i = a.indexOf(findLayer(o.before)); else if (o.after) i = a.indexOf(findLayer(o.after)) + 1; else if (typeof o.index === 'number') i = U.clamp(o.index, 0, a.length);
    a.splice(i, 0, l); return { id: l.id, index: i };
  },
  add_path(o) {
    const p = D.makePath(o.name || 'Path', pathPoints(o), { closed: !!o.closed });
    p.color = o.color || D.PATH_COLORS[P().paths.length % D.PATH_COLORS.length];
    P().paths.push(p); H().eng.syncPath(p); return { id: p.id, name: p.name, points: p.points.length };
  },
  set_path(o) {
    const p = findPath(o.path);
    if (o.points || o.template || o.arc) p.points = pathPoints(o).map(q => q.map(r3));
    if (o.closed != null) p.closed = !!o.closed; if (o.name) p.name = o.name; if (o.color) p.color = o.color;
    H().eng.syncPath(p); return { id: p.id, name: p.name };
  },
  remove_path(o) {
    const p = findPath(o.path), a = P().paths; a.splice(a.indexOf(p), 1); H().eng.removePath(p.id);
    P().layers.forEach(l => { if (l.pathId === p.id) { l.pathId = null; H().eng.syncLayer(l); } }); return { removed: p.name };
  },
  set_project(o, w) {
    const p = P();
    for (const k of ['name', 'loop', 'bg', 'exposure', 'figure']) if (o[k] != null) p[k] = o[k];
    if (o.duration != null) p.duration = U.clamp(+o.duration, .2, 30);
    if (o.bloom) Object.assign(p.bloom, o.bloom);
    if (o.figure != null) H().eng.view.dummy = !!o.figure;
    p.layers.forEach(l => { if (l.type !== 'occluder' && l.start + l.dur > p.duration + 1e-6) w.push(`${l.name} ends at ${r3(l.start + l.dur)} s, after the effect`); });
    return { name: p.name, duration: p.duration };
  },
  set_camera(o) { setCamera(o); return { camera: P().cam }; },
  set_look(o) {
    if (o.name) { const k = D.LOOKS.find(x => x.name === o.name); if (!k) throw new Error(`unknown look "${o.name}". Looks: ${D.LOOKS.map(x => x.name).join(', ')}`); P().look = Object.assign(D.clone(k.look), { gradeAll: P().look.gradeAll }); P().bloom = { strength: k.bloom[0], radius: k.bloom[1], threshold: k.bloom[2] }; }
    if (o.props) Object.assign(P().look, o.props);
    return { look: P().look.name };
  },
  recolor(o) { const pal = D.PALETTES.find(x => x.name === o.palette); if (!pal) throw new Error(`unknown palette. Palettes: ${D.PALETTES.map(x => x.name).join(', ')}`); H().recolor(pal); return { palette: pal.name }; },
  remove_media(o) { const m = findMedia(o.media); H().removeMedia(m); return { removed: m.name }; }
};

function edit({ ops }) {
  if (!Array.isArray(ops) || !ops.length) throw new Error('ops must be a non-empty array');
  const before = JSON.stringify(P()), warnings = [], results = [];
  try {
    ops.forEach((o, i) => {
      const fn = OPS[o.op]; if (!fn) throw new Error(`op #${i}: unknown op "${o.op}". Ops: ${Object.keys(OPS).join(', ')}`);
      try { results.push(fn(o, warnings)); } catch (e) { throw new Error(`op #${i} (${o.op}): ${e.message}`); }
    });
  } catch (e) {
    H().loadProject(JSON.parse(before)); // roll back the whole batch
    throw new Error(e.message + ' — nothing was changed');
  }
  H().eng.reorder(); H().commit(); H().renderAll();
  const q = s => document.querySelector(s);
  if (q('#projName')) q('#projName').value = P().name;
  if (q('#durIn')) q('#durIn').value = r3(P().duration);
  H().toast(`AI edit: ${ops.length} change${ops.length > 1 ? 's' : ''} (Ctrl+Z to undo)`);
  return { results, warnings, layers: P().layers.length };
}

/* images load asynchronously: wait for them, or the first frames draw a white placeholder */
async function mediaReady(timeout = 8000) {
  const t0 = performance.now();
  for (;;) {
    const miss = P().media.filter(m => !H().eng.media.get(m.id));
    if (!miss.length) return [];
    if (performance.now() - t0 > timeout) return miss.map(m => m.name);
    await new Promise(r => setTimeout(r, 40));
  }
}

/* ───────── rendering ───────── */
const glCanvas = () => document.querySelector('#gl');
function withView(o, fn) {
  const e = H().eng, v = Object.assign({}, e.view);
  e.view.grid = false; e.view.paths = false; e.view.dummy = o.figure != null ? !!o.figure : !!P().figure;
  if (o.bloom === false) e.view.bloom = false;
  try { return fn(e); } finally { Object.assign(e.view, v); H().onResize(); }
}
function label(ctx, text, x, y) { ctx.font = '600 15px system-ui, sans-serif'; ctx.lineWidth = 4; ctx.strokeStyle = '#000'; ctx.strokeText(text, x, y); ctx.fillStyle = '#fff'; ctx.fillText(text, x, y); }

async function render(o) {
  const missing = await mediaReady();
  const p = P(), W = o.width || 960, Hh = o.height || 540, clean = o.clean !== false;
  const times = o.times && o.times.length ? o.times : Array.from({ length: o.count || 9 }, (_, i) => r3((i + .5) / (o.count || 9) * p.duration));
  const cols = o.cols || Math.min(times.length, times.length <= 4 ? 2 : 3), rows = Math.ceil(times.length / cols);
  const tw = Math.min(o.thumb || 480, W), th = Math.round(tw * Hh / W);
  const sheet = document.createElement('canvas'); sheet.width = cols * tw + (cols + 1) * 4; sheet.height = rows * th + (rows + 1) * 4;
  const sc = sheet.getContext('2d'); sc.fillStyle = '#222'; sc.fillRect(0, 0, sheet.width, sheet.height);
  const frames = [], stats = [], sm = document.createElement('canvas'); sm.width = 96; sm.height = Math.max(8, Math.round(96 * Hh / W));
  const smc = sm.getContext('2d', { willReadFrequently: true });
  withCamera(o.camera, () => withView(o, e => {
    e.resize(W, Hh, 1);
    times.forEach((t, i) => {
      e.render(t, { clean });
      smc.clearRect(0, 0, sm.width, sm.height); smc.drawImage(glCanvas(), 0, 0, sm.width, sm.height);
      const d = smc.getImageData(0, 0, sm.width, sm.height).data; let lit = 0, white = 0; const n = d.length / 4;
      for (let k = 0; k < d.length; k += 4) { const mx = Math.max(d[k], d[k + 1], d[k + 2]), mn = Math.min(d[k], d[k + 1], d[k + 2]); if (mx > 12) lit++; if (mn > 235) white++; }
      stats.push({ t: +(+t).toFixed(3), lit: +(lit / n).toFixed(3), white: +(white / n).toFixed(3) });
      if (o.frames !== false) frames.push(glCanvas().toDataURL('image/png'));
      const x = 4 + (i % cols) * (tw + 4), y = 4 + Math.floor(i / cols) * (th + 4);
      sc.drawImage(glCanvas(), x, y, tw, th); if (o.labels !== false) label(sc, `t=${(+t).toFixed(2)}s`, x + 8, y + 20);
    });
  }));
  return { times, width: W, height: Hh, frames, sheet: sheet.toDataURL('image/jpeg', .86), sheetCols: cols, stats, errors: pageErrors.splice(0).concat(missing.length ? ['textures not loaded: ' + missing.join(', ')] : []) };
}

/* bake the timeline into a cropped flipbook with real alpha, for game engines */
async function bake(o) {
  const missingTex = await mediaReady();
  if (missingTex.length) throw new Error('textures not loaded: ' + missingTex.join(', '));
  const p = P(), fps = o.fps || 30, W = o.width || 1280, Hh = o.height || 720, maxCell = o.max_cell || 256, pad = o.pad ?? 6;
  const dual = o.alpha === 'dual', loop = o.loop != null ? !!o.loop : p.loop !== false, thr = 4;
  let n = loop ? Math.max(1, Math.round(p.duration * fps)) : Math.floor(p.duration * fps + 1e-6) + 1;
  const times = Array.from({ length: n }, (_, i) => loop ? i * p.duration / n : Math.min(i / fps, p.duration));
  const anchor = new T.Vector3(...(o.anchor || [0, 0, 0]));
  const full = document.createElement('canvas'); full.width = W; full.height = Hh; const fc = full.getContext('2d', { willReadFrequently: true });
  let x0 = W, y0 = Hh, x1 = -1, y1 = -1; const filled = [];
  let ax = 0, ay = 0, ppu = 0;
  const out = withCamera(o.camera, () => withView(Object.assign({ figure: false }, o), e => {
    e.resize(W, Hh, 1);
    const scan = (clear, test) => times.map((t, fi) => {
      e.render(t, { clean: true, clear }); fc.clearRect(0, 0, W, Hh); fc.drawImage(glCanvas(), 0, 0);
      const d = fc.getImageData(0, 0, W, Hh).data; let any = false;
      for (let y = 0; y < Hh; y++) for (let x = 0; x < W; x++) {
        const k = (y * W + x) * 4; if (!test(d[k], d[k + 1], d[k + 2])) continue;
        any = true; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      }
      return any;
    });
    const fb = scan(null, (r, g, b) => r > thr || g > thr || b > thr);
    if (dual) { const bloom = e.view.bloom; e.view.bloom = false; const fw = scan('#ffffff', (r, g, b) => r < 255 - thr || g < 255 - thr || b < 255 - thr); e.view.bloom = bloom; fb.forEach((v, i) => filled.push(v || fw[i])); }
    else filled.push(...fb);
    if (x1 < 0) throw new Error('every frame is empty from this camera; check the camera and layer timing');
    // anchor and scale, measured from the same camera
    e.render(times[0], { clean: true });
    const a = e.projectPoint(anchor, {}), right = new T.Vector3().setFromMatrixColumn(e.camera.matrixWorld, 0), b = e.projectPoint(anchor.clone().add(right), {});
    ax = a.x; ay = a.y; ppu = Math.hypot(b.x - a.x, b.y - a.y);
    // trim trailing empty frames of one-shot effects
    let last = filled.length - 1; if (!loop && o.trim !== false) while (last > 0 && !filled[last]) last--;
    const keep = times.slice(0, last + 1);
    const cx = Math.max(0, x0 - pad), cy = Math.max(0, y0 - pad), cw = Math.min(W, x1 + pad + 1) - cx, ch = Math.min(Hh, y1 + pad + 1) - cy;
    const s = Math.min(1, maxCell / Math.max(cw, ch)), cellW = Math.max(1, Math.round(cw * s)), cellH = Math.max(1, Math.round(ch * s));
    const cols = Math.max(1, Math.ceil(Math.sqrt(keep.length * cellH / cellW))), rows = Math.ceil(keep.length / cols);
    const sheet = document.createElement('canvas'); sheet.width = cols * cellW; sheet.height = rows * cellH;
    const shc = sheet.getContext('2d'), cb = document.createElement('canvas'), cwc = document.createElement('canvas');
    cb.width = cwc.width = cellW; cb.height = cwc.height = cellH;
    const cbx = cb.getContext('2d', { willReadFrequently: true }), cwx = cwc.getContext('2d', { willReadFrequently: true });
    cbx.imageSmoothingQuality = cwx.imageSmoothingQuality = 'high';
    keep.forEach((t, i) => {
      e.render(t, { clean: true }); cbx.clearRect(0, 0, cellW, cellH); cbx.drawImage(glCanvas(), cx, cy, cw, ch, 0, 0, cellW, cellH);
      const B = cbx.getImageData(0, 0, cellW, cellH), bd = B.data; let wd = null;
      if (dual) { const bloom = e.view.bloom; e.view.bloom = false; e.render(t, { clean: true, clear: '#ffffff' }); e.view.bloom = bloom; cwx.clearRect(0, 0, cellW, cellH); cwx.drawImage(glCanvas(), cx, cy, cw, ch, 0, 0, cellW, cellH); wd = cwx.getImageData(0, 0, cellW, cellH).data; }
      for (let k = 0; k < bd.length; k += 4) {
        const r = bd[k], g = bd[k + 1], bl = bd[k + 2], mx = Math.max(r, g, bl);
        let a = mx / 255;
        if (wd) a = Math.max(a, 1 - Math.min(wd[k] - r, wd[k + 1] - g, wd[k + 2] - bl) / 255);
        a = U.clamp(a, 0, 1);
        if (a < 1 / 255) { bd[k] = bd[k + 1] = bd[k + 2] = bd[k + 3] = 0; continue; }
        bd[k] = Math.min(255, r / a); bd[k + 1] = Math.min(255, g / a); bd[k + 2] = Math.min(255, bl / a); bd[k + 3] = Math.round(a * 255);
      }
      shc.putImageData(B, (i % cols) * cellW, Math.floor(i / cols) * cellH);
    });
    // preview on a mid-grey checker so the alpha can be judged
    const pk = Math.min(1, 1024 / Math.max(sheet.width, sheet.height)), pv = document.createElement('canvas');
    pv.width = Math.round(sheet.width * pk); pv.height = Math.round(sheet.height * pk);
    const px = pv.getContext('2d');
    for (let y = 0; y < pv.height; y += 16) for (let x = 0; x < pv.width; x += 16) { px.fillStyle = ((x + y) / 16) % 2 ? '#3a3a3a' : '#4a4a4a'; px.fillRect(x, y, 16, 16); }
    px.drawImage(sheet, 0, 0, pv.width, pv.height);
    const acx = (ax - cx) * s, acy = (ay - cy) * s;
    return {
      sheet: sheet.toDataURL('image/png'), preview: pv.toDataURL('image/jpeg', .85),
      frames: keep.length, cols, rows, cellW, cellH, fps, loop, duration: r3(keep.length / fps),
      offset: [r3(cellW / 2 - acx), r3(cellH / 2 - acy)], pxPerUnit: r3(ppu * s), scale: r3(s),
      crop: [cx, cy, cw, ch], render: [W, Hh], alpha: dual ? 'dual' : 'luma',
      events: p.layers.filter(l => l.type === 'screen' && l.visible).map(l => ({ name: l.name, t: l.start, dur: l.dur, shake: l.shakeAmp, freq: l.shakeFreq, flash: l.flashColor, flashAmt: l.flashAmt }))
    };
  }));
  return out;
}

/* ───────── media ───────── */
async function importTexture(o) {
  const blob = await (await fetch(o.dataURL)).blob();
  const file = new File([blob], o.name || 'texture.png', { type: o.mime || blob.type });
  const added = await H().importMedia([file], true);
  if (!added || !added.length) throw new Error('the editor could not read that file (use PNG, JPG, WebP, MP4 or WebM)');
  const m = added[0], warnings = [];
  if (o.apply) {
    const l = findLayer(o.apply.layer), as = o.apply.as || (l.type === 'particles' ? 'sprite' : 'pattern');
    if (as === 'sprite') {
      if (l.type !== 'particles') throw new Error('as "sprite" needs a particles layer');
      l.sprite = 'image'; l.mediaId = m.id;
      if (o.apply.cols) l.flipCols = o.apply.cols; if (o.apply.rows) l.flipRows = o.apply.rows; if (o.apply.fps != null) l.flipFps = o.apply.fps;
      if (o.apply.blackIsClear != null) l.texLuma = !!o.apply.blackIsClear; if (o.apply.useColors != null) l.texColor = !!o.apply.useColors;
    } else if (as === 'pattern') {
      if (l.type !== 'ribbon' && l.type !== 'mesh') throw new Error('as "pattern" needs a ribbon or mesh layer');
      l.noise = 'image'; l.mediaId = m.id; l.cut = Math.min(l.cut, .1);
      if (o.apply.useColors != null) l.texColor = !!o.apply.useColors;
    } else throw new Error('apply.as must be sprite or pattern');
    H().eng.syncLayer(l); H().commit(); H().renderAll();
  }
  if (m.w > 1024 || m.h > 1024) warnings.push(`the image is ${m.w}×${m.h}; saved effect files keep it at most 1024 px on its long side`);
  return { id: m.id, name: m.name, kind: m.kind, w: m.w, h: m.h, applied: o.apply ? o.apply.layer : null, warnings };
}

/* ───────── saved effects (effects/*.json, served by the app) ───────── */
async function loadSaved() {
  try {
    const r = await fetch('/api/effects', { headers: HDR }); if (!r.ok) return [];
    const list = await r.json();
    for (let i = D.PRESETS.length - 1; i >= 0; i--) if (D.PRESETS[i].saved) D.PRESETS.splice(i, 1);
    list.slice().reverse().forEach(x => D.PRESETS.unshift({
      name: x.name, saved: x.file, swatch: x.swatch || ['#222', '#888', '#fff'],
      build: () => D.clone(x.project)
    }));
    if (H()) H().renderLib();
    return list.map(x => x.name);
  } catch (e) { return []; }
}

/* ───────── command table ───────── */
const CMDS = {
  ping: () => ({ ok: true, title: document.title }),
  reload() { setTimeout(() => location.reload(), 60); return { reloading: true }; },
  info,
  get(o) { if (o.layer) return D.clone(findLayer(o.layer)); if (o.path) return D.clone(findPath(o.path)); return o.full ? H().snapshot() : info(); },
  schema(o) {
    if (o.type) return schemaFor(o.type);
    return {
      layerTypes: Object.keys(H().SCHEMA), sprites: V.SPRITES, patterns: V.NOISE_TYPES, curvePresets: D.CURVES, pathTemplates: Object.keys(D.TEMPLATES),
      looks: D.LOOKS.map(k => k.name), palettes: D.PALETTES.map(k => k.name), surfaceStyles: D.STYLES, fonts: D.FONTS, cameraPresets: CAMS,
      eases: ['linear', 'in', 'out', 'inOut', 'cubicIn', 'cubicOut', 'expoIn', 'expoOut', 'backOut'],
      project: { duration: '0.2…30 s', loop: 'bool', bg: '#hex', exposure: 'number', bloom: '{strength, radius, threshold}', figure: 'bool: show the 1.75-unit mannequin' }
    };
  },
  presets: () => D.PRESETS.map((x, i) => ({ index: i, name: x.name, group: x.group || (x.saved ? 'saved' : 'starter'), saved: x.saved || false, note: x.note || undefined })),
  async load(o) {
    let proj;
    if (o.project) proj = o.project;
    else { const x = typeof o.index === 'number' ? D.PRESETS[o.index] : D.PRESETS.find(k => k.name === o.name && (!o.group || k.group === o.group)); if (!x) throw new Error(`no effect named "${o.name}"`); proj = await x.build(); }
    if (!proj || !Array.isArray(proj.layers)) throw new Error('not a VFX.LAB effect');
    H().loadProject(proj); await mediaReady(); return info();
  },
  new(o) {
    const proj = D.baseProject(o.name || 'New effect', U.clamp(o.duration || 1.2, .2, 30), o.camera);
    if (o.bg) proj.bg = o.bg; if (o.loop != null) proj.loop = !!o.loop; if (o.figure != null) proj.figure = !!o.figure;
    H().loadProject(proj); if (o.camera && o.camera.preset) setCamera(o.camera);
    H().commit(); return info();
  },
  edit,
  render,
  bake,
  import: importTexture,
  snapshot: () => H().snapshot(),
  reload_saved: loadSaved,
  seek(o) { H().seek(o.time || 0); if (o.play) H().play(true); return { time: H().time }; },
  select(o) { const l = findLayer(o.layer); H().select('layer', l.id); return { selected: l.name }; },
  toast(o) { H().toast(String(o.text || '')); return {}; }
};

/* ───────── connection ───────── */
let es = null;
async function connect() {
  try { const r = await fetch('/api/status', { headers: HDR }); if (!r.ok) return; } catch (e) { return; }  // plain static server: no control channel
  es = new EventSource('/api/events');
  es.addEventListener('cmd', async ev => {
    const m = JSON.parse(ev.data); let reply;
    try { const fn = CMDS[m.cmd]; if (!fn) throw new Error('unknown command ' + m.cmd); reply = { id: m.id, ok: true, result: await fn(m.args || {}) }; }
    catch (e) { reply = { id: m.id, ok: false, error: String((e && e.message) || e) }; }
    try { await fetch('/api/reply', { method: 'POST', headers: HDR, body: JSON.stringify(reply) }); }
    catch (e) { console.error('VFX.LAB control: could not send reply', e); }
  });
  es.addEventListener('open', () => document.body.classList.add('ctl-on'));
  es.addEventListener('error', () => document.body.classList.remove('ctl-on'));
  loadSaved();
}
function boot() { if (window.__hanabi) connect(); else setTimeout(boot, 100); }
boot();
window.__vfxctl = { CMDS, OPS };
})();
