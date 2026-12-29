// The junction. Plan coordinates (x east, s north), origin = where the reference shot was taken.
import * as THREE from 'three';
import { Batch, Facade, plan, rnd, pick, col } from './build.js';
import { gallery, towerFoot, yardThings } from './kit.js';
import { data, drawing, faces, batches, within, watch, at, foot } from './plan.js';

export const segs = [];          // collision segments [x0,s0,x1,s1]
export const glows = [];         // {p:[x,y,z], color, size, blink?}
export const lights = [];        // {p, color, intensity, dist, flicker?}
export const signs = [];         // consumed by props.js
const walks = [];                // raised pavements as polygons
watch(segs, (q, dx, ds) => [q[0] + dx, q[1] + ds, q[2] + dx, q[3] + ds]); watch(walks, (w, dx, ds) => w.map(([x, s]) => [x + dx, s + ds]));
const nudge = (o, dx, ds) => { o.p = [o.p[0] + dx, o.p[1], o.p[2] - ds]; }; watch(glows, nudge); watch(lights, nudge);

export const T = (x, y, s, ry = 0, rx = 0, rz = 0) =>
  new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')).setPosition(x, y, -s);

export const solid = (pts, closed = true) => {
  for (let i = 0; i < pts.length - (closed ? 0 : 1); i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; segs.push([a[0], a[1], b[0], b[1]]); }
};
export const solidBox = (x, s, w, d, ry = 0) => {
  const c = Math.cos(ry), n = Math.sin(ry);
  solid([[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]].map(([a, b]) => [x + a * c - b * n, s + a * n + b * c]));
};
const inside = (poly, x, s) => {
  let r = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [a, b] = poly[i], [c, d] = poly[j];
    if ((b > s) !== (d > s) && x < (c - a) * (s - b) / (d - b) + a) r = !r;
  }
  return r;
};
export const groundAt = (x, s) => (walks.some((w) => inside(w, x, s)) ? 0.14 : 0);

function shell(B, F, back, h, o = {}) {
  const inner = F.outline(-0.75).concat(back), outer = F.outline(0).concat(back);
  if (o.pass) { // o.pass = [s0, s1, height]: a gateway cut east-west through a plain rectangular house
    const xs = outer.map((p) => p[0]), ss = outer.map((p) => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), a = Math.min(...ss), b = Math.max(...ss), [p, q, t] = o.pass;
    const rect = (s0, s1) => [[x0, s0], [x1, s0], [x1, s1], [x0, s1]], m = (x0 + x1) / 2, L = x1 - x0;
    B.prism('flat', [[x0 + 0.75, a], [x1 - 0.75, a], [x1 - 0.75, b], [x0 + 0.75, b]], t + 0.3, h - 0.05, '#0c0e0f');
    for (const [s0, s1] of [[a, p], [q, b]]) { solid(rect(s0, s1)); B.prism('flat', [[x0 + 0.75, s0], [x1 - 0.75, s0], [x1 - 0.75, s1], [x0 + 0.75, s1]].map(([x, s]) => [x, s === p ? p - 0.1 : s === q ? q + 0.1 : s]), 0, t + 0.3, '#0c0e0f'); }
    for (const [s, k] of [[p, -1], [q, 1]]) { B.box('plaster', L - 1.6, t, 0.12, T(m, t / 2, s + k * 0.06), '#77735f'); B.box('stone', L - 1.62, 0.9, 0.2, T(m, 0.5, s + k * 0.03), '#4a4a45'); }
    B.box('plaster', L - 0.04, 0.16, q - p + 0.2, T(m, t + 0.06, (p + q) / 2), '#6d6957'); for (let x = x0 + 1.2; x < x1; x += 2.2) B.box('stone', 0.3, 0.35, q - p, T(x, t - 0.15, (p + q) / 2), '#55534a');
    B.prism(null, outer, h, h, '#fff', 'roof', '#24282a'); return;
  }
  B.prism('flat', inner, 0, h - 0.05, '#0c0e0f');
  B.prism(null, outer, h, h, '#fff', o.roofMat || 'roof', o.roofCol || '#24282a');
  solid(outer);
}

