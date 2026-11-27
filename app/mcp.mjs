#!/usr/bin/env node
// VFX.LAB MCP server (stdio). Forwards tool calls to the VFX.LAB app server and starts the app when needed.
//   env VFXLAB_PORT      app port (8137)
//   env VFXLAB_LAUNCH    optional launcher command that starts the app and opens an editor window
//                        (default: start app/server.mjs and open the editor in the default browser)
//   env VFXLAB_HEADLESS  1 = pass --headless to VFXLAB_LAUNCH (for a launcher that can open a hidden editor)
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { TOOLS, INSTRUCTIONS, VERSION } from './tools.mjs';

const PORT = +process.env.VFXLAB_PORT || 8137;
const APP = path.dirname(fileURLToPath(import.meta.url));
const log = (...a) => process.stderr.write('[vfx-lab] ' + a.join(' ') + '\n');
const send = m => process.stdout.write(JSON.stringify(m) + '\n');
const sleep = ms => new Promise(r => setTimeout(r, ms));

function request(method, p, payload) {
  return new Promise((resolve, reject) => {
    const data = payload ? JSON.stringify(payload) : null;
    const req = http.request({ host: '127.0.0.1', port: PORT, path: p, method, headers: Object.assign({ 'X-VFXLab': '1', Host: `127.0.0.1:${PORT}` }, data ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) } : {}) }, res => {
      const chunks = []; res.on('data', c => chunks.push(c));
      res.on('end', () => { try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); } catch (e) { reject(new Error('bad reply from VFX.LAB: ' + e.message)); } });
    });
    req.on('error', reject);
    if (data) req.write(data); req.end();
  });
}
const status = () => request('GET', '/api/status').catch(() => null);
function openUrl(url) {
  const [cmd, args] = process.platform === 'darwin' ? ['open', [url]] : process.platform === 'win32' ? ['cmd', ['/c', 'start', '', url]] : ['xdg-open', [url]];
  spawn(cmd, args, { detached: true, stdio: 'ignore' }).on('error', () => {}).unref();
}

let launching = null;
async function ensureApp(needEditor) {
  let s = await status();
  if (s && (!needEditor || s.editors > 0)) return s;
  if (!launching) launching = (async () => {
    const launcher = process.env.VFXLAB_LAUNCH, headless = process.env.VFXLAB_HEADLESS === '1';
    if (launcher) {
      log('starting', launcher, headless ? '--headless' : '');
      spawn(launcher, headless ? ['--headless'] : [], { detached: true, stdio: 'ignore', shell: !fs.existsSync(launcher) }).unref();
    } else if (!s) {
      log('starting app/server.mjs and opening the editor in the default browser');
      spawn(process.execPath, [path.join(APP, 'server.mjs'), '--open'], { detached: true, stdio: 'ignore' }).unref();
    } else {
      log('server is up but no editor is open; opening it in the default browser');
      openUrl(`http://127.0.0.1:${PORT}/`);
    }
    for (let i = 0; i < 100; i++) { await sleep(300); s = await status(); if (s && (!needEditor || s.editors > 0)) return s; }
    return s;
  })().finally(() => { launching = null; });
  return launching;
}

async function callTool(name, args) {
  const def = TOOLS.find(t => t.name === name);
  if (!def) return { isError: true, content: [{ type: 'text', text: `unknown tool ${name}` }] };
  const s = await ensureApp(def.editor);
  if (!s) return { isError: true, content: [{ type: 'text', text: `VFX.LAB is not running on port ${PORT} and could not be started. Run: vfx-lab` }] };
  if (def.editor && !s.editors) return { isError: true, content: [{ type: 'text', text: 'VFX.LAB started but no editor window connected within 30 s. Open it with: vfx-lab (or vfx-lab --headless).' }] };
  const r = await request('POST', '/api/tool', { tool: name, args });
  return { content: r.content || [{ type: 'text', text: JSON.stringify(r) }], isError: !!r.isError };
}

async function handle(m) {
  if (m.method === 'initialize') {
    return { protocolVersion: (m.params && m.params.protocolVersion) || '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'vfx-lab', version: VERSION }, instructions: INSTRUCTIONS };
  }
  if (m.method === 'ping') return {};
  if (m.method === 'tools/list') return { tools: TOOLS.map(({ name, description, inputSchema }) => ({ name, description, inputSchema })) };
  if (m.method === 'tools/call') {
    try { return await callTool(m.params.name, m.params.arguments || {}); }
    catch (e) { return { isError: true, content: [{ type: 'text', text: String(e.message || e) }] }; }
  }
  if (m.method === 'resources/list') return { resources: [] };
  if (m.method === 'prompts/list') return { prompts: [] };
  const e = new Error('method not found'); e.code = -32601; throw e;
}

const rl = readline.createInterface({ input: process.stdin });
rl.on('line', async line => {
  if (!line.trim()) return;
  let m; try { m = JSON.parse(line); } catch (e) { return send({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'parse error' } }); }
  if (m.id === undefined || m.id === null) return; // notification
  try { send({ jsonrpc: '2.0', id: m.id, result: await handle(m) }); }
  catch (e) { send({ jsonrpc: '2.0', id: m.id, error: { code: e.code || -32603, message: String(e.message || e) } }); }
});
rl.on('close', () => process.exit(0));
