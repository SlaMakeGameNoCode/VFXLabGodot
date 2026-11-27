/* Hiệu ứng tự làm, thêm vào đầu danh sách "Starter effects". File này không thuộc repo gốc. */
(function () {
'use strict';
const D = window.VFX && window.VFX.data;
if (!D) return;
const { makeLayer: L, makePath, cv, gr, baseProject, CURVES } = D;
const D2R = Math.PI / 180;

D.PRESETS.unshift({
  name: 'Dr Strange', swatch: ['#7a1c02', '#ff8a1f', '#fff0b8'], build() {
    const R = 1.5, C = [0, 1.78, 0], DUR = 4.2, DRAW = .62, HOLD = 3.4;
    const p = baseProject('Dr Strange', DUR, { theta: .34, phi: 1.4, dist: 7.4, target: [0, 1.74, 0] });
    p.bg = '#07070b';
    p.bloom = { strength: 1.05, radius: .9, threshold: .72 };

    /* vòng tròn dựng đứng, bắt đầu ở đỉnh và đi theo chiều kim đồng hồ khi nhìn từ phía trước */
    const rim = makePath('Portal rim', Array.from({ length: 16 }, (_, i) => { const a = (90 - i * 22.5) * D2R; return [Math.cos(a) * R, C[1] + Math.sin(a) * R, 0]; }), { closed: true, color: '#ff9f5a' });
    p.paths.push(rim);

    const fire = gr(0, '#5a1002', .3, '#d8480a', .58, '#ff8a1f', .82, '#ffd34d', 1, '#fff6d8');
    const spark = gr(0, '#fff3c8', .2, '#ffc24d', .55, '#ff7a14', 1, '#a82404');
    const upright = [90, 0, 0];
    const hold = cv(0, 0, .08, 1, .86, 1, 1, 0);
    const sparks = o => L('particles', Object.assign({
      pathId: rim.id, alignPath: true, dir: [.16, 1, 0], spread: 15, speed: [2.6, 7], radial: [0, .35], drag: 2.4, gravity: 1.6,
      life: [.22, .7], size: [.011, .03], stretch: .075, sprite: 'streak', soft: .05, core: .3, grad: spark, sizeCurve: CURVES.down, intensity: 2.7
    }, o));

    p.layers.push(
      L('mesh', { name: 'Floor glow', prim: 'disc', start: DRAW, dur: HOLD - DRAW + .3, pos: [0, .02, 0], size: [2.4, 1, 2.4], noise: 'none', cut: 0, fill: 1, soft: .4, gradMap: 'life', grad: gr('#ff8a1f', '#d8480a'), visCurve: hold, fadeV0: 0, fadeV1: .95, intensity: .13 }),
      L('mesh', { name: 'Gateway haze', prim: 'disc', start: DRAW, dur: HOLD - DRAW + .1, pos: C, rot: upright, size: [R * .97, 1, R * .97], noise: 'clouds', tile: [4, 1.2], scroll: [.12, -.28], contrast: 1.5, distort: .5, tile2: [3, 1], scroll2: [-.15, -.2], skew: 1.6, cut: .34, fill: 0, soft: .12, bands: 0, gradMap: 'noise', grad: gr('#2a0802', '#8a2a06', '#ff8a1f'), sizeCurve: cv(0, .88, .3, 1, 1, 1), visCurve: hold, fadeV0: 0, fadeV1: .3, intensity: .34 }),
      L('mesh', { name: 'Mandala outer', prim: 'disc', start: DRAW, dur: HOLD - DRAW, pos: [0, C[1], -.06], rot: upright, size: [R * .9, 1, R * .9], spin: 20, noise: 'sigil', tile: [8, 1], scroll: [0, 0], cut: 0, fill: 0, soft: .08, core: .15, coreThr: .85, gradMap: 'life', grad: gr('#ffa23a', '#ff7a14'), sizeCurve: cv(0, .35, .22, 1, 1, 1), visCurve: hold, fadeV0: 0, fadeV1: 0, intensity: 1.25 }),
      L('mesh', { name: 'Mandala inner', prim: 'disc', start: DRAW + .12, dur: HOLD - DRAW - .12, pos: [0, C[1], .06], rot: upright, size: [R * .44, 1, R * .44], spin: -46, noise: 'sigil', tile: [6, 1], scroll: [0, 0], cut: 0, fill: 0, soft: .08, core: .25, coreThr: .8, gradMap: 'life', grad: gr('#ffc65a', '#ff8a1f'), sizeCurve: cv(0, .2, .25, 1, 1, 1), visCurve: hold, fadeV0: 0, fadeV1: 0, intensity: 1.5 }),
      L('mesh', { name: 'Rim halo', prim: 'ring', inner: .8, start: DRAW - .15, dur: HOLD - DRAW + .25, pos: C, rot: upright, size: [R * 1.14, 1, R * 1.14], noise: 'none', cut: 0, fill: 1, soft: .3, gradMap: 'life', grad: gr('#ff8a1f', '#ff5a0c'), sizeCurve: CURVES.flat, visCurve: hold, fadeV0: .5, fadeV1: .5, intensity: .32 }),
      L('ribbon', { name: 'Rim fire', pathId: rim.id, start: 0, dur: HOLD + .2, mode: 'travel', travel: DRAW / (HOLD + .2), tailDelay: 1, len: 4, pathEase: 'inOut', width: .2, face: 'camera', noise: 'flames', tile: [7, 1], scroll: [3.2, 0], contrast: 1.5, distort: .4, tile2: [4, 1], scroll2: [1.4, .3], cut: .26, fill: .1, soft: .03, edgeBoost: .6, core: .35, coreThr: .8, gradMap: 'noise', grad: fire, sizeCurve: CURVES.flat, visCurve: cv(0, 1, .88, 1, 1, 0), tailErode: 0, edgePow: 1.7, anchor: true, intensity: 1.75 }),
      L('ribbon', { name: 'Spark wires', pathId: rim.id, start: 0, dur: HOLD + .1, mode: 'travel', travel: DRAW / (HOLD + .1), tailDelay: 1, len: 4, pathEase: 'inOut', width: .022, strands: 4, strandVar: .4, jitAmp: .055, jitFreq: 26, jitRate: 22, noise: 'none', cut: 0, fill: 1, core: .4, coreThr: .5, gradMap: 'life', grad: gr('#ffe9a8', '#ffb02e'), sizeCurve: CURVES.flat, visCurve: cv(0, 1, .9, 1, 1, 0), tailErode: 0, intensity: 1.9 }),
      sparks({ name: 'Drawing sparks', start: 0, dur: DRAW, emitMode: 'follow', pathFrom: 0, pathTo: 1, pathEase: 'inOut', count: 620, spread: 55, speed: [1.5, 6.5], radial: [0, 1.6], life: [.25, .8] }),
      L('particles', { name: 'Drawing head', pathId: rim.id, start: 0, dur: DRAW, emitMode: 'follow', pathFrom: 0, pathTo: 1, pathEase: 'inOut', count: 70, life: [.08, .16], speed: [0, 0], size: [.1, .17], sprite: 'glow', soft: .3, grad: gr('#fff3c8', '#ffc24d', '#ff7a14'), sizeCurve: CURVES.down, intensity: 2.2 }),
      L('screen', { name: 'Open flash', start: DRAW - .02, dur: .3, flashColor: '#ff9a3d', flashAmt: .06, shakeAmp: .035, shakeFreq: 10 }),
      sparks({ name: 'Rim sparks', start: DRAW - .1, dur: HOLD - DRAW + .1, emitMode: 'along', pathFrom: 0, pathTo: 1, count: 2400 }),
      sparks({ name: 'Flyaway sparks', start: DRAW, dur: HOLD - DRAW, emitMode: 'along', pathFrom: 0, pathTo: 1, count: 300, dir: [.9, 1, 0], spread: 38, speed: [3.5, 8], drag: 1.6, gravity: 3.2, life: [.5, 1.1], size: [.014, .03], stretch: .04 }),
      L('particles', { name: 'Falling embers', pathId: rim.id, start: DRAW, dur: HOLD - DRAW, emitMode: 'along', pathFrom: 0, pathTo: 1, count: 280, life: [.6, 1.4], speed: [0, .4], radial: [0, .5], gravity: 2.6, drag: .8, turbAmp: .12, turbFreq: 1.6, size: [.012, .03], sprite: 'glow', soft: .2, flicker: .45, grad: gr('#ffe08a', '#ff8a1f', '#8a1c02'), sizeCurve: CURVES.down, intensity: 2.3 }),
      L('particles', { name: 'Collapse swirl', emit: 'burst', start: HOLD - .05, dur: .1, burstSpread: .12, count: 520, pos: C, rot: upright, shape: 'ring', radius: R, thickness: .06, speed: [0, 0], orbit: -7, converge: 1, life: [.3, .55], size: [.014, .04], stretch: .05, sprite: 'streak', core: .3, grad: spark, alphaCurve: cv(0, 1, .8, 1, 1, 0), sizeCurve: cv(0, 1, 1, .4), intensity: 2.8 }),
      L('mesh', { name: 'Collapse pop', prim: 'burst', inner: .1, spikes: 22, seed: 4, start: HOLD + .38, dur: .22, pos: C, rot: upright, size: [.7, .7, .7], noise: 'none', cut: 0, fill: 1, core: .5, coreThr: .3, gradMap: 'v', grad: gr('#fff3c8', '#ffc24d', '#ff7a14'), sizeCurve: cv(0, .2, .35, 1, 1, 1.1), visCurve: cv(0, 1, .4, 1, 1, 0), fadeV0: 0, fadeV1: .6, intensity: 2.4 })
    );
    return p;
  }
});

/* Nhát chém xoay: nửa trái là băng, nửa phải là lửa, giữa là chớp vàng và biểu tượng kiếm. Nhìn từ trên xuống. */
D.PRESETS.unshift({
  name: 'Fire & Ice Slash', swatch: ['#1f6bff', '#ffd34d', '#ff5a14'], build() {
    const H = .8, T_ICE = .12, T_FIRE = .27, T_LANCE = .36, T_BURST = .3;
    const p = baseProject('Fire & Ice Slash', 1.8, { theta: 0, phi: .76, dist: 9.6, target: [1.05, .55, -.25] });
    p.bloom = { strength: .85, radius: .85, threshold: .78 };

    /* góc 0 là phía trước (gần camera), 90 là bên phải, -90 là bên trái */
    const arc = (name, R, a0, a1, color) => makePath(name, Array.from({ length: 9 }, (_, i) => { const a = (a0 + (a1 - a0) * i / 8) * D2R; return [Math.sin(a) * R, H, Math.cos(a) * R]; }), { color });
    const iceA = arc('Ice sweep', 2.85, -172, 30, '#59e0ff'), iceB = arc('Ice sweep mid', 2.05, -152, 42, '#59e0ff'), iceC = arc('Ice sweep inner', 1.35, -128, 56, '#59e0ff');
    const fireA = arc('Fire sweep', 2.15, 20, 122, '#ff9f5a');
    const lance = makePath('Flame lance', [[.7, H, .02], [2.2, H, -.3], [3.8, H, -.72], [5.3, H, -1.2]], { color: '#ffd166' });
    p.paths.push(iceA, iceB, iceC, fireA, lance);

    const ice = gr(0, '#10289e', .35, '#1f6bff', .68, '#59d0ff', .9, '#c8f6ff', 1, '#ffffff');
    const fire = gr(0, '#c8200a', .18, '#ff5214', .42, '#ff9a1f', .68, '#ffd34d', 1, '#fff6c8');
    const gold = gr('#fff3b0', '#ffc23d');

    const iceBlade = (name, path, start, width, o) => L('ribbon', Object.assign({
      name, pathId: path.id, start, dur: .85, travel: .2, tailDelay: .55, pathEase: 'cubicOut', width, face: 'flat',
      noise: 'clouds', tile: [1.4, 2.4], scroll: [2.2, 0], contrast: 1.7, distort: .3, tile2: [1, 2], scroll2: [.8, 0],
      cut: .14, fill: .62, soft: .02, bands: 4, edgeBoost: .6, edgeW: .1, core: .4, coreThr: .8, gradMap: 'noise', grad: ice,
      sizeCurve: cv(0, 0, .3, 1, 1, 0), visCurve: cv(0, 1, .4, 1, 1, 0), tailErode: .5, bias: .55, edgePow: 1.5, intensity: 1.5, additive: .55
    }, o));
    const floorLight = (name, pos, start, c1, c2) => L('mesh', { name, prim: 'disc', start, dur: 1.15, pos, size: [3.1, 1, 3.1], noise: 'none', cut: 0, fill: 1, soft: .4, edgeBoost: 0, core: 0, gradMap: 'life', grad: gr(c1, c2), visCurve: cv(0, 0, .12, 1, .55, 1, 1, 0), fadeV0: 0, fadeV1: .95, intensity: .2 });
    const hitStar = (name, pos, start, c1, c2) => L('mesh', { name, prim: 'burst', inner: .08, spikes: 9, seed: 3, facing: 'camera', start, dur: .3, pos, size: [.9, .9, .9], noise: 'none', cut: 0, fill: 1, core: .12, coreThr: .5, gradMap: 'v', grad: gr(c1, c1, c2), sizeCurve: cv(0, .2, .3, 1, 1, 1.1), visCurve: cv(0, 1, .45, 1, 1, 0), fadeV0: 0, fadeV1: .6, intensity: 1.6 });
    const emblem = { start: T_BURST, dur: 1.05, noise: 'none', cut: 0, fill: 1, soft: .02, core: .25, coreThr: .5, gradMap: 'life', grad: gold, sizeCurve: CURVES.flat, visCurve: cv(0, 0, .08, 1, .72, 1, 1, 0), fadeV0: 0, fadeV1: 0, intensity: 1.9 };
    const G = [0, 2.95, -.55];

    p.layers.push(
      floorLight('Ice floor light', [-2.3, .02, .6], T_ICE, '#2f8bff', '#1436c8'),
      floorLight('Fire floor light', [2.9, .02, -.35], T_FIRE, '#ff8a1f', '#d8480a'),
      L('mesh', { name: 'Ground seal', prim: 'disc', start: 0, dur: 1.35, pos: [0, .03, 0], size: [1.3, 1, 1.3], spin: 70, noise: 'sigil', tile: [6, 1], scroll: [0, 0], cut: 0, fill: 0, soft: .08, gradMap: 'life', grad: gr('#ffe9a8', '#ffb02e'), sizeCurve: cv(0, .4, .2, 1, 1, 1), visCurve: cv(0, 0, .1, 1, .7, 1, 1, 0), fadeV0: 0, fadeV1: 0, intensity: 1.2 }),

      /* nửa băng */
      iceBlade('Ice blade', iceA, T_ICE, 1.55),
      iceBlade('Ice blade mid', iceB, T_ICE + .03, 1, { grad: gr(0, '#1f6bff', .5, '#59d0ff', 1, '#e8fbff'), intensity: 1.6 }),
      iceBlade('Ice blade inner', iceC, T_ICE + .06, .62, { grad: gr(0, '#59d0ff', .6, '#c8f6ff', 1, '#ffffff'), dur: .7, intensity: 1.5 }),
      L('ribbon', { name: 'Ice edge', pathId: iceA.id, start: T_ICE, dur: .62, travel: .27, tailDelay: .34, pathEase: 'cubicOut', width: .1, face: 'flat', pos: [0, .02, 0], noise: 'none', cut: 0, fill: 1, core: .8, coreThr: .3, gradMap: 'life', grad: gr('#ffffff', '#9fe8ff'), sizeCurve: cv(0, 0, .25, 1, 1, 0), visCurve: CURVES.fade, tailErode: 0, intensity: 2.6 }),
      L('particles', { name: 'Ice shards', pathId: iceA.id, emitMode: 'along', emit: 'burst', burstSpread: .12, start: T_ICE + .1, dur: .2, count: 46, alignPath: true, dir: [.5, .4, 1], spread: 35, speed: [1.2, 4.2], radial: [0, .4], drag: 2.4, gravity: 3, life: [.4, .9], size: [.05, .15], sprite: 'shard', soft: .02, spin: 6, core: .2, grad: gr('#ffffff', '#9fe8ff', '#1f6bff'), sizeCurve: CURVES.down, intensity: 2.2 }),
      L('particles', { name: 'Ice glints', pathId: iceA.id, emitMode: 'along', emit: 'burst', burstSpread: .25, start: T_ICE + .08, dur: .3, count: 26, life: [.35, .8], speed: [0, 0], radial: [.2, .9], drag: 2, size: [.1, .28], sprite: 'star', soft: .03, halo: .4, spin: 2.5, flicker: .3, grad: gr('#ffffff', '#bff2ff', '#3f8bff'), sizeCurve: CURVES.bell, intensity: 2.6 }),
      L('particles', { name: 'Frost mist', pathId: iceA.id, emitMode: 'along', emit: 'burst', burstSpread: .15, start: T_ICE + .12, dur: .2, count: 10, life: [.45, .8], speed: [0, .3], radial: [.2, .8], drag: 1.6, size: [.3, .55], sprite: 'smoke', soft: .04, dissolve: .9, shade: .3, additive: .4, grad: gr('#cfefff', '#5a9be6', '#1b2a6a'), alphaCurve: cv(0, .35, .5, .2, 1, 0), sizeCurve: cv(0, .3, .3, 1, 1, 1), intensity: .9 }),

      /* nửa lửa */
      L('ribbon', { name: 'Fire blade', pathId: fireA.id, start: T_FIRE, dur: .8, travel: .2, tailDelay: .5, pathEase: 'cubicOut', width: 1.2, face: 'flat', noise: 'clouds', tile: [1.6, 2], scroll: [2.6, .4], contrast: 1.15, distort: .7, tile2: [1.2, 2], scroll2: [1, .5], cut: .2, fill: .6, soft: .025, bands: 5, edgeBoost: .4, core: .3, coreThr: .8, gradMap: 'noise', grad: fire, sizeCurve: cv(0, 0, .3, 1, 1, 0), visCurve: cv(0, 1, .4, 1, 1, 0), tailErode: .6, bias: .5, edgePow: 1.4, intensity: 1.5, additive: .45 }),
      L('ribbon', { name: 'Flame lance', pathId: lance.id, start: T_LANCE, dur: .95, travel: .2, tailDelay: .62, pathEase: 'cubicOut', width: 2, face: 'camera', anchor: true, noise: 'clouds', tile: [2.4, 1.3], scroll: [3.4, 0], contrast: 1.15, distort: .85, tile2: [1.6, 1.4], scroll2: [1.6, .5], cut: .26, fill: .5, soft: .025, bands: 5, edgeBoost: .4, core: .35, coreThr: .78, gradMap: 'noise', grad: fire, sizeCurve: cv(0, 0, .18, .5, .62, 1, 1, .75), visCurve: cv(0, 1, .42, 1, 1, 0), tailErode: .35, edgePow: 1.15, intensity: 1.45, additive: .4 }),
      L('ribbon', { name: 'Lance core', pathId: lance.id, start: T_LANCE, dur: .8, travel: .22, tailDelay: .5, pathEase: 'cubicOut', width: .6, face: 'camera', anchor: true, noise: 'clouds', tile: [2, 1], scroll: [4.2, 0], contrast: 1.3, distort: .5, tile2: [1.4, 1], scroll2: [2, .3], cut: .2, fill: .5, soft: .03, bands: 3, core: .45, coreThr: .7, gradMap: 'noise', grad: gr('#ffb02e', '#ffe08a', '#fffbe0'), sizeCurve: cv(0, 0, .2, .6, .65, 1, 1, .8), visCurve: cv(0, 1, .4, 1, 1, 0), tailErode: .3, edgePow: 1.3, intensity: 1.9, additive: .7 }),
      L('ribbon', { name: 'Flame tongues', pathId: lance.id, pathFrom: .04, pathTo: .92, start: T_LANCE + .02, dur: .85, travel: .22, tailDelay: .5, pathEase: 'cubicOut', width: .62, face: 'camera', strands: 6, strandVar: .5, helixR: .5, helixTurns: .55, helixSpin: 2.5, jitAmp: .12, jitFreq: 5, jitRate: 0, noise: 'clouds', tile: [2.2, 1], scroll: [3.6, 0], contrast: 1.15, distort: .8, tile2: [1.5, 1.2], scroll2: [1.5, .4], cut: .26, fill: .4, soft: .025, bands: 4, edgeBoost: .4, core: .2, coreThr: .85, gradMap: 'noise', grad: fire, sizeCurve: cv(0, 0, .25, 1, 1, .2), visCurve: cv(0, 1, .4, 1, 1, 0), tailErode: .5, edgePow: 1.1, intensity: 1.4, additive: .45 }),
      L('particles', { name: 'Embers', pathId: lance.id, emitMode: 'along', emit: 'burst', burstSpread: .25, start: T_LANCE + .05, dur: .3, count: 90, life: [.4, 1], dir: [1, .7, -.4], spread: 50, speed: [1.5, 6], drag: 2, gravity: 3.5, size: [.03, .08], sprite: 'diamond', soft: .04, halo: .3, spin: 4, flicker: .25, grad: gr('#fff6c8', '#ffb02e', '#e8380c'), sizeCurve: CURVES.down, intensity: 2.6 }),
      L('particles', { name: 'Fire sparks', pathId: fireA.id, start: T_FIRE, dur: .16, pathEase: 'cubicOut', count: 150, alignPath: true, dir: [.3, 1, .8], spread: 36, speed: [2, 7], radial: [0, .5], drag: 3, gravity: 1.5, life: [.25, .6], size: [.025, .06], stretch: .05, sprite: 'streak', soft: .05, core: .4, grad: gr('#fff6c8', '#ffb02e', '#d8240a'), sizeCurve: CURVES.down, intensity: 2.8 }),

      /* giữa: chớp vàng và biểu tượng kiếm */
      L('mesh', { name: 'Gold rays', prim: 'burst', inner: .18, spikes: 18, seed: 5, facing: 'camera', start: T_BURST, dur: .42, pos: [0, 1.1, 0], size: [2.5, 2.5, 2.5], noise: 'none', cut: 0, fill: 1, core: .15, coreThr: .5, gradMap: 'v', grad: gr('#ffe9a8', '#ffc23d', '#ff9a1f'), sizeCurve: cv(0, .2, .25, 1, 1, 1.12), visCurve: CURVES.flat, alphaCurve: cv(0, 1, .3, 1, 1, 0), fadeV0: 0, fadeV1: .7, intensity: .8, alpha: .75 }),
      L('particles', { name: 'Gold streaks', emit: 'burst', burstSpread: .06, start: T_BURST, dur: .1, count: 96, pos: [0, 1.1, 0], shape: 'sphere', radius: .25, shapeScale: [1, 1, .35], life: [.2, .45], speed: [0, 0], radial: [6, 15], drag: 4.5, size: [.016, .034], stretch: .1, sprite: 'streak', soft: .05, core: .3, grad: gr('#fff9e0', '#ffd34d', '#ff9a1f'), sizeCurve: CURVES.down, intensity: 2.4 }),
      L('mesh', { name: 'Gold flash', prim: 'disc', facing: 'camera', start: T_BURST - .02, dur: .4, pos: [0, 1.1, 0], size: [.85, 1, .85], noise: 'none', cut: 0, fill: 1, soft: .4, core: .3, coreThr: .7, gradMap: 'life', grad: gr('#fff3c8', '#ffc23d'), sizeCurve: cv(0, .3, .3, 1, 1, 1.1), visCurve: CURVES.fade, fadeV0: 0, fadeV1: .95, intensity: .9 }),
      L('mesh', Object.assign({}, emblem, { name: 'Emblem ring', prim: 'ring', inner: .945, facing: 'camera', pos: [0, 2.6, -.55], size: [1.25, 1, 1.25], sizeCurve: cv(0, .5, .14, 1.06, .26, 1, 1, 1), fadeV0: .4, fadeV1: .4, intensity: 1.5 })),
      L('mesh', Object.assign({}, emblem, { name: 'Emblem blade', prim: 'cylinder', taper: 0, pos: G, rot: [180, 0, 0], size: [.085, 1.05, .03] })),
      L('mesh', Object.assign({}, emblem, { name: 'Emblem guard', prim: 'cylinder', taper: .6, pos: [G[0] + .3, G[1], G[2]], rot: [0, 0, 90], size: [.05, .6, .04] })),
      L('mesh', Object.assign({}, emblem, { name: 'Emblem grip', prim: 'cylinder', taper: 1.5, pos: G, size: [.04, .36, .035] })),
      L('particles', { name: 'Gold glints', emit: 'burst', burstSpread: .3, start: T_BURST, dur: .3, count: 22, pos: [0, 1.6, -.2], shape: 'sphere', radius: 1.5, shapeScale: [1, .8, .5], life: [.35, .8], speed: [0, 0], radial: [.2, .8], drag: 2, size: [.08, .22], sprite: 'star', soft: .03, halo: .4, spin: 2, flicker: .3, grad: gr('#ffffff', '#ffe9a8', '#ffb02e'), sizeCurve: CURVES.bell, intensity: 2.4 }),

      hitStar('Ice hit', [-3.7, .7, .5], T_ICE + .06, '#9fe8ff', '#1f6bff'),
      hitStar('Fire hit 1', [3.9, .8, -1.55], T_LANCE + .06, '#ffd34d', '#ff5a14'),
      hitStar('Fire hit 2', [4.6, .6, .5], T_LANCE + .12, '#ffd34d', '#ff5a14'),
      L('screen', { name: 'Ice shake', start: T_ICE + .02, dur: .2, flashColor: '#bfe8ff', flashAmt: .05, shakeAmp: .06, shakeFreq: 10 }),
      L('screen', { name: 'Fire shake', start: T_LANCE, dur: .28, flashColor: '#ffc98a', flashAmt: .08, shakeAmp: .1, shakeFreq: 10 })
    );
    return p;
  }
});
})();