// -------------------------------------------------------------- the corner building
// The corner is a drum (centre 8.2,24.9 r 4.2) standing proud of both façades and meeting them in a sharp crease.
// blend > 0 rounds the crease off, which only the cornice does.
function drumPlan(blend = 0) {
  const c = [8.2, 24.9], r = 4.2, W = 4.4, a0 = Math.PI - Math.asin(Math.sqrt(r * r - (c[0] - W) ** 2) / r), a1 = 1.5 * Math.PI + Math.acos(3.9 / r);
  const at = (a) => ({ x: c[0] + Math.cos(a) * r, s: c[1] + Math.sin(a) * r, smooth: true }), out = [{ x: W, s: 45 }], k0 = at(a0), k1 = at(a1);
  const bez = (p, q, e) => { for (let i = 0; i <= 8; i++) { const t = i / 8, u = 1 - t; out.push({ x: u * u * p.x + 2 * u * t * q.x + t * t * e.x, s: u * u * p.s + 2 * u * t * q.s + t * t * e.s, smooth: true }); } };
  if (blend) bez({ x: W, s: k0.s + 1.3 }, k0, at(a0 + blend)); else out.push({ x: W, s: k0.s });
  const b0 = a0 + blend, b1 = a1 - blend, n = 22; for (let i = 1; i < n; i++) out.push(at(b0 + (b1 - b0) * i / n));
  if (blend) bez(at(b1), k1, { x: k1.x + 1.3, s: 21 }); else out.push({ x: k1.x, s: 21 });
  out.push({ x: 28.8, s: 21 }); return out;
}
function corner(B) {
  const F = new Facade(B, drumPlan()), K = new Facade(B, drumPlan(0.3)); F.off = 0;
  const D = F.cum[1], X = (x) => F.L - (28.8 - x), DR = D + 8.3, DL = D + 5.0, top = drawing['ne.horn'].height, cream = '#aca792', trim = '#8d8773';
  const draw = drawing['ne.horn'], U = ([face, u]) => (face === 'south' ? F.L - u : face === 'drum' ? D + u : u); faces['ne.horn'] = { F, U };
  const ops = draw.openings.map(({ at: a, v, type, ...o }) => ({ ...o, type, u: U(a), v0: v[0], v1: v[1], ...(type === 'arch' ? { arch: true, depth: o.depth ?? 0.5 } : type === 'window' ? { frame: '#4d4e48' } : {}) }));
  const arches = ops.filter((o) => o.type === 'arch'), doors = ops.filter((o) => o.type === 'door'), wins = ops.filter((o) => o.type === 'window'), W = (u, w, v0, v1) => ({ u, w, v0, v1, frame: '#4d4e48' });
  F.wall(0, F.L, draw.courses.map((c) => [...c.v, c.mat, c.color]), ops);
  wins.forEach((o) => F.trim(o, trim, 'none'));
  // hoods span window pairs
  for (const q of draw.hoods) hood(F, U(q.at), q.w, q.v, trim);
  for (const o of arches) F.voussoirs(o, 0.7, col('#515a5a', rnd(0.92, 1.05)), 'stone', 13);
  // door cases with a small pediment and an oculus
  for (const o of doors) {
    const a = o.u - o.w / 2, b = o.u + o.w / 2, c = '#50575a';
    F.slab('stone', a - 0.28, a, 0, o.v1, 0, 0.08, c); F.slab('stone', b, b + 0.28, 0, o.v1, 0, 0.08, c); F.slab('stone', a - 0.34, b + 0.34, o.v1, o.v1 + 0.42, 0, 0.1, c);
    for (let i = 0; i < 6; i++) { const w = (o.w / 2 + 0.34) * (1 - i / 6); F.slab('stone', o.u - w, o.u + w, o.v1 + 0.42 + i * 0.09, o.v1 + 0.51 + i * 0.09, 0, 0.1, c); }
    const M = F.frame(o.u, o.v1 + 0.62, 0.05).multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2)); B.cyl('flat', 0.16, 0.08, 16, M, '#050606'); B.lathe('stone', [[0.16, 0], [0.16, 0.12], [0.23, 0.12], [0.23, 0]], 16, M, c);
  }
  // plinth, string courses
  const seg = (a, b) => F.slab('stone', a, b, 0, 0.62, 0, 0.12, '#4c5455');
  let u = 0; for (const o of [...arches, ...doors].sort((a, b) => a.u - b.u)) { if (o.u - o.w / 2 - 0.05 > u) seg(u, o.u - o.w / 2 - 0.05); u = o.u + o.w / 2 + 0.05; } seg(u, F.L);
  F.mould('stone', 0, F.L, 4.0, [[-0.1, 0.02, 0.1], [0.02, 0.14, 0.2], [0.14, 0.2, 0.12]], '#5a5a55');
  F.mould('stone', 0, F.L, 4.85, [[-0.12, 0, 0.1], [0, 0.1, 0.17]], '#5e5b50');
  F.mould('stone', 0, F.L, 7.45, [[0, 0.09, 0.07], [0.09, 0.17, 0.13]], '#5e5a4c');
  // green copper cornice over dentils
  F.mould('stone', 0, F.L, top, [[-0.75, -0.62, 0.08], [-0.42, -0.3, 0.14]], '#5d594b');
  K.dentils('stone', 0, K.L, top - 0.3, top - 0.08, 0.36, 0.42, '#6d6857');
  for (let i = 0; i < 5; i++) F.slab('stone', DR + 0.1 - 1.5 + i * 0.3, DR + 0.1 + 1.5 - i * 0.3, 3.9 - (i + 1) * 0.065, 3.9 - i * 0.065, 0, 0.3 - i * 0.045, '#5a5f5c'); // shallow lens under the string course
  for (const [a, b, d] of [[-0.08, 0.06, 0.5], [0.06, 0.18, 0.62], [0.18, 0.3, 0.7]]) K.slab('copper', 0, K.L, top + a, top + b, -0.4, d, '#2f5a45'); K.slab('copper', 0, K.L, 0.3 + top, top + 0.52, -0.4, 0.7, '#2a4e3e', true, -0.1);
  // balconies on the rounded corner
  for (const q of draw.balconies) F.balcony(U(q.from), U(q.to), q.v, q.out, '#77735f');
  // green awning
  { const a = DL - 0.75, b = DL + 0.75, P = (x, v, d) => F.pos(x, v, d), c = '#1d2a23';
    B.quad('metal', P(a, 6.2, 0.85), P(b, 6.2, 0.85), P(b, 6.95, 0.03), P(a, 6.95, 0.03), [0, 0, 1.4, 0, 1.4, 1, 0, 1], c); B.quad('metal', P(a, 6.0, 0.85), P(b, 6.0, 0.85), P(b, 6.2, 0.85), P(a, 6.2, 0.85), 0, c);
    B.quad('metal', P(a, 6.95, 0.03), P(b, 6.95, 0.03), P(b, 6.2, 0.85), P(a, 6.2, 0.85), 0, '#0f1412');
    for (const [e, f] of [[a, 0], [b, 1]]) { const q = [P(e, 6.2, 0.03), P(e, 6.2, 0.85), P(e, 6.95, 0.03), P(e, 6.95, 0.03)]; f ? B.quad('metal', q[1], q[0], q[2], q[3], 0, c) : B.quad('metal', ...q, 0, c); } }
  // bays
  for (const q of draw.bays) bay(B, F, U(q.at), q.w, q.out, ...q.v, q.rows, cream, trim, 'corner');
  // drainpipes
  for (const q of draw.pipes) pipe(B, F, U(q), 0.1, top - 0.1);
  // junction box where the cables land
  const j = X(10.6);
  B.box('metal', 0.62, 0.9, 0.36, F.frame(j + 0.15, 9.85, 0.28), '#444b4c'); B.box('metal', 0.08, 1.9, 0.08, F.frame(j, 10.8, 0.25), '#1a1d1e'); B.box('metal', 0.9, 0.07, 0.07, F.frame(j, 11.5, 0.3), '#1a1d1e');
  for (let i = 0; i < 9; i++) { const a = j + rnd(-0.4, 0.4), b = j + rnd(-0.5, 0.45), v0 = rnd(10.9, 11.6), v1 = rnd(8.2, 9.6), pts = []; for (let k = 0; k <= 8; k++) { const t = k / 8; pts.push(F.pos(a + (b - a) * t + Math.sin(t * 6 + i) * 0.13, v0 + (v1 - v0) * t, 0.1 + Math.sin(t * 3.1) * rnd(0.05, 0.3))); } B.tube('flat', pts, 0.014, 4, '#0b0c0d'); }
  const cab = []; for (let k = 0; k <= 26; k++) { const t = k / 26; cab.push(F.pos(j - 0.4 + t * 13.5, 7.42 - 0.05 * Math.sin(t * 20), 0.17)); } B.tube('flat', cab, 0.018, 4, '#0c0d0e');
  shell(B, F, [[28.8, 45]], top);
  // ---- brutalist superstructure
  const C = '#7b8483', G = new Facade(B, plan([[4.7, 45], [4.7, 25.2], [6.0, 21.9], [16.0, 21.9]])), gl = G.L, sx = (x) => gl - (16 - x), h = 21.6;
  const slit = (q, w, v0, v1) => ({ u: q, w, v0, v1, kind: 'dark', depth: 0.8, color: '#0b0e10' });
  G.wall(0, gl, [[top - 0.2, h, 'concrete', C]], [
    slit(sx(9.75), 2.3, 16.5, 17.35), slit(sx(12.7), 2.3, 16.5, 17.35), slit(sx(9.75), 2.3, 19.3, 20.1), slit(sx(12.7), 2.3, 19.3, 20.1),
    ...[21.5].flatMap((q) => [W(q, 1.0, 15.9, 17.7), W(q, 1.0, 18.7, 20.5)]), ...[3, 7, 11, 15].flatMap((q) => [slit(q, 2.6, 16.5, 17.4), slit(q, 2.6, 19.3, 20.1)])]);
  for (const [q, w, v] of [[9.75, 2.3, 17.35], [12.7, 2.3, 17.35], [9.75, 2.3, 20.1], [12.7, 2.3, 20.1]]) for (const k of [-0.4, 0.4]) G.slab('flat', sx(q) + k * w - 0.03, sx(q) + k * w + 0.03, v - 0.85, v, -0.5, -0.42, '#20272a');
  G.slab('concrete', 0, gl, 18.15, 18.3, 0, 0.012, C); G.slab('concrete', 0, gl, h - 0.05, h + 0.5, -0.35, 0.02, C);
  B.prism('flat', G.outline(-1).concat([[16, 45]]), top, h - 0.1, '#0a0c0d', 'concrete', '#3c4345');
  for (const q of [14.55, 14.95, 15.35]) { B.cyl('metal', 0.17, 6.3, 12, T(q, top + 0.5, 21.62), '#30373b'); for (let v = 16.4; v < 21.5; v += 1.6) B.cyl('metal', 0.21, 0.1, 12, T(q, v, 21.62), '#262c2f'); B.lathe('metal', [[0.17, 0], [0.24, 0.05], [0.24, 0.2], [0, 0.26]], 12, T(q, 21.8, 21.62), '#30373b'); }
  const block = (x0, x1, s0, s1, y0, y1, c = C) => B.box('concrete', x1 - x0, y1 - y0, s1 - s0, T((x0 + x1) / 2, (y0 + y1) / 2, (s0 + s1) / 2), c);
  block(16, 17.8, 21.7, 30, top, 21.2); block(16.4, 17.4, 21.6, 21.72, 15.8, 18.6, '#4a5254');
  for (let v = 15.95; v < 18.5; v += 0.22) B.box('metal', 0.9, 0.05, 0.08, T(16.9, v, 21.56), '#252b2d');
  block(17.8, 22.6, 25.5, 40, top, 19.2, '#525b5e'); block(22.6, 28.3, 21.9, 34, top, 20.2);
  for (const v of [16.6, 18.5]) { B.box('flat', 3.0, 0.75, 0.1, T(25.3, v, 21.88), '#0a0d0e'); B.box('concrete', 3.3, 0.14, 0.3, T(25.3, v + 0.45, 21.85), C); }
  block(22.4, 23.1, 21.6, 22.2, top, 20.5); block(27.7, 28.4, 21.6, 22.2, top, 20.5);
  // rusted gantry slung between the blocks
  B.box('metal', 4.8, 1.5, 2.2, T(20.2, 18.9, 23.6), '#3f3a36'); B.box('metal', 5.0, 0.16, 2.5, T(20.2, 18.05, 23.5), '#3c2f29'); B.box('metal', 5.0, 0.12, 2.5, T(20.2, 19.75, 23.5), '#33302e');
  for (let x = 17.95; x < 22.5; x += 0.55) B.box('metal', 0.09, 1.5, 0.1, T(x, 18.9, 22.45), '#2c2624');
  B.bar('metal', [18, 17.2, -22.6], [22.5, 17.2, -22.6], 0.13, '#4d3328'); B.bar('metal', [18, 16.7, -22.8], [22.5, 16.7, -22.8], 0.09, '#30373b');
  for (const x of [18.6, 19.9, 21.2]) { B.box('metal', 1.0, 0.8, 0.7, T(x, 15.9, 23.2), '#535c5e'); B.lathe('flat', [[0, 0], [0.3, 0], [0.3, 0.02], [0, 0.02]], 16, T(x, 15.9, 22.84, 0, Math.PI / 2), '#0a0b0c'); }
  // roof antennas and the orange work lamp
  mast(B, 8.0, 23.4, h + 0.4, 4.8); mast(B, 12.2, 23.2, h + 0.4, 3.4); mast(B, 9.0, 23.8, h + 0.4, 3); dish(B, 11.6, 24.5, h + 0.8, 0.5, 0.4);
  B.box('metal', 0.12, 1.25, 0.12, T(23.2, 20.75, 22.6), '#222'); glows.push({ p: [23.2, 21.6, -22.4], color: '#ff7a2a', size: 3.6 }, { p: [23.2, 21.6, -22.4], color: '#ffd09a', size: 0.8 });
  B.box('glow', 0.14, 0.34, 0.14, T(23.2, 21.5, 22.6), [6, 2.2, 0.7]); lights.push({ p: [23.2, 22.3, -21.5], color: '#ff8036', intensity: 16, dist: 14 });
  B.box('glow', 0.2, 0.1, 0.2, T(12.5, 22.2, 26), [5, 2.6, 0.9]); B.bar('metal', [12.5, 21.4, -26], [12.5, 22.2, -26], 0.04, '#222'); lights.push({ p: [18.5, 48, -46.5], color: '#ff9440', intensity: 330, dist: 26 }); // floods the tower foot
  return F;
}
const hood = (F, u, w, v, c) => { F.slab('stone', u - w / 2 + 0.05, u + w / 2 - 0.05, v + 0.32, v + 0.4, 0, 0.12, c); F.slab('stone', u - w / 2, u + w / 2, v + 0.4, v + 0.5, 0, 0.2, c); for (const k of [-1, 1]) F.slab('stone', u + k * (w / 2 - 0.15) - 0.08, u + k * (w / 2 - 0.15) + 0.08, v + 0.1, v + 0.32, 0, 0.12, c); };
// a drainpipe, moved to the nearest strip of wall that is free of doors and windows
const pipe = (B, F, u, v0, v1, c = '#272d30') => {
  const clear = (q, m) => q > 0.12 && q < F.L - 0.12 && !(F.drawn || []).some((d) => d.openings.some((o) => Math.abs(q - o.u) < o.w / 2 + m && v1 > o.v0 && v0 < o.v1));
  search: for (const m of [0.2, 0.1]) for (let i = 0; i < 120; i++) { const q = u + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.05; if (clear(q, m)) { u = q; break search; } }
  (F.pipes ||= []).push([u, v0, v1]); const a = F.pos(u, v0, 0.14), b = F.pos(u, v1, 0.14); B.bar('metal', a, b, 0.065, c, 8); for (let v = v0 + 1; v < v1; v += 2.6) F.slab('metal', u - 0.1, u + 0.1, v, v + 0.06, 0, 0.22, c); };

