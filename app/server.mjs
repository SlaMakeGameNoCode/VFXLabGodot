// VFX.LAB app server: serves the editor, keeps a control channel to the open editor windows
// and carries out the MCP tools (app/tools.mjs). No dependencies beyond Node 18+.
//   node app/server.mjs            (port 8137, or VFXLAB_PORT)
import http from 'node:http';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { execFile } from 'node:child_process';
import { TOOLS, VERSION } from './tools.mjs';
import { sceneText, snake, VERIFY_GD } from './godot.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = +process.env.VFXLAB_PORT || 8137;
const HOME = os.homedir();
const DATA = process.env.VFXLAB_DATA || path.join(HOME, '.vfx-lab');
const EFFECTS = path.join(ROOT, 'effects');
const GUIDE = path.join(ROOT, 'rules', 'vfx-rules.md');
const split = v => v.split(':').filter(Boolean);
const WRITE_ROOTS = split(process.env.VFXLAB_WRITE_ROOTS || HOME);
const READ_ROOTS = split(process.env.VFXLAB_READ_ROOTS || [HOME, os.tmpdir()].join(':'));
const GODOT = process.env.VFXLAB_GODOT || 'godot';
const FFMPEG = process.env.VFXLAB_FFMPEG || 'ffmpeg';

/* ───────── paths ───────── */
function realish(p) {  // realpath of the nearest existing ancestor, plus the rest
  let cur = path.resolve(p), rest = [];
  for (;;) {
    try { return path.join(fs.realpathSync(cur), ...rest); }
    catch (e) { const up = path.dirname(cur); if (up === cur) return path.resolve(p); rest.unshift(path.basename(cur)); cur = up; }
  }
}
function inside(p, roots) { const r = realish(p); return roots.some(root => { const rr = realish(root); return r === rr || r.startsWith(rr + path.sep); }); }
function checkWrite(p) { if (!path.isAbsolute(p)) throw new Error(`${p}: use an absolute path`); if (!inside(p, WRITE_ROOTS)) throw new Error(`${p} is outside the folders VFX.LAB may write to (${WRITE_ROOTS.join(', ')}). Set VFXLAB_WRITE_ROOTS to change that.`); return p; }
function checkRead(p) { if (!path.isAbsolute(p)) throw new Error(`${p}: use an absolute path`); if (!inside(p, READ_ROOTS)) throw new Error(`${p} is outside the folders VFX.LAB may read (${READ_ROOTS.join(', ')}).`); return p; }
const stamp = () => new Date().toISOString().replace(/[:T]/g, '-').slice(0, 19);
const b64 = dataURL => Buffer.from(String(dataURL).split(',')[1] || '', 'base64');
const run = (cmd, args, opts = {}) => new Promise(res => execFile(cmd, args, Object.assign({ maxBuffer: 64 << 20 }, opts), (err, stdout, stderr) => res({ code: err ? (err.code ?? 1) : 0, stdout: String(stdout), stderr: String(stderr), err })));

/* ───────── editor clients (server-sent events) ───────── */
const clients = new Map(); let clientSeq = 0, cmdSeq = 0;
const pending = new Map();
// VFXLAB_PREFER: regex on the editor's user agent (e.g. "Headless"); matching editors win over the others.
const PREFER = process.env.VFXLAB_PREFER ? new RegExp(process.env.VFXLAB_PREFER) : null;
function latestClient() { let c = null, pc = null; for (const v of clients.values()) { if (!c || v.seq > c.seq) c = v; if (PREFER && PREFER.test(v.ua) && (!pc || v.seq > pc.seq)) pc = v; } return pc || c; }
function toPage(cmd, args = {}, timeout = 120000) {
  const c = latestClient();
  if (!c) { const e = new Error('No VFX.LAB editor window is open. Open it with the vfx-lab command (or vfx-lab --headless).'); e.code = 'NO_EDITOR'; return Promise.reject(e); }
  const id = ++cmdSeq;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { pending.delete(id); reject(new Error(`the editor did not answer "${cmd}" within ${timeout / 1000} s`)); }, timeout);
    pending.set(id, { resolve, reject, timer, client: c.seq });
    c.res.write(`event: cmd\ndata: ${JSON.stringify({ id, cmd, args })}\n\n`);
  });
}

