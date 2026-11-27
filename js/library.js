/* VFX.LAB — game effect library. Reads library/index.json (written by the importers), loads the imported models
   (library/meshes.json) and adds each effect to the Library under its group. An effect file is fetched when it is opened.
   Works on any static server; nothing happens when library/ is absent. */
(function () {
'use strict';
const V = window.VFX, D = V && V.data;
if (!D || location.protocol === 'file:') return;
D.GROUPS = D.GROUPS || [];
const cache = new Map();
const j = async u => { const r = await fetch(u, { cache: 'no-cache' }); if (!r.ok) throw new Error(u + ' ' + r.status); return r.json(); };

async function load() {
  let idx; try { idx = await j('library/index.json'); } catch (e) { return; }
  try { Object.assign(V.meshes, await j('library/meshes.json')); } catch (e) { console.warn('library: no models', e.message); }
  for (const g of idx.groups || []) if (!D.GROUPS.some(x => x.id === g.id)) D.GROUPS.push({ id: g.id, title: g.title, note: g.note || '' });
  for (const x of idx.effects || []) {
    if (D.PRESETS.some(p => p.group === x.group && p.name === x.name)) continue;
    D.PRESETS.push({
      name: x.name, group: x.group, file: x.file, swatch: x.swatch || ['#222', '#888', '#fff'], note: x.note || '',
      build() {
        if (!cache.has(x.file)) cache.set(x.file, j('library/' + x.file));
        return cache.get(x.file).then(p => D.clone(p));
      }
    });
  }
  if (window.__hanabi) window.__hanabi.renderLib();
}
load();
})();