function bay(B, F, u, w, d, v0, v1, rows, c, trim, mat, arch) {
  const sp = Math.min(0.9, w * 0.22), a = F.pos(u - w / 2, 0, 0), b = F.pos(u - w / 2 + sp, 0, d), e = F.pos(u + w / 2 - sp, 0, d), f = F.pos(u + w / 2, 0, 0);
  const G = new Facade(B, plan([a, b, e, f].map((p) => [p[0], -p[2]]))), L1 = G.cum[1], L2 = G.cum[2], m = (L1 + L2) / 2; G.off = F.off + u - w / 2;
  const ops = rows.flatMap(([p, q]) => [{ u: L1 / 2, w: 0.75, v0: p, v1: q, arch }, { u: m - 0.68, w: 0.9, v0: p, v1: q, arch }, { u: m + 0.68, w: 0.9, v0: p, v1: q, arch }, { u: L2 + (G.L - L2) / 2, w: 0.75, v0: p, v1: q, arch }]).map((o) => ({ ...o, frame: '#4d4e48', depth: 0.18 }));
  G.wall(0, G.L, [[v0, v1, mat, c]], ops);
  for (const [p] of rows) G.mould('stone', 0, G.L, p, [[-0.22, -0.12, 0.05], [-0.12, 0, 0.14]], trim);
  for (const [, q] of rows) G.mould('stone', 0, G.L, q, [[0.2, 0.3, 0.06], [0.3, 0.4, 0.12]], trim);
  G.mould('stone', 0, G.L, v1, [[-0.05, 0.1, 0.18], [0.1, 0.22, 0.3]], trim);
  const poly = G.outline(0.02); B.prism(null, poly, v1 + 0.22, v1 + 0.22, trim, 'copper', '#2c4a3c');
  // stepped corbel below
  for (let i = 0; i < 6; i++) { const k = 1 - i / 6.5; F.slab('stone', u - w / 2 * (0.55 + 0.42 * k), u + w / 2 * (0.55 + 0.42 * k), v0 - (i + 1) * 0.13, v0 - i * 0.13, 0, (d - 0.02) * k * 0.96, trim); }
  F.slab('stone', u - w / 2 + sp * 0.9, u + w / 2 - sp * 0.9, v0, v0 + 0.04, 0, d - 0.02, trim);
}
function mast(B, x, s, y, h, red) {
  B.bar('flat', [x, y, -s], [x, y + h, -s], 0.05, '#15191b'); B.bar('flat', [x + 0.4, y, -s], [x + 0.4, y + h * 0.7, -s], 0.03, '#15191b');
  for (let i = 0; i < 4; i++) { const v = y + h * (0.3 + 0.17 * i), l = rnd(0.35, 0.8); B.bar('flat', [x - l, v, -s], [x + l, v, -s], 0.02, '#15191b', 4); B.box('metal', 0.16, rnd(0.5, 0.9), 0.12, T(x + pick([-1, 1]) * l * 0.8, v, s - 0.1), '#646e70'); }
  if (red) { B.box('glow', 0.25, 0.25, 0.25, T(x, y + h, s), [5, 0.3, 0.2]); glows.push({ p: [x, y + h, -s], color: '#ff2a1c', size: 5, blink: rnd(6) }); }
}
const dish = (B, x, s, y, r, ry) => { B.lathe('metal', [[0, 0], [r * 0.6, r * 0.1], [r, r * 0.34], [r * 0.97, r * 0.36], [r * 0.58, r * 0.14], [0, r * 0.04]], 18, T(x, y, s, ry, 1.2), '#7a8486'); B.bar('flat', [x, y - 1, -s], [x, y, -s], 0.05, '#1a1d1f'); };
function lattice(B, x, s, y, h, w = 1) {
  const c = '#1f2628', P = (i, j, t) => [x + i * w * (1 - t * 0.7) / 2, y + h * t, -(s + j * w * (1 - t * 0.7) / 2)], q = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  for (const [i, j] of q) B.bar('flat', P(i, j, 0), P(i, j, 1), 0.07, c, 4);
  const n = Math.round(h / 1.4); for (let k = 0; k < n; k++) for (let e = 0; e < 4; e++) { const a = q[e], b = q[(e + 1) % 4]; B.bar('flat', P(...a, k / n), P(...b, (k + 1) / n), 0.04, c, 4); B.bar('flat', P(...a, k / n), P(...b, k / n), 0.04, c, 4); }
  for (let k = 0; k < 3; k++) dish(B, x + pick([-0.7, 0.7]), s - 0.6, y + h * (0.4 + k * 0.2), 0.75, rnd(-1, 1));
}