/* ───────── tools ───────── */
const text = o => { if (typeof o === 'string') return { type: 'text', text: o }; const s = JSON.stringify(o, null, 1); return { type: 'text', text: s.length > 2500 ? JSON.stringify(o) : s }; };
const image = (dataURL) => { const m = /^data:([^;]+);base64,(.*)$/.exec(dataURL); return { type: 'image', mimeType: m[1], data: m[2] }; };
const MIME = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.mp4': 'video/mp4', '.webm': 'video/webm' };

function findGodotRoot(dir) { let d = path.resolve(dir); for (;;) { if (fs.existsSync(path.join(d, 'project.godot'))) return d; const up = path.dirname(d); if (up === d) return null; d = up; } }

const IMPL = {
  async status() {
    const out = { app: 'VFX.LAB', version: VERSION, url: `http://127.0.0.1:${PORT}/`, root: ROOT, editors: clients.size, data: DATA };
    if (clients.size) { try { const i = await toPage('info', {}, 5000); out.effect = { name: i.name, duration: i.duration, layers: i.layers.length }; } catch (e) { out.editorError = e.message; } }
    return [text(out)];
  },
  async get_guide({ section }) {
    const md = await fsp.readFile(GUIDE, 'utf8');
    if (!section) return [text(md)];
    const parts = md.split(/\n(?=## )/), hit = parts.filter(p => p.split('\n')[0].toLowerCase().includes(section.toLowerCase()));
    return [text(hit.length ? hit.join('\n') : `No heading contains "${section}". Headings:\n` + parts.map(p => p.split('\n')[0]).join('\n'))];
  },
  async get_schema(a) { return [text(await toPage('schema', a))]; },
  async list_effects() { return [text(await toPage('presets'))]; },
  async open_effect({ name, group, path: p }) {
    if (p) { const proj = JSON.parse(await fsp.readFile(checkRead(p), 'utf8')); return [text(await toPage('load', { project: proj }))]; }
    if (!name) throw new Error('pass name or path');
    return [text(await toPage('load', { name, group }))];
  },
  async new_effect(a) { return [text(await toPage('new', a))]; },
  async get_effect(a) { return [text(await toPage('get', a))]; },
  async edit(a) { return [text(await toPage('edit', a))]; },
  async render(a) {
    const r = await toPage('render', a);
    const info = await toPage('info');
    const dir = a.out_dir ? checkWrite(a.out_dir) : path.join(DATA, 'renders', snake(info.name), stamp());
    await fsp.mkdir(dir, { recursive: true });
    const files = [];
    if (a.save_frames !== false) for (let i = 0; i < r.frames.length; i++) { const f = path.join(dir, `t-${(+r.times[i]).toFixed(2)}.png`); await fsp.writeFile(f, b64(r.frames[i])); files.push(f); }
    const sheet = path.join(dir, 'contact.jpg'); await fsp.writeFile(sheet, b64(r.sheet));
    return [text(Object.assign({ effect: info.name, times: r.times, size: [r.width, r.height], contactSheet: sheet, frames: files, coverage: r.stats.map(s => `${s.t}s lit ${Math.round(s.lit * 100)}%${s.white > .08 ? ' blown-out ' + Math.round(s.white * 100) + '%' : ''}`) }, r.errors && r.errors.length ? { pageErrors: r.errors } : {})), image(r.sheet)];
  },
  async import_texture(a) {
    const p = checkRead(a.path), ext = path.extname(p).toLowerCase(), mime = MIME[ext];
    if (!mime) throw new Error(`${ext || 'this file'} is not supported. Use PNG, JPG, WebP, GIF, MP4 or WebM.`);
    const st = await fsp.stat(p); if (st.size > 64 << 20) throw new Error('file is larger than 64 MB');
    const dataURL = `data:${mime};base64,` + (await fsp.readFile(p)).toString('base64');
    return [text(await toPage('import', { dataURL, mime, name: a.name || path.basename(p), apply: a.apply }, 60000))];
  },
  async save_effect({ name }) {
    const snap = await toPage('snapshot');
    if (name) snap.name = name;
    const file = path.join(EFFECTS, snake(snap.name) + '.json');
    await fsp.mkdir(EFFECTS, { recursive: true });
    const existed = fs.existsSync(file);
    await fsp.writeFile(file, JSON.stringify(snap, null, 1));
    await toPage('reload_saved').catch(() => {});
    return [text({ saved: file, name: snap.name, replaced: existed })];
  },
  async export_godot(a) {
    let out, proj;
    const info = await toPage('info');
    const name = snake(a.name || info.name);
    if (a.out_dir) { out = checkWrite(a.out_dir); proj = findGodotRoot(out); if (!proj) throw new Error(`no project.godot above ${out}`); }
    else if (a.godot_project) {
      proj = path.resolve(a.godot_project);
      if (!fs.existsSync(path.join(proj, 'project.godot'))) throw new Error(`${proj} has no project.godot`);
      out = checkWrite(path.join(proj, a.folder || path.join('vfx', name)));
    } else throw new Error('pass godot_project (folder with project.godot) or out_dir');
    const mode = a.mode === '3d' ? '3d' : '2d', alpha = a.alpha === 'dual' ? 'dual' : 'luma';
    const blend = mode === '3d' ? 'mix' : (a.blend || (alpha === 'dual' ? 'mix' : 'add'));
    const meta = await toPage('bake', { fps: a.fps, width: a.width, height: a.height, max_cell: a.max_cell, anchor: a.anchor, alpha, loop: a.loop, trim: a.trim, camera: a.camera }, 300000);
    const snap = await toPage('snapshot');
    await fsp.mkdir(out, { recursive: true });
    const rel = path.relative(proj, out).split(path.sep).join('/');
    const res = f => 'res://' + (rel ? rel + '/' : '') + f;
    const pngF = path.join(out, name + '.png'), tscnF = path.join(out, name + '.tscn'), srcF = path.join(out, name + '.vfxlab.json');
    const replaced = [pngF, tscnF].filter(f => fs.existsSync(f));
    await fsp.writeFile(pngF, b64(meta.sheet));
    await fsp.writeFile(tscnF, sceneText({ title: info.name, resPng: res(name + '.png'), mode, blend, meta }));
    await fsp.writeFile(srcF, JSON.stringify(snap, null, 1));
    const prevDir = path.join(DATA, 'exports'); await fsp.mkdir(prevDir, { recursive: true });
    const prevF = path.join(prevDir, `${name}-sheet-${stamp()}.jpg`); await fsp.writeFile(prevF, b64(meta.preview));
    const result = {
      scene: tscnF, sheet: pngF, source: srcF, res_scene: res(name + '.tscn'), mode, blend, alpha: meta.alpha,
      frames: meta.frames, grid: `${meta.cols}x${meta.rows}`, cell: [meta.cellW, meta.cellH], sheetSize: [meta.cols * meta.cellW, meta.rows * meta.cellH],
      fps: meta.fps, loop: meta.loop, seconds: meta.duration, offset: meta.offset, pxPerUnit: meta.pxPerUnit, screenEvents: meta.events.length,
      replaced, preview: prevF, warnings: []
    };
    const big = Math.max(...result.sheetSize);
    if (big > 4096) result.warnings.push(`sheet is ${result.sheetSize.join('×')}; above 4096 px it will not load on many mobile GPUs. Lower max_cell or fps.`);
    else if (big > 2048) result.warnings.push(`sheet is ${result.sheetSize.join('×')}; keep it ≤ 2048 for low-end mobile.`);
    if (a.verify !== false) result.godot = await verifyGodot(proj, res(name + '.tscn'), name);
    return [text(result), image(meta.preview)];
  },
  async export_video(a) {
    const info = await toPage('info'), fps = a.fps || 30, n = Math.max(1, Math.round(info.duration * fps));
    const outF = a.path ? checkWrite(a.path) : path.join(DATA, 'videos', snake(info.name) + '.mp4');
    const tmp = path.join(DATA, 'tmp', 'video-' + stamp()); await fsp.mkdir(tmp, { recursive: true }); await fsp.mkdir(path.dirname(outF), { recursive: true });
    try {
      for (let i = 0; i < n; i += 12) {
        const times = Array.from({ length: Math.min(12, n - i) }, (_, k) => (i + k) / fps);
        const r = await toPage('render', { times, width: a.width || 1280, height: a.height || 720, clean: a.clean, figure: a.figure, camera: a.camera, labels: false, thumb: 64 });
        for (let k = 0; k < r.frames.length; k++) await fsp.writeFile(path.join(tmp, `f${String(i + k).padStart(4, '0')}.png`), b64(r.frames[k]));
      }
      const r = await run(FFMPEG, ['-v', 'error', '-y', '-framerate', String(fps), '-i', path.join(tmp, 'f%04d.png'), '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '16', '-movflags', '+faststart', outF]);
      if (r.code) throw new Error('ffmpeg failed: ' + (r.stderr || r.err.message).slice(0, 500));
    } finally { await fsp.rm(tmp, { recursive: true, force: true }); }
    return [text({ video: outF, frames: n, fps })];
  }
};

async function verifyGodot(proj, resScene, name) {
  const which = await run('sh', ['-c', `command -v ${GODOT}`]);
  if (which.code) return { ran: false, note: `godot binary "${GODOT}" not found; set VFXLAB_GODOT` };
  const imp = await run(GODOT, ['--headless', '--path', proj, '--import'], { timeout: 300000 });
  const gd = path.join(DATA, 'tmp', `verify-${name}.gd`); await fsp.mkdir(path.dirname(gd), { recursive: true });
  await fsp.writeFile(gd, VERIFY_GD(resScene));
  const r = await run(GODOT, ['--headless', '--path', proj, '-s', gd], { timeout: 120000 });
  await fsp.rm(gd, { force: true });
  const line = (r.stdout.match(/VFXLAB_VERIFY.*/) || [''])[0];
  const errors = (r.stdout + r.stderr).split('\n').filter(l => /ERROR|SCRIPT ERROR|Parse Error/i.test(l)).slice(0, 8);
  return { ran: true, ok: line.includes(' OK '), result: line || '(no result line)', importExit: imp.code, errors };
}

/* ───────── http ───────── */
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.md': 'text/plain; charset=utf-8', '.mp4': 'video/mp4' };
const HOSTS = new Set([`127.0.0.1:${PORT}`, `localhost:${PORT}`]);
function sameOrigin(req) {
  if (!HOSTS.has(req.headers.host)) return false;                       // DNS rebinding
  const o = req.headers.origin; if (o && !HOSTS.has(o.replace(/^https?:\/\//, ''))) return false;
  const s = req.headers['sec-fetch-site']; if (s && s !== 'same-origin' && s !== 'none') return false;
  return true;
}
function body(req, limit = 400 << 20) {
  return new Promise((resolve, reject) => {
    const chunks = []; let n = 0;
    req.on('data', c => { n += c.length; if (n > limit) { reject(new Error('body too large')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => { try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')); } catch (e) { reject(e); } });
    req.on('error', reject);
  });
}
const json = (res, code, o) => { res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(o)); };

async function listEffects() {
  let files = []; try { files = (await fsp.readdir(EFFECTS)).filter(f => f.endsWith('.json')).sort(); } catch (e) { return []; }
  const out = [];
  for (const f of files) {
    try {
      const p = JSON.parse(await fsp.readFile(path.join(EFFECTS, f), 'utf8'));
      if (!Array.isArray(p.layers)) continue;
      const cols = []; p.layers.forEach(l => { if (Array.isArray(l.grad) && l.grad[0] && l.grad[0].c) cols.push(l.grad[Math.floor(l.grad.length / 2)].c); });
      out.push({ file: f, name: p.name || f.replace(/\.json$/, ''), swatch: [cols[0] || '#333', cols[Math.floor(cols.length / 2)] || '#888', cols[cols.length - 1] || '#fff'], project: p });
    } catch (e) { console.error('skip effect', f, e.message); }
  }
  return out;
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://127.0.0.1:${PORT}`), p = url.pathname;
  try {
    if (p.startsWith('/api/')) {
      if (!sameOrigin(req)) return json(res, 403, { error: 'forbidden origin' });
      if (p === '/api/events' && req.method === 'GET') {
        res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive' });
        res.write('retry: 2000\n\n');
        const c = { seq: ++clientSeq, res, ua: req.headers['user-agent'] || '' }; clients.set(c.seq, c);
        const ka = setInterval(() => res.write(': ping\n\n'), 15000);
        req.on('close', () => {
          clearInterval(ka); clients.delete(c.seq);
          for (const [id, w] of pending) if (w.client === c.seq) { clearTimeout(w.timer); pending.delete(id); w.reject(new Error('the editor window closed while working')); }
        });
        console.log(`editor #${c.seq} connected (${clients.size} open)`);
        return;
      }
      if (req.headers['x-vfxlab'] !== '1') return json(res, 403, { error: 'missing X-VFXLab header' });
      if (p === '/api/status') return json(res, 200, { app: 'VFX.LAB', version: VERSION, port: PORT, root: ROOT, editors: clients.size, pid: process.pid, target: (latestClient() || {}).seq || null, clients: [...clients.values()].map(c => ({ seq: c.seq, headless: /Headless/.test(c.ua) })) });
      if (p === '/api/effects') return json(res, 200, await listEffects());
      if (p === '/api/reply' && req.method === 'POST') {
        const m = await body(req), w = pending.get(m.id);
        if (w) { pending.delete(m.id); clearTimeout(w.timer); m.ok ? w.resolve(m.result) : w.reject(new Error(m.error)); }
        return json(res, 200, { ok: true });
      }
      if (p === '/api/tool' && req.method === 'POST') {
        const { tool, args } = await body(req, 1 << 20);
        const def = TOOLS.find(t => t.name === tool); if (!def) return json(res, 404, { isError: true, content: [text(`unknown tool ${tool}`)] });
        try { return json(res, 200, { content: await IMPL[tool](args || {}) }); }
        catch (e) { return json(res, 200, { isError: true, code: e.code, content: [text(String(e.message || e))] }); }
      }
      return json(res, 404, { error: 'unknown endpoint' });
    }
    // static files
    let rel = decodeURIComponent(p); if (rel.endsWith('/')) rel += 'index.html';
    const f = path.join(ROOT, path.normalize(rel));
    if (!f.startsWith(ROOT + path.sep) || rel.split('/').some(s => s.startsWith('.'))) { res.writeHead(404); return res.end('not found'); }
    const st = await fsp.stat(f).catch(() => null); if (!st || !st.isFile()) { res.writeHead(404); return res.end('not found'); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(f).toLowerCase()] || 'application/octet-stream', 'Content-Length': st.size, 'Cache-Control': 'no-cache' });
    fs.createReadStream(f).pipe(res);
  } catch (e) {
    console.error(e); if (!res.headersSent) json(res, 500, { error: String(e.message || e) }); else res.end();
  }
});
server.on('error', e => { console.error(e.code === 'EADDRINUSE' ? `port ${PORT} is already in use` : e); process.exit(1); });
server.listen(PORT, '127.0.0.1', () => {
  console.log(`VFX.LAB ${VERSION} on http://127.0.0.1:${PORT}/  (root ${ROOT})`);
  if (process.argv.includes('--open')) openBrowser(`http://127.0.0.1:${PORT}/`);
});

export function openBrowser(url) {
  const cmd = process.platform === 'darwin' ? ['open', [url]] : process.platform === 'win32' ? ['cmd', ['/c', 'start', '', url]] : ['xdg-open', [url]];
  execFile(cmd[0], cmd[1], () => {});
}
