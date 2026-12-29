// Building types that are made from a few numbers in data/plan.json ("kit") rather than drawn by hand.
import * as THREE from 'three';
import { Facade, plan, rnd, pick } from './build.js';
import { T, solid, solidBox, glows, lights } from './city.js';
import { data } from './plan.js';

const aerial = (B, x, s, y, h) => { B.bar('metal', [x, y, -s], [x, y + h, -s], 0.022, '#1c2224', 5); const a = rnd(3), c = Math.cos(a), n = Math.sin(a); for (let i = 0; i < 5; i++) { const o = -0.5 + i * 0.25, w = 0.42 - i * 0.05; B.bar('metal', [x + c * o - n * w, y + h - 0.12, -s + n * o + c * w], [x + c * o + n * w, y + h - 0.12, -s + n * o - c * w], 0.01, '#2a3133', 4); } B.bar('metal', [x - c * 0.6, y + h - 0.12, -s - n * 0.6], [x + c * 0.6, y + h - 0.12, -s + n * 0.6], 0.012, '#2a3133', 4); };

// a single pointed leaf; loose = 0 lies flat against a wall that faces west, 1 points anywhere
const leaf = (B, x, y, z, r, c, loose) => { const n = new THREE.Vector3(-1, 0, 0).addScaledVector(new THREE.Vector3(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)), loose * 1.6).normalize(), a = new THREE.Vector3(rnd(-1, 1), rnd(-1.4, 0.2), rnd(-1, 1)).cross(n).normalize(), b = n.clone().cross(a), P = (i, j) => [x + a.x * i * r + b.x * j * r, y + a.y * i * r + b.y * j * r, z + a.z * i * r + b.z * j * r]; B.quad('flat', P(-1, 0), P(0, -0.55), P(1, 0), P(0, 0.55), 0, c); };