// -------------------------------------------------------------- densification
// One or two new storeys set down on an old roof, set back from the cornice and never quite matching it.
function addition(B, F0, back, y, o) {
  const inset = o.inset ?? 0.55, n = o.n || 1, fh = 3.05, h = y + n * fh + 0.4, metal = o.style === 'metal';
  const F = new Facade(B, F0.v.map((p, i) => ({ x: p.x - F0.mit[i][0] * inset, s: p.s - F0.mit[i][1] * inset, smooth: p.smooth })));
  const mat = metal ? 'roof' : 'concrete', c = o.col || (metal ? '#4d5a5c' : '#8b9698'), ops = [];
  for (let i = 0; i < F.sn.length; i++) {
    const a = F.cum[i], L = F.cum[i + 1] - a; if (L < 3) continue; const k = Math.max(1, Math.round(L / (metal ? 2.9 : 3.9)));
    for (let j = 0; j < k; j++) for (let f = 0; f < n; f++) {
      if (rnd() < 0.12) continue; const u = a + L * (j + 0.5) / k, v = y + f * fh, lit = rnd() < 0.06 ? [1.3, 0.8, 0.4] : null;
      ops.push(metal ? { u, w: 1.9, v0: v + 1.0, v1: v + 2.45, mull: 2, transom: 0, frame: '#1f2526', depth: 0.12, lit } : { u, w: 2.5, v0: v + 1.35, v1: v + 2.2, kind: lit ? 'win' : 'dark', color: '#0b0e10', depth: 0.6, lit, frame: '#20272a', transom: 0 });
    }
  }
  F.wall(0, F.L, [[y - 0.1, h, mat, c]], ops);
  for (let f = 0; f <= n; f++) F.slab(metal ? 'metal' : 'concrete', 0, F.L, y + f * fh, y + f * fh + 0.2, 0, metal ? 0.1 : 0.16, metal ? '#2b3436' : c);
  F.slab('concrete', 0, F.L, h - 0.1, h + 0.35, -0.3, 0.08, c);
  for (let u = 1; u < F.L - 0.5; u += 3.1) F.slab('metal', u - 0.08, u + 0.08, y - 0.35, y + 0.085, -0.2, inset + 0.15, '#262d2f'); // the steel it sits on
  for (let u = rnd(1, 3); u < F.L - 1; u += rnd(4, 7)) { // retrofit: condensers, ducts, pipes
    const r = rnd(); if (r < 0.45) { const v = y + 0.57 + fh * Math.floor(rnd(n)); B.box('metal', 0.9, 0.7, 0.4, F.frame(u, v, 0.25), '#69736f'); B.lathe('flat', [[0, 0], [0.25, 0], [0, 0.01]], 14, F.frame(u, v, 0.46).multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2)), '#0b0d0e'); }
    else if (r < 0.8) for (const k of [0, 0.3]) B.bar('metal', F.pos(u + k, y - 0.2, 0.2), F.pos(u + k, h + rnd(0.4, 1), 0.2), 0.11, '#30383b', 8); else B.box('metal', 0.6, h - y - 0.04, 0.45, F.frame(u, (y + h) / 2, 0.2), '#4a4038');
  }
  B.prism('flat', F.outline(-0.9).concat(back), y - 0.2, h - 0.05, '#0c0e0f', 'concrete', '#3c4345'); B.prism(null, F.outline(0).concat(back), h, h, '#fff', 'concrete', '#3c4345');
  const q = F.pos(F.L * rnd(0.3, 0.7), 0, -2.2); mast(B, q[0], -q[2], h, rnd(2.5, 4.5)); const r = F.pos(F.L * rnd(0.15, 0.85), h + 0.9, -2.6); B.cyl('metal', 0.8, 1.9, 14, T(r[0], h, -r[2]), '#4b4f4a');
}
// plain rendered wall facing a courtyard
function yardWall(B, pts, h, c, o = {}) {
  const F = new Facade(B, plan(pts)), ops = [], L = F.L, k = Math.max(1, Math.round(L / 2.9));
  for (let j = 0; j < k; j++) { const u = L * (j + 0.5) / k; if (o.open && Math.abs(u - o.open.u) < o.open.w / 2 + 0.8) { for (let v = 5.3; v + 1.9 < h; v += 3.3) ops.push({ u, w: 1, v0: v, v1: v + 1.6, depth: 0.2 }); continue; }
    for (let f = 0, v = 1.6; v + 2 < h; v += 3.3, f++) ops.push({ u, w: 1, v0: v, v1: v + 1.6, depth: 0.2, frame: '#3a3d3a', lit: rnd() < 0.07 ? [1.5, 0.9, 0.42] : null }); }
  if (o.open) ops.push(o.open);
  F.wall(0, L, [[0, h, 'plaster', c]], ops); ops.forEach((w) => w.kind !== 'open' && F.slab('stone', w.u - 0.6, w.u + 0.6, w.v0 - 0.1, w.v0, 0, 0.12, '#55534a')); F.slab('stone', 0, L, 0, 0.9, 0, 0.06, '#4b4d49'); if (o.open) F.slab('stone', o.open.u - o.open.w / 2, o.open.u + o.open.w / 2, 4.5, 4.8, 0, 0.14, '#55534a');
  F.slab('copper', 0, L, h - 0.05, h + 0.2, -0.2, 0.35, '#2c3330'); for (let u = L / k; u < L - 1; u += L / k * 2) pipe(B, F, u, 0.1, h); return F;
}

