/* VFX.LAB — game effect library. Reads library/index.json (shipped) and library-private/index.json (your own imports,
   not committed), loads their imported models (meshes.json) and adds each effect to the Library under its group.
   An effect file is fetched when it is opened. Works on any static server; a folder that is absent is skipped. */
(function () {
'use strict';
const V = window.VFX, D = V && V.data;
if (!D || location.protocol === 'file:') return;
D.GROUPS = D.GROUPS || [];
const cache = new Map();
const j = async u => { const r = await fetch(u, { cache: 'no-cache' }); if (!r.ok) throw new Error(u + ' ' + r.status); return r.json(); };

async function loadBase(base) {
  let idx; try { idx = await j(base + '/index.json'); } catch (e) { return; }
  try { Object.assign(V.meshes, await j(base + '/meshes.json')); } catch (e) { /* no models in this folder */ }
  for (const g of idx.groups || []) if (!D.GROUPS.some(x => x.id === g.id)) D.GROUPS.push({ id: g.id, title: g.title, note: g.note || '' });
  for (const x of idx.effects || []) {
    if (D.PRESETS.some(p => p.group === x.group && p.name === x.name)) continue;
    const url = base + '/' + x.file;
    D.PRESETS.push({
      name: x.name, group: x.group, file: url, swatch: x.swatch || ['#222', '#888', '#fff'], note: x.note || '',
      build() {
        if (!cache.has(url)) cache.set(url, j(url));
        return cache.get(url).then(p => D.clone(p));
      }
    });
  }
}
(async () => {
  for (const base of ['library', 'library-private']) await loadBase(base);
  const ORDER = ['rpg-sword', 'rpg-katana', 'rpg-dualblades', 'rpg-greataxe', 'rpg-hammer', 'rpg-gauntlet', 'rpg-bow', 'rpg-shuriken', 'rpg-javelin', 'rpg-staff', 'rpg-orb', 'rpg-spellbook', 'rpg-lyre', 'rpg-scythe', 'rpg-stick', 'rpg-flintlock', 'rpg-aura', 'rpg-other', 'cj-sourcevfx', 'cj-procedural'];
  const rank = id => { const i = ORDER.indexOf(id); return i < 0 ? 99 : i; };
  D.GROUPS.sort((a, b) => rank(a.id) - rank(b.id) || a.title.localeCompare(b.title));
  if (window.__hanabi) window.__hanabi.renderLib();
})();
})();