// Gallery housing: one flat deep, reached by open galleries on the long east side, small rooms facing west.
// Footprint order: north-west, south-west, south-east, north-east, back to the start.
export function gallery(B, id) {
  const b = data.buildings[id], { floors, fh, gf, module: M, walk } = b.kit, F = new Facade(B, plan(b.pts)), [, w1, s1, e1] = F.cum, h = gf + floors * fh, ops = [], conc = '#858b86', wall = '#94917f';
  const flats = Math.round((e1 - s1) / M), m = (e1 - s1) / flats, tint = ['#5d3b30', '#3b4c4a', '#574b35', '#39424b', '#4c5140'], warm = [[1.5, 0.92, 0.44], [1.1, 0.86, 0.5], [0.7, 0.95, 0.86]];
  for (let f = 0; f < floors; f++) { const v = gf + f * fh;
    for (let i = 0; i < flats; i++) { const u = s1 + i * m; ops.push({ u: u + 0.75, w: 0.86, v0: v, v1: v + 2.05, kind: 'door', color: pick(tint), depth: 0.12 }, { u: u + 2.35, w: 1.5, v0: v + 0.85, v1: v + 2.05, depth: 0.14, frame: '#4b504a', transom: 0, lit: rnd() < 0.2 ? pick(warm) : null }); }
    for (let i = 0; i < Math.round(w1 / 2.75); i++) { const u = (i + 0.5) * 2.75; ops.push({ u, w: i % 2 ? 0.7 : 1.25, v0: v + (i % 2 ? 1.35 : 0.9), v1: v + 2.05, depth: 0.16, frame: '#4b504a', transom: 0, lit: rnd() < 0.12 ? pick(warm) : null }); } }
  for (let i = 0; i < flats; i++) { const u = s1 + i * m; ops.push({ u: u + 0.7, w: 0.9, v0: 0.14, v1: 2.25, kind: 'door', color: pick(tint), depth: 0.2 }, i === 3 ? { u: u + 2.3, w: 1.9, v0: 0.5, v1: 2.3, kind: 'ply', depth: 0.1 } : { u: u + 2.3, w: 1.9, v0: 0.55, v1: 2.3, depth: 0.12, mull: 2, transom: 0, frame: '#5a4a38', lit: i < 5 ? pick(warm).map((q) => q * 0.4) : null }); }
  F.wall(0, F.L, [[0, gf, 'concrete', conc], [gf, h, 'plaster', wall]], ops);
  for (let f = 0; f <= floors; f++) { const v = gf + f * fh; F.slab('concrete', s1, e1, v - 0.22, v, 0, walk, conc); F.slab('concrete', 0, w1, v - 0.2, v - 0.02, 0, 0.03, conc); }
  for (let i = 0; i <= flats; i++) { const u = Math.min(e1 - 0.13, Math.max(s1 + 0.13, s1 + i * m)); F.slab('concrete', u - 0.13, u + 0.13, 0, h, walk - 0.26, walk + 0.02, conc); }
  // every household has done something different with its two metres of railing
  for (let f = 0; f < floors; f++) for (let i = 0; i < flats; i++) { const v = gf + f * fh, a = s1 + i * m + 0.13, z = a + m - 0.26, r = rnd();
    F.slab('metal', a, z, v + 1.0, v + 1.06, walk - 0.09, walk - 0.03, '#2b3436');
    if (r < 0.2) F.slab('roof', a, z, v + 0.05, v + 1.0, walk - 0.07, walk - 0.05, pick(['#59686a', '#6b5a45', '#4c5a50'])); else if (r < 0.32) F.slab('wood', a, z, v + 0.05, v + 1.0, walk - 0.08, walk - 0.05, pick(['#5b5142', '#6a5a42']));
    else if (r < 0.44) { F.slab('roof', a, z, v + 0.05, v + 0.95, walk - 0.07, walk - 0.05, '#58615c'); for (let q = 0; q < 4; q++) { const g = a + (z - a) * q / 4; F.slab('glass', g + 0.04, g + (z - a) / 4 - 0.04, v + 1.08, v + fh - 0.3, walk - 0.07, walk - 0.05, '#1b2326'); F.slab('metal', g - 0.03, g + 0.03, v + 1.06, v + fh - 0.22, walk - 0.09, walk - 0.03, '#6b6f66'); } }
    else for (let u = a + 0.1; u < z; u += 0.19) F.slab('metal', u - 0.012, u + 0.012, v, v + 1.0, walk - 0.07, walk - 0.045, '#2b3436');
    if (rnd() < 0.34) { const o = a + rnd(0.3, m - 1.9), y = v + 1.08, d = 1.25; for (const k of [0, 1.5]) B.bar('wood', F.pos(o + k, y, walk - 0.1), F.pos(o + k, y + 0.12, walk + d), 0.026, '#7d6d4c', 5); // washing on poles
      for (let q = 0; q < 3; q++) { const e = walk + 0.25 + q * 0.42, c = pick(['#a9a89c', '#6d7f8c', '#8d5148', '#59604e', '#b3a57c', '#3f4650']), w = rnd(0.5, 1.3), l = rnd(0.5, 0.95), x = o + rnd(0.05, 1.45 - w); F.slab('flat', x, x + w, y - l, y + 0.05, e, e + 0.012, c); B.bar('flat', F.pos(o, y + 0.05, e), F.pos(o + 1.5, y + 0.05, e), 0.006, '#23282a', 4); } }
    if (rnd() < 0.3) for (let q = 0; q < 3; q++) { const u = a + 0.3 + q * 0.34; B.cyl('brick', 0.1, 0.2, 9, F.frame(u, v + 1.06, walk - 0.06), '#6a4232', 0.13); B.lathe('flat', [[0, 0], [0.16, 0.14], [0.1, 0.3], [0, 0.36]], 7, F.frame(u, v + 1.24, walk - 0.06), pick(['#33452b', '#41512f', '#4d5535'])); } }
  // what stands in the shop windows: shelves, jars, a half curtain
  for (let i = 0; i < flats; i++) { if (i === 3) continue; const u = s1 + i * m + 2.3, a = u - 0.9; if (i % 2) F.slab('flat', a, a + 1.8, 0.6, 1.35, -0.1, -0.08, pick(['#6b6a5c', '#5a3f38', '#3f524c'])); else for (const v of [0.62, 1.12, 1.62]) { F.slab('wood', a, a + 1.8, v - 0.04, v, -0.1, -0.02, '#3d3226'); for (let q = a + 0.08; q < a + 1.65;) { const w = rnd(0.08, 0.24), l = rnd(0.12, 0.38); if (rnd() < 0.8) F.slab('flat', q, q + w, v, v + l, -0.09, -0.03, pick(['#4a2f22', '#2f3f3c', '#6a5a3a', '#7a3a2c', '#23282a', '#6f6d60'])); q += w + rnd(0.02, 0.1); } } }
  for (let i = 0; i < 5; i++) { const g = F.frame(s1 + (i + 0.5) * m, gf - 0.27, 0.75); B.box('glow', 1.1, 0.05, 0.09, g, [2.6, 2.7, 2.2]); }
  for (const u of [1.1, w1 - 1.1, w1 / 2]) { B.bar('metal', F.pos(u, 0.1, 0.12), F.pos(u, h + 0.5, 0.12), 0.07, '#30383b', 7); B.bar('metal', F.pos(u + 0.2, 0.1, 0.1), F.pos(u + 0.2, h, 0.1), 0.035, '#3b3228', 6); }
  // stair tower on the south end
  const [x0, q0] = b.pts[1], [x1] = b.pts[2], cx = (x0 + x1) / 2, H = h + 2.4; B.box('concrete', 3.3, H, 2.6, T(cx, H / 2, q0 - 1.3), '#7b817d'); solidBox(cx, q0 - 1.3, 3.3, 2.6); for (let v = 3.2; v < H - 1.5; v += fh / 2) B.box('flat', 0.9, 0.3, 0.05, T(cx - 0.6 + (Math.round(v / fh * 2) % 2) * 1.2, v, q0 - 2.61), '#0b0e10'); B.box('metal', 1.1, 2.1, 0.08, T(cx, 1.15, q0 - 2.62), '#39443f'); B.box('glow', 0.34, 0.1, 0.12, T(cx, 2.42, q0 - 2.66), [3.4, 2.4, 1.2]); glows.push({ p: [cx, 2.4, -q0 + 2.85], color: '#ffc27a', size: 1.5, alpha: 0.5 });
  for (let f = 1; f <= floors; f++) B.box('concrete', x1 - cx + walk - 1.65, 0.2, 1.3, T((cx + 1.65 + x1 + walk) / 2, gf + f * fh - fh - 0.11, q0 - 0.65), conc);
  for (let f = 0; f < floors; f++) { const v = gf + f * fh, X = x1 + walk - 0.06, z0 = -q0 + 1.24, P = (x, y, z) => [x, y, z]; for (const y of [0.5, 1.03]) { B.bar('metal', P(cx + 1.65, v + y, z0), P(X, v + y, z0), 0.025, '#2b3436', 5); B.bar('metal', P(X, v + y, z0), P(X, v + y, -q0 - 0.1), 0.025, '#2b3436', 5); } for (const x of [cx + 2.4, X]) B.bar('metal', P(x, v, z0), P(x, v + 1.03, z0), 0.03, '#2b3436', 5); }
  const o = F.outline(0).slice(0, 4); B.prism('flat', F.outline(-0.6).slice(0, 4), 0, h, '#0c0e0f', 'roof', '#2a2f2f'); F.slab('concrete', 0, F.L, h - 0.05, h + 0.55, -0.22, 0.02, conc); solid(o);
  // thirty years of repairs: patches of newer plaster, none of them quite the right colour
  for (let i = 0; i < 26; i++) { const side = i % 3 ? 0 : s1, L = side ? e1 - s1 : w1, w = rnd(0.5, 1.7), l = rnd(0.3, 1.1), u = side + rnd(0.2, L - w - 0.2), v = gf + Math.floor(rnd(floors)) * fh + (side ? 2.12 : rnd(2.1, 2.2)); F.slab('plaster', u, u + w, v, v + Math.min(l, 0.45), 0, 0.014 + i * 0.0035, pick(['#a7a08a', '#858475', '#9c8f76', '#7c8078'])); }
  // the roof is used too: tanks, sheds, a forest of television aerials
  for (let i = 0; i < 3; i++) B.cyl('metal', 0.75, 1.7, 14, T(x0 + 1.6, h + 0.3, q0 + 4 + i * 6), '#565d57'); for (let i = 0; i < 4; i++) B.box(i % 2 ? 'roof' : 'wood', 2.1, 2.0, 2.4, T(x1 - 1.9, h + 1, q0 + 3 + i * 5), pick(['#5a5140', '#4d5a5c', '#64533e'])); for (let i = 0; i < 13; i++) aerial(B, rnd(x0 + 0.6, x1 - 0.6), rnd(q0 + 1, q0 + e1 - s1 - 1), h + 0.2, rnd(2, 4.2));
  return { F, U: ([face, u]) => ({ west: 0, south: w1, east: s1, north: e1 }[face] + u) };
}