// -------------------------------------------------------------- generic street building
function block(B, o) {
  const F = new Facade(B, plan(o.pts)), g = o.gh ?? 4.2, fh = o.fh ?? 3.3, n = o.n ?? 4, h = o.h ?? g + fh * n + 0.7, tr = o.trim || '#7c796c', [ww, wh] = o.win || [1.1, 1.9];
  const ops = [], ups = [], ar = [];
  for (let i = 0; i < F.sn.length; i++) {
    const a = F.cum[i], L = F.cum[i + 1] - a; if (L < 2.2 && !o.tight) continue;
    const k = Math.max(1, Math.round(L / (o.pitch || 2.7))), pu = o.pass && Math.abs(o.pts[0][1] - (o.pass[0] + o.pass[1]) / 2);
    for (let j = 0; j < k; j++) {
      const u = a + L * (j + 0.5) / k, gap = o.pass && Math.abs(u - pu) < 3.1;
      for (let f = 0; f < n; f++) { const v0 = g + 0.95 + f * fh, arch = o.archRow === f, w = { u, w: ww, v0, v1: v0 + wh, arch, rise: arch ? ww * 0.5 : 0, frame: o.frame || '#2b2d2c', depth: 0.24, lit: o.dark ? null : rnd() < (o.lit ?? 0.012) ? pick([[1.5, 0.85, 0.35], [0.9, 0.75, 0.5]]) : null }; ops.push(w); ups.push(w); }
      if (o.shop !== false && !gap) { const w = Math.min(L / k - 0.9, 1.9), r = rnd(), q = { u, w, v0: 0.14, v1: g - 1, arch: true, depth: 0.45, ...(r < 0.3 ? { kind: 'dark' } : r < 0.55 ? { kind: 'door', color: pick(['#252b2d', '#2d2a25', '#26332f']) } : r < 0.75 ? { kind: 'board', color: '#4d4230' } : { kind: 'win' }) }; ops.push(q); ar.push(q); }
    }
  }
  for (const w of o.extra || []) { ops.push(w); ups.push(w); }
  if (o.pass) { const w = { u: Math.abs(o.pts[0][1] - (o.pass[0] + o.pass[1]) / 2), w: o.pass[1] - o.pass[0], v0: 0, v1: g - 0.25, arch: true, rise: 0.9, kind: 'open', depth: 0.8 }; ops.push(w); ar.push(w); }
  F.wall(0, F.L, [[0, g, o.gmat || 'ashlar', o.gcol || '#4a4a45'], ...(o.mid ? [[g, o.mid, 'ashlar', o.midCol || o.gcol]] : []), [o.mid || g, h, o.mat || 'plaster', o.col]], ops);
  const st = o.hood || 'plain'; ups.forEach((w) => F.trim(w, tr, w.arch ? 'none' : st));
  if (o.vous !== false) { ar.forEach((w) => F.voussoirs(w, 0.42, col(o.gcol || '#4a4a45', 0.95), 'stone', 9)); ups.filter((w) => w.arch).forEach((w) => F.voussoirs(w, 0.32, tr, o.mat === 'brick' ? 'brick' : 'stone', 9)); }
  F.mould('stone', 0, F.L, g, [[-0.2, 0, 0.09], [0, 0.14, 0.2], [0.14, 0.22, 0.12]], tr);
  if (o.mid) F.mould('stone', 0, F.L, o.mid, [[-0.3, -0.12, 0.12], [-0.12, 0.08, 0.34], [0.08, 0.2, 0.22]], tr);
  if (o.strings) for (let f = 1; f < n; f++) F.mould('stone', 0, F.L, g + f * fh + 0.35, [[0, 0.1, 0.09]], tr);
  F.mould('stone', 0, F.L, h, [[-0.75, -0.62, 0.08], [-0.5, -0.38, 0.12]], tr); F.dentils('stone', 0, F.L, h - 0.38, h - 0.1, (o.over ?? 0.6) * 0.8, 0.55, tr);
  const ov = o.over ?? 0.6; F.mould('stone', 0, F.L, h, [[-0.1, 0.05, ov * 0.85], [0.05, 0.2, ov], [0.2, 0.32, ov * 1.1]], tr);
  if (o.roof !== 'flat') { // steep metal roof
    const r = o.rh ?? 2.6, c = o.roofCol || '#25292b'; F.slab('roof', 0, F.L, h + 0.3, h + 0.3 + r, -r * 0.9, 0.3, c, true, -r * 0.75);
    for (let q = 2; q < F.L - 1.5; q += 5.4) { const M = F.frame(q, h + 1.35, -0.75); B.box('roof', 1.3, 1.7, 1.5, M, c); B.box('glass', 0.8, 1.0, 0.04, F.frame(q, h + 1.35, 0.02), '#12171a'); B.box('stone', 1.5, 0.12, 1.7, F.frame(q, h + 2.25, -0.75), tr); }
    const e = F.outline(-r * 0.8).concat(o.back); B.prism('flat', e, h, h + r + 0.25, '#15181a', 'roof', c);
    for (let q = 1.5; q < F.L; q += 7) B.box('brick', 1.1, 2.4, 0.8, F.frame(q, h + r + 0.8, -3.2), '#4d3a32');
  }
  for (const q of o.pipes || [0.4]) pipe(B, F, q, 0.1, h - 0.1);
  if (o.add) addition(B, F, o.back, h + 0.35, o.add);
  shell(B, F, o.back, h, o); return F;
}

// -------------------------------------------------------------- white building with the dome
function white(B) {
  const F = new Facade(B, plan([[28.8, 21], [52, 21, 3.6], [52, 40]])), h = 18.6, c = '#bcc0b8', t = '#999c94', ops = [], up = [], ar = [];
  for (let i = 0; i < 7; i++) { const q = { u: 2.6 + i * 2.95, w: 2.0, v0: 0.14, v1: 3.95, arch: true, depth: 0.7, kind: i % 3 === 1 ? 'dark' : i % 3 === 2 ? 'board' : 'win', color: i % 3 === 2 ? '#37312a' : '#0b0f10' }; ops.push(q); ar.push(q); }
  for (let i = 0; i < 9; i++) { const u = 1.9 + i * 2.62; for (const k of [-0.55, 0.55]) for (const [a, b, r] of [[5.4, 7.6], [9.0, 11.3, 1], [12.6, 14.4], [15.4, 17.0]]) { const w = { u: u + k, w: 0.82, v0: a, v1: b, arch: !!r, frame: '#494d4c' }; ops.push(w); up.push(w); } }
  for (let i = 0; i < 5; i++) for (const [a, b, r] of [[5.4, 7.6], [9.0, 11.3, 1], [12.6, 14.4], [15.4, 17.0]]) { const w = { u: 28.4 + i * 2.6, w: 1.1, v0: a, v1: b, arch: !!r, frame: '#494d4c' }; if (w.u < F.L - 1) { ops.push(w); up.push(w); } }
  F.wall(0, F.L, [[0, 4.7, 'ashlar', '#5d625f'], [4.7, h, 'plaster', c]], ops);
  up.forEach((w) => F.trim(w, t, w.arch ? 'none' : 'plain')); up.filter((w) => w.arch).forEach((w) => F.voussoirs(w, 0.2, t, 'stone', 7)); ar.forEach((w) => F.voussoirs(w, 0.36, '#666b67', 'stone', 11));
  ar.forEach((w) => { for (const k of [-1, 1]) { const u = w.u + k * 1.23; F.slab('stone', u - 0.2, u + 0.2, 0.14, 2.7, 0, 0.22, '#7a7f7a'); F.slab('stone', u - 0.26, u + 0.26, 2.7, 2.95, 0, 0.3, '#7a7f7a'); } });
  F.mould('stone', 0, F.L, 4.7, [[-0.2, 0, 0.12], [0, 0.18, 0.28]], t); F.mould('stone', 0, F.L, 8.1, [[0, 0.14, 0.12]], t); F.mould('stone', 0, F.L, 12.0, [[0, 0.12, 0.12]], t);
  F.mould('stone', 0, F.L, h, [[-0.6, -0.45, 0.1], [-0.15, 0.05, 0.5], [0.05, 0.25, 0.7]], t); F.dentils('stone', 0, F.L, h - 0.42, h - 0.16, 0.42, 0.5, t);
  const G = '#3e4240'; F.balcony(1.0, 3.7, 8.95, 0.95, G); F.balcony(13.9, 17.2, 8.95, 0.9, G); F.balcony(17.8, 20.6, 8.95, 0.9, G); F.balcony(13.9, 19.2, 12.5, 0.8, G);
  bay(B, F, 9.6, 5.2, 1.2, 5.0, 17.6, [[5.4, 7.6], [9.0, 11.2], [12.6, 14.4], [15.4, 17.0]], c, t, 'plaster');
  F.balcony(7.6, 11.6, 8.95, 2.0, G);
  // mansard, gable, finials, domes
  const R = '#22282a'; F.slab('roof', 0, F.L, h + 0.2, h + 3.4, -3, 0.2, R, true, -1.2); B.prism('flat', F.outline(-1.4).concat([[28.8, 40]]), h, h + 3.3, '#111', 'roof', R);
  const fin = (x, y, s, k = 1) => B.lathe('copper', [[0.16 * k, 0], [0.1 * k, 0.3 * k], [0.26 * k, 0.55 * k], [0.08 * k, 0.8 * k], [0.05 * k, 1.4 * k], [0, 1.7 * k]], 8, T(x, y, s), '#26302e');
  const gable = (u, w, y, H) => { for (let i = 0; i < 9; i++) { const k = 1 - i / 9, e = w / 2 * (0.2 + 0.8 * Math.pow(k, 0.7)); F.slab('stone', u - e, u + e, y + i * H / 9, y + (i + 1) * H / 9, -1.6, 0.19 + i * 0.004, '#3b4140'); } const p = F.pos(u, 0, -0.5); fin(p[0], y + H, -p[2], 1.1); for (const k of [-1, 1]) { const q = F.pos(u + k * w * 0.46, 0, -0.4); fin(q[0], y + 0.6, -q[2], 0.8); } F.slab('glass', u - 0.5, u + 0.5, y + 0.8, y + 2, 0.1, 0.17, '#0f1417'); };
  gable(9.6, 5.2, h + 0.2, 4.4); gable(2.0, 2.4, h + 0.2, 2.4); gable(16.5, 2.4, h + 0.2, 2.3);
  B.lathe('stone', [[3.7, 0], [3.7, 1.6], [3.95, 1.7], [3.95, 2.0]], 30, T(48.4, h, 24.6), '#555b59');
  B.lathe('roof', [[3.9, 0], [3.85, 1.2], [3.4, 2.5], [2.5, 3.6], [1.3, 4.3], [0, 4.6]], 30, T(48.4, h + 2, 24.6), '#2c3335'); fin(48.4, h + 6.5, 24.6, 1.3);
  B.lathe('stone', [[1.2, 0], [1.2, 3], [1.45, 3.1]], 12, T(43.2, h + 1.5, 24), '#4b5250'); B.lathe('copper', [[1.45, 0], [1.7, 0.6], [1.5, 1.3], [0.8, 1.9], [0.25, 2.3], [0.2, 2.9], [0.32, 3.1], [0, 3.4]], 16, T(43.2, h + 4.6, 24), '#44836f');
  B.bar('flat', [43.2, h + 7.8, -24], [43.2, h + 9.8, -24], 0.05, '#1a2422'); B.bar('flat', [42.7, h + 9.1, -24], [43.7, h + 9.1, -24], 0.05, '#1a2422');
  pipe(B, F, 0.35, 0.1, h); pipe(B, F, 12.7, 0.1, h); shell(B, F, [[28.8, 40]], h); return F;
}

// -------------------------------------------------------------- towers
function towerFace(B, F, u0, parts, y0, h, c, fl = 3.3) {
  let u = u0;
  for (const [type, w, d = 0] of parts) {
    const a = u, b = u + w; u = b;
    if (type === 'blank') F.face('concrete', a, b, y0, h, 0, c);
    else if (type === 'shaft') { F.face('concrete', a, b, y0, h, 0, c); F.slab('concrete', a, b, y0, h + d * 0.8, 0, d, c); }
    else if (type === 'slots' || type === 'ledges') {
      const out = type === 'ledges' ? 0.9 : 0; F.face('flat', a, b, y0, h, -1.7, '#0b0e10');
      F.slab('concrete', a - 0.02, a + 0.02, y0, h, -1.7, 0, c); F.slab('concrete', b - 0.02, b + 0.02, y0, h, -1.7, 0, c);
      for (let y = y0; y < h; y += fl) {
        F.slab('concrete', a, b, y, Math.min(h, y + fl * 0.46), -1.7, out, c);
        if (rnd() < 0.13 && y > 20 && y + fl < h) { const q = rnd(a + 0.5, b - 0.5), p = F.pos(q, y + fl * 0.82, -0.6); F.slab('glow', q - 0.3, q + 0.3, y + fl * 0.86, y + fl + 0.02, -0.9, -0.5, [5, 2.8, 1]); glows.push({ p, color: '#ff9a42', size: 3.4 }); }
        else if (rnd() < 0.4) { const q = rnd(a, b - 1.6); if (y + fl < h) F.slab('glass', q, q + 1.4, y + fl * 0.45, y + fl * 0.95, -1.7, -1.6, '#1a2226'); }
      }
      if (type === 'ledges') for (let q = a; q <= b; q += 4.6) F.slab('concrete', q - 0.14, q + 0.14, y0, h, -1.7, 0.7, c);
    } else if (type === 'duct') {
      F.face('concrete', a, b, y0, h, 0, c); const r = w * 0.46, m = (a + b) / 2, bot = Math.max(y0, h * d);
      for (let y = bot; y < h + 1; y += 3.6) B.lathe('concrete', [[r * 0.9, 0], [r, 0.25], [r, 3.2], [r * 0.9, 3.6]], 10, F.frame(m, y, 0), '#59646a', -Math.PI / 2, Math.PI / 2);
      B.lathe('concrete', [[0, -2.2], [r * 0.55, -1.8], [r * 0.85, -0.9], [r * 0.9, 0]], 10, F.frame(m, bot, 0), '#59646a', -Math.PI / 2, Math.PI / 2);
    }
  }
}
function towers(B) {
  const c = '#69716f';
  within('ne.tower1', () => { // central monolith, runs out of the top of the frame
    const F = new Facade(B, plan(foot('ne.tower1').pts)), h = 92;
    towerFace(B, F, 0, [['ledges', 23], ['blank', 3]], 8, h, c); towerFace(B, F, 26, [['blank', 6.6], ['shaft', 4.4, 1.3], ['slots', 4.6], ['shaft', 2.6, 1.3], ['duct', 3.8, 0.57], ['blank', 4]], 8, h, c); towerFace(B, F, 52, [['blank', 5], ['slots', 7], ['shaft', 3, 1.2], ['slots', 8], ['blank', 3]], 8, h, c);
    B.prism('concrete', F.outline(-1.75), 0, h, '#6b7577', 'concrete', c); dish(B, 26, 48, 56, 1.3, 0.2); B.bar('metal', [26, 55.9, -47.9], [26, 55.9, -50.1], 0.06, '#2a3133'); solid(F.outline(-1.75));
    B.box('concrete', 26, 0.7, 26, T(30, 7.7, 63), '#6b7577'); // the slab over the yard, on fat columns
    for (const [x, s] of [[17.6, 50.6], [24.2, 50.6], [30.8, 50.6], [37.4, 50.6], [42.4, 50.6], [17.6, 57], [17.6, 63.5], [17.6, 70], [42.4, 57], [42.4, 63.5], [42.4, 70]]) { B.box('concrete', 1.1, 7.4, 1.1, T(x, 3.7, s), '#7b8587'); solidBox(x, s, 1.1, 1.1); }
    for (let x = 20.5; x < 42; x += 6.6) { B.box('metal', 1.9, 0.12, 0.22, T(x, 7.28, 51), '#2a3133'); B.box('glow', 1.7, 0.05, 0.14, T(x, 7.2, 51), [3.2, 3.6, 3.3]); }
    B.box('glow', 3.4, 2.5, 0.06, T(27.5, 1.45, 51.72), [1.0, 0.62, 0.28]); for (const x of [25.75, 26.6, 27.5, 28.4, 29.25]) B.box('metal', 0.1, 2.7, 0.14, T(x, 1.45, 51.68), '#1b2123'); B.box('metal', 3.7, 0.5, 0.5, T(27.5, 2.95, 51.6), '#262d2f');
    lights.push({ p: [27.5, 3.6, -49.5], color: '#ffb066', intensity: 26, dist: 14 }, { p: [16, 6.6, -49], color: '#d3efe2', intensity: 34, dist: 18 }, { p: [8.5, 3.6, -49.5], color: '#ff9f55', intensity: 9, dist: 9 });
    for (const [x, s] of [[14, 56], [14, 58.2], [47, 46.2]]) { B.box('metal', 1.1, 1.7, 1.7, T(x, 1.0, s), '#4a5557'); solidBox(x, s, 1.1, 1.7); } for (let v = 3; v < 60; v += 3.3) B.box('metal', 0.5, 0.12, 1.1, T(16.85, v + 5, 52), '#30383a');
  });
  within('ne.tower2', () => { const F = new Facade(B, plan(foot('ne.tower2').pts)), h = 72;
    towerFace(B, F, 0, [['blank', 9], ['shaft', 5, 2.4], ['blank', 7]], 8, h, c); towerFace(B, F, 21, [['blank', 4], ['slots', 6.6], ['duct', 4, 0.2], ['ledges', 11.4]], 8, h - 4, c); towerFace(B, F, 47, [['ledges', 21]], 8, h - 4, c);
    B.prism('concrete', F.outline(-1.75), 0, h - 4, '#333', 'concrete', c); B.box('concrete', 9, 8, 12, T(63, h - 1, 54), c); B.box('concrete', 5, 6, 7, T(76, h - 2, 52), c);
    lattice(B, 63, 50, h + 3, 7.5, 1.6); mast(B, 72, 47, h - 4, 7); mast(B, 80, 47, h - 4, 6); dish(B, 83, 46, h - 3, 1.4, -0.3); glows.push({ p: [57.2, 60, -47.5], color: '#ff2a1c', size: 6, blink: 1.2 }); B.box('glow', 0.4, 0.4, 0.4, T(57.81, 60, 47.5), [6, 0.4, 0.2]);
    // skybridge
    B.box('concrete', 17, 4.2, 5, T(50.5, 58, 56), c); for (let x = 43; x < 58.5; x += 2) B.box('concrete', 0.3, 4.9, 5.5, T(x, 58, 56), c); B.box('flat', 15, 1.1, 0.1, T(50.5, 58.7, 53.4), '#0b0e10'); });
  within('nw.tower', () => { // west tower, turned off the grid
    const P = (x, z) => [0.888 * x - 0.46 * z, -0.46 * x - 0.888 * z], F = new Facade(B, plan(foot('nw.tower').pts)), h = 73, L = F.cum, up = 20.2; // it stands on a foot in the yard and hangs over two old houses
    towerFace(B, F, 0, [['blank', L[1]]], up, h, c); towerFace(B, F, L[1], [['slots', 6.5], ['shaft', 4, 1.2], ['blank', L[2] - L[1] - 10.5]], up, h, c); towerFace(B, F, L[2], [['blank', 6], ['ledges', 14], ['shaft', 4.5, 2], ['ledges', L[3] - L[2] - 24.5]], up, h, c); { const o = F.outline(0).map(([x, s]) => [x, up, -s]); B.quad('concrete', o[3], o[2], o[1], o[0], [0, 0, 36, 0, 36, 16, 0, 16], '#59625f'); } towerFoot(B, up);
    B.prism('concrete', F.outline(-1.75), 0, h, '#333', 'concrete', c); const q = P(-51, -67); lattice(B, q[0], q[1], h, 8, 1.7); mast(B, ...P(-58, -69), h, 6); mast(B, ...P(-65, -70), h, 5); const r = P(-50.6, -64.4); glows.push({ p: [r[0], h - 6, -r[1]], color: '#ff2a1c', size: 6, blink: 3.1 }); B.box('glow', 0.4, 0.4, 0.4, T(r[0] - 0.05, h - 6, r[1] + 0.45), [6, 0.4, 0.2]); });
  within('far.towers', () => {
  // paler shapes further out
  for (const [x, s, w, d, h, low = 10] of [[15, 106, 11, 12, 86, 20.2], [92, 90, 24, 20, 96], [-75, 40, 22, 18, 74], [110, 20, 22, 24, 80], [-80, -30, 24, 24, 70], [40, -80, 30, 20, 76], [-20, -85, 24, 20, 90], [80, -45, 24, 24, 66]]) {
    B.box('concrete', w, h, d, T(x, h / 2, s), c); B.box('concrete', w * 0.4, h + 5, d * 0.5, T(x + w * 0.2, h / 2, s - d * 0.3), c); for (let y = low; y < h - 4; y += 3.4) B.box('flat', w * 0.42, 1.5, 0.2, T(x - w * 0.25, y, s - d / 2 - 0.05), '#1c2327'); for (let y = low; y < h - 4; y += 3.4) B.box('flat', 0.2, 1.5, d * 0.7, T(x - w / 2 - 0.05, y, s), '#1c2327'); }
  });
}