// The base of the north-west tower and everything loose in the yard in front of it.
export function towerFoot(B, top) {
  const F = new Facade(B, plan([[-31, 90.5], [-14.3, 80.65]])), L = F.L, c = '#6b7577', ops = [{ u: 4.2, w: 3.4, v0: 0.14, v1: 3.6, kind: 'door', color: '#2f3a3c', depth: 0.7 }, { u: 9.6, w: 1.0, v0: 0.14, v1: 2.2, kind: 'door', color: '#424b46', depth: 0.3 }, { u: 11.9, w: 2.0, v0: 1.1, v1: 2.2, depth: 0.2, mull: 2, transom: 0, lit: [0.9, 1.05, 0.9] }];
  for (let v = 6; v < top - 2; v += 3.3) for (let u = 2; u < L - 1; u += 3.05) ops.push({ u, w: 2.2, v0: v, v1: v + 0.8, kind: 'dark', depth: 0.7, color: '#0b0e10' });
  F.wall(0, L, [[0, top, 'concrete', c]], ops); for (let u = 0.5; u < L; u += 3.05) F.slab('concrete', u - 0.3, u + 0.3, 0, top, 0, 0.45, '#727c7d'); F.slab('concrete', 0, L, 4.4, 4.9, 0, 0.7, c);
  const base = [[-31, 104], [-31, 90.5], [-14.3, 80.65], [-14.3, 104]]; B.prism('concrete', [[-31, 104], [-31, 91.4], [-14.3, 81.5], [-14.3, 104]], 0, top, c); solid(base); return F;
}
export function yardThings(B) {
  // shelter entrance: new, clean concrete beside tired walls
  B.box('concrete', 2.0, 2.5, 4.2, T(-29.9, 1.25, 31.5), '#9aa19d'); B.box('concrete', 2.3, 0.22, 4.5, T(-29.85, 2.6, 31.5), '#a3aaa6'); solidBox(-29.9, 31.5, 2.0, 4.2); B.box('metal', 0.1, 1.95, 1.3, T(-28.88, 1.1, 31.5), '#6f6a3a'); for (const v of [0.6, 1.6]) B.box('metal', 0.08, 0.1, 1.2, T(-28.8, v, 31.5), '#4b4726'); B.cyl('metal', 0.16, 0.1, 14, T(-28.8, 1.1, 31.5, 0, 0, -Math.PI / 2), '#2c2f2c');
  B.cyl('concrete', 0.32, 1.1, 14, T(-29.6, 0.1, 35.2), '#8f9692'); B.cyl('metal', 0.42, 0.14, 14, T(-29.6, 1.2, 35.2), '#59625e');
  // tables where people sit
  for (const [x, s] of [[-21.2, 39.5], [-23.6, 41.6]]) { B.cyl('wood', 0.55, 0.05, 16, T(x, 0.86, s), '#5e503b'); B.cyl('metal', 0.05, 0.75, 8, T(x, 0.14, s), '#2a3133'); solidBox(x, s, 0.8, 0.8); for (let i = 0; i < 4; i++) { const a = i * 1.57 + rnd(0.6), r = rnd(0.85, 1.05); B.cyl('wood', 0.17, 0.42, 9, T(x + Math.cos(a) * r, 0.14, s + Math.sin(a) * r), pick(['#6b4a34', '#4a5a56', '#5e503b'])); } }
  { const p = [[-25.6, 0.1, -37], [-25.5, 2.2, -37.1], [-25.7, 4.6, -36.9], [-25.4, 7.4, -37]]; B.tube('plaster', p, 0.13, 7, '#8f8f86'); for (let i = 0; i < 22; i++) { const v = 2.6 + i * 0.22, a = i * 2.4, l = 2.3 - i * 0.075; B.tube('flat', [[-25.55, v, -37], [-25.55 + Math.cos(a) * l * 0.5, v + l * 0.38, -37 + Math.sin(a) * l * 0.5], [-25.55 + Math.cos(a) * l, v + l * 0.5, -37 + Math.sin(a) * l]], 0.022, 4, '#3c3a35'); } solidBox(-25.6, 37, 0.3, 0.3); } // birch
  for (const [x, s, n] of [[-17.5, 52.8, 4], [-15.2, 66, 5], [-28.7, 58, 5], [-15.1, 27, 3], [-28.4, 71, 4]]) { const tops = []; for (let i = 0; i < n; i++) { const up = i > 2, w = up ? rnd(0.36, 0.44) : rnd(0.46, 0.75), h = rnd(0.3, 0.6), y = up ? tops[i - 3] : 0.14; B.box('wood', w, h, up ? 0.4 : 0.5, T(x + (up ? 0 : rnd(-0.1, 0.1)), y + h / 2, s + (i % 3) * 0.75, rnd(-0.16, 0.16)), pick(['#6a5a42', '#5b5142', '#75654a'])); tops.push(y + h); if (!i) solidBox(x, s + 0.7, 0.8, 2); } }
  // a creeper that has had time to climb the old wall, and tubs that have outgrown themselves
  for (const [s0, w, top, n] of [[69, 7.5, 9.5, 2300], [31, 5, 7, 1200]]) { const stems = Array.from({ length: 9 }, () => [rnd(-1, 1), rnd(-0.5, 0.5), rnd(0.55, 1)]); for (const [o, lean, h] of stems) B.tube('flat', [0, 0.35, 0.7, 1].map((t) => [-14.48, 0.1 + t * top * h, -(s0 + o * w * 0.18 + (o * 0.3 + lean * 0.35) * w * t)]), 0.016, 4, '#2c261e');
    for (let i = 0; i < n; i++) { const [o, lean, h] = stems[i % 9], t = Math.pow(rnd(), 0.8), g = 0.12 + 0.55 * Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.1)), z = -(s0 + o * w * 0.18 + (o * 0.3 + lean * 0.35) * w * t + (rnd() + rnd() - 1) * g); leaf(B, -14.47 - rnd(0.02, 0.14), 0.1 + t * top * h + rnd(-0.2, 0.2), z, rnd(0.05, 0.1), pick(['#2c3a22', '#36432a', '#424a2c', '#4d3b28', '#2a3325']), 0.35); } }
  for (const [x, s] of [[-18.3, 56.6], [-18.3, 63.9], [-18.4, 71.3], [-22.9, 43.6], [-28.6, 38.4]]) { B.cyl('concrete', 0.36, 0.5, 12, T(x, 0.14, s), '#777d77', 0.42); solidBox(x, s, 0.7, 0.7); for (let i = 0; i < 9; i++) { const a = i * 0.7, l = rnd(0.1, 0.42), h = rnd(0.5, 1.1), P = (t) => [x + Math.cos(a) * l * t, 0.6 + h * t, -s + Math.sin(a) * l * t]; B.bar('flat', P(0), P(1), 0.009, '#3a3226', 4); for (let k = 0; k < 26; k++) { const q = P(rnd(0.3, 1.05)), j = () => (rnd() - 0.5) * 0.26; leaf(B, q[0] + j(), q[1] + j(), q[2] + j(), rnd(0.035, 0.075), pick(['#33452b', '#41512f', '#2b3a26', '#4d5535']), 1); } } }
  // two lamps on wires between the old houses and the new
  for (const [s, west, y0] of [[40, -31, 8.4], [66, -19.24, 8.75]]) { const east = -14.42, sag = 0.09 * (east - west), t = s === 40 ? 0.43 : 0.5, x = east + (west - east) * t, y = 8.2 + (y0 - 8.2) * t - sag * 4 * t * (1 - t) - 0.4; B.cable([east, 8.2, -s], [west, y0, -s], sag, 0.016);
    B.bar('metal', [x, y, -s], [x, y + 0.42, -s], 0.02, '#1b2224', 5); B.cyl('metal', 0.34, 0.2, 14, T(x, y - 0.12, s), '#39443f', 0.06); B.box('glow', 0.2, 0.1, 0.2, T(x, y - 0.1, s), [4.4, 3.1, 1.6]); glows.push({ p: [x, y - 0.2, -s], color: '#ffbe73', size: 2.6, alpha: 0.6 }); lights.push({ p: [x, y - 0.5, -s], color: '#ffb468', intensity: 24, dist: 17 }); }
}