// -------------------------------------------------------------- streets
function pavement(B, pts, back) {
  const F = new Facade(B, plan(pts)); const poly = F.outline(0).concat(back); walks.push(poly);
  B.prism(null, F.outline(-0.28).concat(back), 0.14, 0.14, '#fff', 'paving', '#7a7e7a');
  F.slab('stone', 0, F.L, 0, 0.145, -0.3, 0, '#5d605e');
}
function gate(B, x, s, w, ry) { // checkpoint wall that closes a street
  const M = (a, y, d = 0) => T(x + Math.cos(ry) * a + Math.sin(ry) * d, y, s + Math.sin(ry) * a - Math.cos(ry) * d, ry), c = '#4c5559';
  B.box('concrete', w, 5.4, 0.9, M(0, 2.7), '#697276'); solidBox(x, s, w, 1, ry);
  const n = Math.round(w / 1.6 + 1e-6); for (let i = 0; i < n; i++) { const a = -w / 2 + (i + 0.5) * w / n, k = i % 2; B.box('metal', w / n - 0.06, 6.6 + k * 0.7, 0.3, M(a, 3.3 + k * 0.35, 0.6), k ? '#222b30' : '#2a343a'); B.box('metal', 0.1, 6, 0.12, M(a, 3, 0.8), '#151b1f'); }
  B.box('metal', w - 0.02, 0.35, 0.5, M(0, 5.2, 0.67), '#1a2125'); B.box('metal', 0.6, 9, 0.64, M(-w / 2 + 0.5, 4.5, 0.7), c); B.box('metal', 0.6, 9, 0.64, M(w / 2 - 0.5, 4.5, 0.7), c);
  for (const k of [-1, 1]) { const m = M(k * (w / 2 - 0.5), 8.6, 1.05); B.box('glow', 0.3, 0.3, 0.1, m, [5, 0.35, 0.2]); glows.push({ p: [m.elements[12], 8.6, m.elements[14]], color: '#ff2a1c', size: 2.6, blink: k + 2 }); }
}

export function buildCity() {
  const B = new Batch(), G = new Batch(); batches.push(B, G); // G = ground, hidden in the mirror pass
  within('street.ground', () => G.quad('ground', [-130, 0, 130], [130, 0, 130], [130, 0, -170], [-130, 0, -170], [-130, -130, 130, -130, 130, 170, -130, 170]));
  const gates = data.gates.map((g) => () => within('street.' + g.id, () => { const [a, b] = g.ends.map(([zone, x, q]) => at(zone, [x, 0, -q])), w = Math.hypot(b[0] - a[0], b[2] - a[2]); gate(B, (a[0] + b[0]) / 2, -(a[2] + b[2]) / 2, w, g.turn * Math.PI); }));
  const house = (id, o) => within(id, () => { faces[id] = { F: block(B, { ...foot(id), ...o }), U: (u) => u }; });
  within('ne.horn', () => corner(B)); within('ne.white', () => { faces['ne.white'] = { F: white(B), U: (u) => u }; }); towers(B);
  // west side of the north street, starting with the brick turret
  house('nw.turret', { mat: 'brick', col: '#6b4c3c', gmat: 'rock', gcol: '#49443e', gh: 4.6, fh: 3.05, n: 4, archRow: 3, win: [1.35, 2.0], pitch: 2.5, trim: '#5b4e44', strings: true, roofCol: '#1f2324', over: 0.55, pipes: [], h: 17.2, extra: [6.15, 9.2, 12.2].flatMap((v, i) => [21.1, 23.3, 25.5].map((u) => ({ u, w: i ? 1.45 : 1.5, v0: v, v1: v + 2.05, arch: i > 0, rise: i > 0 ? 0.7 : 0, frame: '#3b3c39', depth: 0.3 }))).concat([21.1, 23.3, 25.5].map((u) => ({ u, w: 1.05, v0: 15.0, v1: 16.35, arch: true, rise: 0.5, frame: '#3b3c39', depth: 0.3 }))) });
  let k = 1; const L = (o) => house('nw.k' + k++, o);
  L({ col: '#a3966f', gmat: 'ashlar', gcol: '#4a4438', gh: 4.4, fh: 3.7, n: 3, win: [1.15, 1.9], pitch: 2.9, over: 0.7, h: 16.2, roof: 'flat', trim: '#7d755d', pipes: [0.3, 15.7] });
  L({ mat: 'brick', col: '#4a3a30', gcol: '#3d3a36', gh: 4.2, fh: 3.2, n: 4, h: 17, hood: 'hood', roof: 'flat', pass: [42.2, 45.8, 3.7] });
  L({ col: '#77725f', gh: 4, fh: 3.1, n: 3, h: 14.4, roof: 'flat', add: { n: 2 } }); L({ col: '#8b8f88', gh: 4.2, fh: 3.2, n: 4, h: 17.6, strings: true }); L({ mat: 'brick', col: '#5a3a2c', n: 3, h: 15, roof: 'flat', add: { n: 1, style: 'metal', col: '#5a4a40' } }); L({ col: '#7d7762', n: 4, h: 18, roof: 'flat' });
  // the courtyard behind them: backs of the old houses, two later houses to the west, and the flats squeezed in between
  within('nw.yard', () => {
    yardWall(B, [[-14.44, 38], [-14.44, 20.8]], 16.2, '#a39e88'); yardWall(B, [[-14.44, 50], [-14.44, 38]], 17, '#8a7f6c', { open: { u: 6, w: 3.6, v0: 0, v1: 3.7, kind: 'open', depth: 1.06 } }); yardWall(B, [[-14.44, 63], [-14.44, 50]], 14.4, '#8f8c7c'); yardWall(B, [[-14.44, 80.7], [-14.44, 63]], 17.6, '#979a92'); yardWall(B, [[-14.2, 21.04], [-31, 21.04]], 17.2, '#85735f'); solid([[-31.2, 20.8], [-29.8, 20.8]], false); yardThings(B);
  });
  house('nw.w1', { col: '#8d8168', gcol: '#5a564b', gmat: 'plaster', gh: 3.5, fh: 3.1, n: 4, h: 16, shop: false, hood: 'plain', win: [1.05, 1.75], roof: 'flat', add: { n: 1, style: 'metal', col: '#5d5a4c' }, pipes: [0.4, 14, 28.6], over: 0.35 });
  house('nw.w2', { col: '#7c7d73', gcol: '#53524a', gmat: 'plaster', gh: 3.5, fh: 3.1, n: 3, h: 14.6, shop: false, win: [1.05, 1.75], roof: 'flat', add: { n: 2 }, pipes: [0.4, 20, 39.8], over: 0.35 });
  within('nw.flats', () => { faces['nw.flats'] = gallery(B, 'nw.flats'); });
  k = 1; const E = (o) => house('ne.k' + k++, o);
  E({ col: '#8d8976', n: 3, h: 14.8, strings: true, roof: 'flat', pass: [47.6, 51.4, 3.9], add: { n: 2 }, pipes: [0.4, 14.6] }); E({ mat: 'brick', col: '#4d382d', n: 4, h: 17.5 }); E({ col: '#84826f', n: 3, h: 14, roof: 'flat', add: { n: 2, style: 'metal' } }); E({ col: '#6f7270', n: 4, h: 18.5 });
  within('ne.k1', () => { B.box('glow', 0.5, 0.12, 0.2, T(8.5, 3.75, 49.5), [4, 2.2, 0.9]); B.bar('metal', [8.5, 3.75, -49.5], [8.5, 3.95, -49.5], 0.03, '#1b2224'); }, 'passage lamp');
  // the courtyard behind the corner building: rendered walls all round, one gateway in, a tower in the middle
  within('ne.yard', () => {
  yardWall(B, [[13.24, 45], [13.24, 60]], 14.8, '#a39e88', { open: { u: 4.5, w: 3.8, v0: 0, v1: 3.9, kind: 'open', depth: 1.06 } }); yardWall(B, [[13.24, 60], [13.24, 80]], 13.96, '#8f8c7c');
  yardWall(B, [[28.8, 45.24], [13.0, 45.24]], 15, '#8f8b78'); yardWall(B, [[29.04, 40], [29.04, 45]], 15, '#8f8b78'); yardWall(B, [[52, 40.24], [28.8, 40.24]], 18.6, '#a5a89f');
  });
  house('ne.yardhouse', { col: '#7b7867', n: 3, h: 14, roof: 'flat', add: { n: 1 }, pipes: [3] });
  within('ne.yard', () => { const F = yardWall(B, [[56, 80], [56, 40]], 9, '#77756a'); solid([[56, 80], [56, 40], [57.6, 40], [57.6, 80]]); B.prism('concrete', [[56.5, 40], [57.6, 40], [57.6, 80], [56.5, 80]], 0, 9, '#59615f'); solid([[52, 40], [56, 40]], false); B.box('concrete', 4, 5, 0.5, T(54, 2.5, 40), '#6b7577'); }, 'east');
  gates[0]();
  // hill and spires closing the north vista
  house('n.hill', { col: '#6a6d68', n: 6, h: 25, rh: 4 }); within('n.spire', () => B.lathe('copper', [[2.4, 0], [2.4, 12], [2.9, 12.4], [2, 15], [0.6, 24], [0, 31]], 8, T(-4, 24, 124), '#3a554c'));
  // yellow corner building on the right, chamfered
  const y = '#9c875c'; house('se.yellow', { col: y, gcol: '#6f6c60', mid: 7.75, midCol: '#77735f', gh: 4.3, fh: 3.35, n: 3, win: [1.25, 2.05], pitch: 3.0, frame: '#8d9291', trim: '#8b8572', hood: 'hood', over: 1.0, h: 15.2, tight: true, pipes: [21.3], shop: false, roofCol: '#1d2122' });
  within('se.yellow', () => { const R = faces['se.yellow'].F;
  for (const [u, w, k] of [[23.67, 1.5, 0]]) { R.slab('metal', u - w / 2, u + w / 2, 0.1, 2.9, 0, 0.06, '#15191b'); R.slab('stone', u - w / 2 - 0.3, u + w / 2 + 0.3, 2.9, 3.5, 0, 0.14, '#6f6c60'); }
  for (let u = 27.2; u < R.L - 2; u += 4) { R.slab('flat', u, u + 2.4, 0.75, 3.3, 0, 0.05, '#24282a'); R.slab('metal', u + 0.1, u + 2.3, 0.85, 3.2, 0.03, 0.08, '#343c3e'); R.slab('stone', u - 0.2, u + 2.6, 3.3, 3.6, 0, 0.16, '#6f6c60'); }
  }, 'shutters');
  house('se.k2', { col: '#7a7663', n: 4, h: 17.04 });
  // closing the other directions
  house('e.k1', { col: '#8b8160', gcol: '#56564e', n: 4, h: 17.4, roof: 'flat', add: { n: 2 }, pitch: 3, frame: '#8d9291', win: [1.2, 1.9], lit: 0.05 });
  gates[1]();
  house('sw.k1', { col: '#7f7a68', n: 4, h: 17.5, gcol: '#4d4c46', hood: 'hood', roof: 'flat', add: { n: 1, style: 'metal' } });
  gates[2](); house('w.k1', { col: '#6d6b60', n: 5, h: 21 });
  house('s.k1', { col: '#8c887a', n: 4, h: 18, strings: true, hood: 'hood', lit: 0.04, roof: 'flat', add: { n: 2 } }); gates[3]();
  house('se.brick', { mat: 'brick', col: '#4f382d', n: 4, h: 17 });
  // pavements
  for (const p of data.pavements) within(p.id, () => pavement(G, p.pts, p.back));
  return { B, G };
}
