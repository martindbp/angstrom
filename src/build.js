// Geometry kit. Plan coordinates are (x east, s north); three.js z = -s. Units are metres.
import * as THREE from 'three';
import { material } from './materials.js';

const _c = new THREE.Color();
const colorCache = new Map();
export function col(c, k = 1) {
  let v = colorCache.get(c);
  if (!v) { _c.set(c); colorCache.set(c, v = [_c.r, _c.g, _c.b]); }
  return k === 1 ? v : v.map((x) => x * k);
}
let seed = 1337;
export const seedState = () => seed, setSeed = (s) => { seed = s; };
export const rnd = (a = 1, b) => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  const r = seed / 4294967296; return b === undefined ? r * a : a + r * (b - a);
};
export const pick = (a) => a[Math.floor(rnd() * a.length)];

class Buf { constructor() { this.p = []; this.n = []; this.uv = []; this.c = []; this.i = []; this.runs = []; } }

export class Batch {
  constructor() { this.b = {}; }
  g(m) { return (this.b[m] ||= new Buf()); }
  // a b c d counter-clockwise from the outside, each [x,y,z]; uvs in metres
  quad(m, a, b, c, d, uv, color = '#fff', ns) {
    const g = this.g(m), k = g.p.length / 3, cc = Array.isArray(color) ? color : col(color);
    g.p.push(...a, ...b, ...c, ...d);
    if (!ns) {
      const u = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], v = [d[0] - b[0], d[1] - b[1], d[2] - b[2]];
      let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      const l = Math.hypot(...n) || 1; n = n.map((x) => x / l); ns = [n, n, n, n];
    }
    for (const n of ns) g.n.push(...n);
    g.uv.push(...(uv || [0, 0, 1, 0, 1, 1, 0, 1]));
    g.c.push(...cc, ...cc, ...cc, ...cc);
    g.i.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  // box centred at the origin of M
  box(m, sx, sy, sz, M, color) {
    const x = sx / 2, y = sy / 2, z = sz / 2, v = new THREE.Vector3();
    const P = (a, b, c) => { v.set(a, b, c).applyMatrix4(M); return [v.x, v.y, v.z]; };
    const o = Math.abs(M.elements[12] * 1.37 + M.elements[14] * 0.73) % 9, h = M.elements[13] - y;
    const f = (a, b, c, d, w, t, v0 = 0) => this.quad(m, a, b, c, d, [o, v0, o + w, v0, o + w, v0 + t, o, v0 + t], color);
    f(P(-x, -y, z), P(x, -y, z), P(x, y, z), P(-x, y, z), sx, sy, h);
    f(P(x, -y, -z), P(-x, -y, -z), P(-x, y, -z), P(x, y, -z), sx, sy, h);
    f(P(x, -y, z), P(x, -y, -z), P(x, y, -z), P(x, y, z), sz, sy, h);
    f(P(-x, -y, -z), P(-x, -y, z), P(-x, y, z), P(-x, y, -z), sz, sy, h);
    f(P(-x, y, z), P(x, y, z), P(x, y, -z), P(-x, y, -z), sx, sz);
    f(P(-x, -y, -z), P(x, -y, -z), P(x, -y, z), P(-x, -y, z), sx, sz);
  }
  // surface of revolution around local y. prof = [[r,y],...] bottom to top
  lathe(m, prof, seg, M, color, a0 = 0, a1 = Math.PI * 2) {
    const v = new THREE.Vector3(), n = new THREE.Vector3(), nm = new THREE.Matrix3().getNormalMatrix(M);
    for (let j = 0; j < prof.length - 1; j++) {
      const [r0, y0] = prof[j], [r1, y1] = prof[j + 1], L = Math.hypot(r1 - r0, y1 - y0) || 1e-6;
      const nr = (y1 - y0) / L, ny = (r0 - r1) / L;
      for (let i = 0; i < seg; i++) {
        const A = a0 + (a1 - a0) * i / seg, B = a0 + (a1 - a0) * (i + 1) / seg;
        const P = (r, y, a) => { v.set(Math.sin(a) * r, y, Math.cos(a) * r).applyMatrix4(M); return [v.x, v.y, v.z]; };
        const Q = (a) => { n.set(Math.sin(a) * nr, ny, Math.cos(a) * nr).applyMatrix3(nm).normalize(); return [n.x, n.y, n.z]; };
        const R = Math.max(r0, r1);
        this.quad(m, P(r0, y0, A), P(r0, y0, B), P(r1, y1, B), P(r1, y1, A), [A * R, y0, B * R, y0, B * R, y1, A * R, y1], color, [Q(A), Q(B), Q(B), Q(A)]);
      }
    }
  }
  cyl(m, r, h, seg, M, color, r2 = r) { this.lathe(m, [[0, 0], [r, 0], [r2, h], [0, h]], seg, M, color); }
  // tube through three.js points
  tube(m, pts, r, seg, color) {
    const V = pts.map((p) => (p.isVector3 ? p : new THREE.Vector3(...p)));
    const rings = V.map((p, i) => {
      const t = new THREE.Vector3().subVectors(V[Math.min(i + 1, V.length - 1)], V[Math.max(i - 1, 0)]).normalize();
      const ref = Math.abs(t.y) > 0.95 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
      const a = new THREE.Vector3().crossVectors(ref, t).normalize(), b = new THREE.Vector3().crossVectors(t, a);
      return Array.from({ length: seg + 1 }, (_, k) => {
        const w = k / seg * Math.PI * 2, n = a.clone().multiplyScalar(Math.cos(w)).addScaledVector(b, Math.sin(w));
        return { n: n.toArray(), p: p.clone().addScaledVector(n, r).toArray() };
      });
    });
    let L = 0;
    for (let i = 0; i < V.length - 1; i++) {
      const l = V[i].distanceTo(V[i + 1]);
      for (let k = 0; k < seg; k++) {
        const a = rings[i][k], b = rings[i][k + 1], c = rings[i + 1][k + 1], d = rings[i + 1][k];
        this.quad(m, a.p, b.p, c.p, d.p, [k * r, L, k * r + r, L, k * r + r, L + l, k * r, L + l], color, [a.n, b.n, c.n, d.n]);
      }
      L += l;
    }
  }
  bar(m, a, b, r, color, seg = 6) { this.tube(m, [a, b], r, seg, color); }
  cable(a, b, sag, r = 0.022, color = '#0b0d0e') {
    const p = [];
    for (let i = 0; i <= 18; i++) {
      const t = i / 18;
      p.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t]);
    }
    this.tube('flat', p, r, 5, color);
  }
  // vertical prism with a cap; poly = [[x,s],...] counter-clockwise seen from above
  prism(m, poly, y0, y1, color, capMat = m, capCol = color) {
    let L = 0;
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (y1 > y0 && m) this.quad(m, [a[0], y0, -a[1]], [b[0], y0, -b[1]], [b[0], y1, -b[1]], [a[0], y1, -a[1]], [L, y0, L + l, y0, L + l, y1, L, y1], color);
      L += l;
    }
    const tri = THREE.ShapeUtils.triangulateShape(poly.map((p) => new THREE.Vector2(p[0], p[1])), []);
    const g = this.g(capMat), k = g.p.length / 3, cc = col(capCol);
    for (const p of poly) { g.p.push(p[0], y1, -p[1]); g.n.push(0, 1, 0); g.uv.push(p[0], p[1]); g.c.push(...cc); }
    for (const t of tri) {
      const [a, b, c] = t.map((i) => poly[i]);
      const s = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
      g.i.push(...(s > 0 ? [k + t[0], k + t[1], k + t[2]] : [k + t[0], k + t[2], k + t[1]]));
    }
  }
  meshes() {
    return Object.entries(this.b).map(([name, b]) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3));
      g.setAttribute('muv', new THREE.Float32BufferAttribute(b.uv, 2));
      g.setAttribute('color', new THREE.Float32BufferAttribute(b.c, 3));
      g.setIndex(b.i);
      const m = new THREE.Mesh(g, material(name));
      m.name = name; m.castShadow = name !== 'glow'; m.receiveShadow = true;
      return m;
    });
  }
}

// round a corner of a polyline: point {x,s,r}
export function plan(points) {
  const out = [];
  points.forEach((p, i) => {
    const [x, s, r] = p;
    if (!r || i === 0 || i === points.length - 1) { out.push({ x, s }); return; }
    const a = points[i - 1], b = points[i + 1];
    const la = Math.hypot(a[0] - x, a[1] - s), lb = Math.hypot(b[0] - x, b[1] - s);
    const u = [(a[0] - x) / la, (a[1] - s) / la], v = [(b[0] - x) / lb, (b[1] - s) / lb];
    const half = Math.acos(u[0] * v[0] + u[1] * v[1]) / 2, t = r / Math.tan(half), h = r / Math.sin(half);
    const bl = Math.hypot(u[0] + v[0], u[1] + v[1]), cx = x + (u[0] + v[0]) / bl * h, cs = s + (u[1] + v[1]) / bl * h;
    const A = Math.atan2(s + u[1] * t - cs, x + u[0] * t - cx); let B = Math.atan2(s + v[1] * t - cs, x + v[0] * t - cx);
    while (B - A > Math.PI) B -= 2 * Math.PI; while (B - A < -Math.PI) B += 2 * Math.PI;
    const n = Math.max(5, Math.round(Math.abs(B - A) * r / 0.5));
    for (let k = 0; k <= n; k++) { const w = A + (B - A) * k / n; out.push({ x: cx + Math.cos(w) * r, s: cs + Math.sin(w) * r, smooth: true }); }
  });
  return out;
}

// A façade follows a plan polyline with the outside on its right-hand side.
// Everything on it is addressed as (u along, v up, d outwards).
export class Facade {
  constructor(B, pts, tint = 1) {
    this.B = B; this.v = pts; this.off = rnd(0, 40);
    const n = pts.length; this.cum = [0]; this.sn = [];
    for (let i = 0; i < n - 1; i++) {
      const dx = pts[i + 1].x - pts[i].x, ds = pts[i + 1].s - pts[i].s, l = Math.hypot(dx, ds);
      this.cum.push(this.cum[i] + l); this.sn.push([ds / l, -dx / l]);
    }
    this.L = this.cum[n - 1];
    this.mit = pts.map((_, i) => {
      const a = this.sn[Math.max(0, i - 1)], b = this.sn[Math.min(n - 2, i)], k = 1 + a[0] * b[0] + a[1] * b[1];
      return [(a[0] + b[0]) / k, (a[1] + b[1]) / k];
    });
  }
  seg(u) { let i = 0; while (i < this.sn.length - 1 && u > this.cum[i + 1]) i++; return i; }
  pos(u, v, d, i = this.seg(u)) {
    const f = (u - this.cum[i]) / (this.cum[i + 1] - this.cum[i]), a = this.v[i], b = this.v[i + 1], ma = this.mit[i], mb = this.mit[i + 1];
    const ax = a.x + ma[0] * d, as = a.s + ma[1] * d, bx = b.x + mb[0] * d, bs = b.s + mb[1] * d;
    return [ax + (bx - ax) * f, v, -(as + (bs - as) * f)];
  }
  // straight out from the wall at u, ignoring the mitred corners that pos() follows
  spot(u, v, d, slide = 0) { const i = this.seg(u), [x, y, z] = this.pos(u, v, 0, i), [nx, ns] = this.sn[i]; return [x + nx * d - ns * slide, y, z - ns * d - nx * slide]; }
  nor(u, i = this.seg(u)) {
    const f = (u - this.cum[i]) / (this.cum[i + 1] - this.cum[i]), n = this.sn[i];
    const e = (k) => { if (!this.v[k].smooth || (!this.v[k - 1]?.smooth && !this.v[k + 1]?.smooth)) return n; const m = this.mit[k], l = Math.hypot(...m); return [m[0] / l, m[1] / l]; };
    const a = e(i), b = e(i + 1), x = a[0] + (b[0] - a[0]) * f, s = a[1] + (b[1] - a[1]) * f, l = Math.hypot(x, s);
    return [x / l, 0, -s / l];
  }
  // matrix with x along, y up, z outwards
  frame(u, v, d) {
    const p = this.pos(u, v, d), n = this.nor(u);
    return new THREE.Matrix4().set(n[2], 0, n[0], p[0], 0, 1, 0, p[1], -n[0], 0, n[2], p[2], 0, 0, 0, 1);
  }
  cuts(u0, u1) { return [u0, ...this.cum.filter((c) => c > u0 + 1e-4 && c < u1 - 1e-4), u1]; }
  face(m, u0, u1, v0, v1, d, color, v0b = v0, v1b = v1) {
    const i = this.seg((u0 + u1) / 2), n0 = this.nor(u0, i), n1 = this.nor(u1, i), o = this.off;
    this.B.quad(m, this.pos(u0, v0, d, i), this.pos(u1, v0b, d, i), this.pos(u1, v1b, d, i), this.pos(u0, v1, d, i),
      [o + u0, v0, o + u1, v0b, o + u1, v1b, o + u0, v1], color, [n0, n1, n1, n0]);
  }
  slab(m, u0, u1, v0, v1, d0, d1, color, ends = true, d1t = d1) {
    const B = this.B, c = this.cuts(Math.max(0, u0), Math.min(this.L, u1)), o = this.off;
    if (u1 <= u0) return;
    for (let k = 0; k < c.length - 1; k++) {
      const a = c[k], b = c[k + 1], i = this.seg((a + b) / 2), P = (u, v, d) => this.pos(u, v, d, i);
      if (d1t === d1) this.face(m, a, b, v0, v1, d1, color);
      else B.quad(m, P(a, v0, d1), P(b, v0, d1), P(b, v1, d1t), P(a, v1, d1t), [o + a, v0, o + b, v0, o + b, v1, o + a, v1], color);
      B.quad(m, P(a, v1, d1t), P(b, v1, d1t), P(b, v1, d0), P(a, v1, d0), [o + a, 0, o + b, 0, o + b, d1 - d0, o + a, d1 - d0], color);
      B.quad(m, P(a, v0, d0), P(b, v0, d0), P(b, v0, d1), P(a, v0, d1), [o + a, 0, o + b, 0, o + b, d1 - d0, o + a, d1 - d0], color);
    }
    if (ends) {
      const a = c[0], b = c[c.length - 1], i = this.seg(a + 1e-4), j = this.seg(b - 1e-4);
      B.quad(m, this.pos(a, v0, d0, i), this.pos(a, v0, d1, i), this.pos(a, v1, d1t, i), this.pos(a, v1, d0, i), [o, v0, o + d1 - d0, v0, o + d1 - d0, v1, o, v1], color);
      B.quad(m, this.pos(b, v0, d1, j), this.pos(b, v0, d0, j), this.pos(b, v1, d0, j), this.pos(b, v1, d1t, j), [o, v0, o + d1 - d0, v0, o + d1 - d0, v1, o, v1], color);
    }
  }
  // wall with real holes. bands = [[v0,v1,material,color],...]; openings = [{u,w,v0,v1,arch?,depth?,...}]
  wall(u0, u1, bands, openings = []) {
    (this.drawn ||= []).push({ u0, u1, bands, openings }); // kept so that the World Desk can draw any façade
    const B = this.B, ops = openings.map((o) => ({ depth: 0.26, ...o, a: o.u - o.w / 2, b: o.u + o.w / 2 }));
    const us = [...new Set([...this.cuts(u0, u1), ...ops.flatMap((o) => [o.a, o.b])].map((x) => +x.toFixed(4)))].filter((x) => x >= u0 - 1e-3 && x <= u1 + 1e-3).sort((a, b) => a - b);
    for (let k = 0; k < us.length - 1; k++) {
      const a = us[k], b = us[k + 1], m = (a + b) / 2;
      if (b - a < 1e-3) continue;
      const holes = ops.filter((o) => m > o.a && m < o.b).sort((x, y) => x.v0 - y.v0);
      for (const [v0, v1, mat, color] of bands) {
        let v = v0;
        for (const o of holes) {
          if (o.v1 <= v || o.v0 >= v1) continue;
          if (o.v0 > v) this.face(mat, a, b, v, o.v0, 0, color);
          v = Math.max(v, o.v1);
        }
        if (v < v1) this.face(mat, a, b, v, v1, 0, color);
      }
    }
    for (const o of ops) this.opening(o, bands);
  }
  bandAt(bands, v) { return bands.find((b) => v >= b[0] && v < b[1]) || bands[bands.length - 1]; }
  opening(o, bands) {
    const B = this.B, D = o.depth, { a, b, v0, v1 } = o, rise = o.arch ? (o.rise ?? o.w / 2) : 0, vs = v1 - rise;
    const [, , mat, color] = this.bandAt(bands, (v0 + v1) / 2), rm = mat === 'rock' || mat === 'brick' ? 'stone' : mat, dk = Array.isArray(color) ? color : col(color, 0.8);
    const P = (u, v, d) => this.pos(u, v, d);
    B.quad(rm, P(a, v0, 0), P(a, v0, -D), P(a, vs, -D), P(a, vs, 0), [0, v0, D, v0, D, vs, 0, vs], dk);
    B.quad(rm, P(b, v0, -D), P(b, v0, 0), P(b, vs, 0), P(b, vs, -D), [0, v0, D, v0, D, vs, 0, vs], dk);
    if (v0 > 0.05) B.quad(rm, P(a, v0, 0), P(b, v0, 0), P(b, v0, -D), P(a, v0, -D), [a, 0, b, 0, b, D, a, D], dk);
    const n = o.arch ? 12 : 1, arc = (u) => (o.arch ? vs + rise * Math.sqrt(Math.max(0, 1 - ((u - o.u) / (o.w / 2)) ** 2)) : v1);
    const [, , tm, tc] = this.bandAt(bands, v1 - 0.01);
    for (let k = 0; k < n; k++) {
      const f = (i) => (o.arch ? o.u - Math.cos(i / n * Math.PI) * o.w / 2 : a + (b - a) * i / n), p = f(k), q = f(k + 1), vp = arc(p), vq = arc(q);
      B.quad(rm, P(p, vp, -D), P(q, vq, -D), P(q, vq, 0), P(p, vp, 0), [p, 0, q, 0, q, D, p, D], dk);
      if (o.arch) this.face(tm, p, q, vp, v1, 0, tc, vq, v1);
    }
    this.fill(o, arc, vs);
  }
  fill(o, arc, vs) {
    const B = this.B, D = o.depth, { a, b, v0, v1 } = o, kind = o.kind || 'win', d = -D;
    const back = (m, c, v = v0) => {
      if (o.arch) for (let k = 0; k < 12; k++) { const f = (i) => o.u - Math.cos(i / 12 * Math.PI) * o.w / 2, p = f(k), q = f(k + 1); this.face(m, p, q, v, arc(p), d, c, v, arc(q)); }
      else for (let c0 = this.cuts(a, b), k = 0; k < c0.length - 1; k++) this.face(m, c0[k], c0[k + 1], v, v1, d, c);
    };
    if (kind === 'open') return;
    if (kind === 'dark') return back('flat', o.color || '#07090a');
    if (kind === 'board') { back('wood', o.color || '#6d5638'); if (o.bars !== 0) this.slab('wood', a, b, vs - 0.12, vs + 0.02, d, d + 0.06, '#4a3a27'); return; }
    if (kind === 'ply') { // patched with whatever sheets were to hand
      back('ply', '#7a6038'); const m = o.u + (o.flip ? -0.12 : 0.1), L = o.flip ? '#94703c' : '#4d4437', R = o.flip ? '#574b3a' : '#a0703a';
      this.slab('ply', a, m - 0.02, v0 + 0.95, vs - 0.05, d, d + 0.03, L); this.slab('ply', m + 0.02, b, v0 + 0.9, vs - 0.05, d, d + 0.05, R);
      this.slab('wood', a, b, vs - 0.07, vs + 0.09, d, d + 0.1, '#3b3126'); this.slab('wood', m - 0.05, m + 0.05, v0 + 0.9, vs, d, d + 0.08, '#3b3126');
      for (let i = 0; i < 4; i++) this.slab('ply', a, b - (i % 2) * 0.12, v0 + 0.02 + i * 0.235, v0 + 0.225 + i * 0.235, d, d + 0.05 + (i % 2) * 0.03, pick(['#5d5140', '#4c4336', '#6a5638']));
      return;
    }
    if (kind === 'door') {
      const c = o.color || '#39454a', top = o.arch ? vs : v1; back(o.arch ? (o.lunette || 'wood') : 'metal', o.arch ? '#4e4029' : c);
      this.slab('metal', a, b, v0, top, d, d + 0.05, c, false);
      const w = b - a, n = w > 1.3 ? 2 : 1;
      for (let i = 0; i < n; i++) {
        const l = a + w * i / n + 0.12, r = a + w * (i + 1) / n - 0.12, H = top - v0;
        this.slab('metal', l, r, v0 + 0.2, v0 + H * 0.45, d + 0.05, d + 0.075, col(c, 0.8)); this.slab('metal', l, r, v0 + H * 0.52, top - 0.15, d + 0.05, d + 0.075, col(c, 0.8));
      }
      this.slab('metal', b - 0.2, b - 0.14, v0 + 0.95, v0 + 1.15, d + 0.05, d + 0.12, '#17191a');
      return;
    }
    // window: glass, frame, mullion, transom
    const f = o.frame || '#54544c', t = o.ft || 0.07, lit = o.lit;
    const shade = lit ? null : pick(['#2c363c', '#36424a', '#414e56', '#242d33', '#4b5a63']);
    back(lit ? 'glow' : 'glass', lit || shade);
    if (!lit && rnd() < 0.35 && !o.arch) { // half drawn blind or curtain
      const h = rnd(0.25, 0.75) * (v1 - v0); this.slab('flat', a + t, b - t, v1 - h, v1 - t, d + 0.004, d + 0.008, pick(['#2f3533', '#3a3b35', '#23292c']), false);
    }
    const E = d + 0.07;
    this.slab('flat', a, a + t, v0, vs, d, E, f); this.slab('flat', b - t, b, v0, vs, d, E, f);
    this.slab('flat', a + t, b - t, v0, v0 + t, d, E, f); if (!o.arch) this.slab('flat', a + t, b - t, v1 - t, v1, d, E, f);
    const nm = o.mull ?? (o.w > 1.7 ? 3 : 1);
    for (let i = 1; i <= nm; i++) { const u = a + (b - a) * i / (nm + 1); this.slab('flat', u - t * 0.5, u + t * 0.5, v0, o.arch ? arc(u) : v1, d, E, f, true); }
    if (o.transom !== 0) { const v = o.arch ? vs : v0 + (v1 - v0) * 0.66; this.slab('flat', a, b, v - t * 0.5, v + t * 0.5, d, E + 0.01, f); }
  }
  // stepped moulding: [[v0,v1,d],...] relative to v
  mould(m, u0, u1, v, steps, color, ends = true) { for (const [a, b, d] of steps) this.slab(m, u0, u1, v + a, v + b, -0.02, d, color, ends); }
  dentils(m, u0, u1, v0, v1, d, step, color) { for (let u = u0 + step / 2; u < u1; u += step) this.slab(m, u - step * 0.27, u + step * 0.27, v0, v1, 0, d, color); }
  // sill, side casing and hood around a window
  trim(o, color, style = 'hood') {
    const a = o.u - o.w / 2, b = o.u + o.w / 2, { v0, v1 } = o;
    this.slab('stone', a - 0.16, b + 0.16, v0 - 0.13, v0, 0, 0.16, color); this.slab('stone', a - 0.08, b + 0.08, v0 - 0.22, v0 - 0.13, 0, 0.08, color);
    if (style === 'none' || o.arch) return;
    this.slab('stone', a - 0.15, a, v0, v1, 0, 0.05, color); this.slab('stone', b, b + 0.15, v0, v1, 0, 0.05, color); this.slab('stone', a - 0.15, b + 0.15, v1, v1 + 0.16, 0, 0.055, color);
    if (style === 'hood') {
      this.slab('stone', a - 0.24, b + 0.24, v1 + 0.34, v1 + 0.44, 0, 0.2, color); this.slab('stone', a - 0.18, b + 0.18, v1 + 0.27, v1 + 0.34, 0, 0.1, color);
      this.slab('stone', a - 0.2, a - 0.06, v1 + 0.06, v1 + 0.27, 0, 0.12, color); this.slab('stone', b + 0.06, b + 0.2, v1 + 0.06, v1 + 0.27, 0, 0.12, color);
    }
  }
  // radial voussoirs around an arch
  voussoirs(o, w, color, m = 'stone', n = 11) {
    const r = o.w / 2, rise = o.rise ?? r, vs = o.v1 - rise;
    for (let k = 0; k < n; k++) {
      const g = 0.012, A = Math.PI * (k / n) + g, C = Math.PI * ((k + 1) / n) - g, d = 0.05 + (k === (n - 1) / 2 ? 0.05 : rnd(0, 0.02));
      const P = (t, R, dd) => this.pos(o.u - Math.cos(t) * R, vs + Math.sin(t) * (R - r + rise), dd), R = r + w;
      const uv = [k, 0, k + 0.4, 0, k + 0.4, w, k, w];
      this.B.quad(m, P(A, R, d), P(A, r, d), P(C, r, d), P(C, R, d), uv, color);
      this.B.quad(m, P(A, R, 0), P(A, R, d), P(C, R, d), P(C, R, 0), uv, color); this.B.quad(m, P(A, r, d), P(A, r, 0), P(C, r, 0), P(C, r, d), uv, color);
      this.B.quad(m, P(A, R, 0), P(A, r, 0), P(A, r, d), P(A, R, d), uv, color); this.B.quad(m, P(C, r, 0), P(C, R, 0), P(C, R, d), P(C, r, d), uv, color);
    }
  }
  balcony(u0, u1, v, d, color = '#4a4a44', rail = '#0d1011') {
    this.slab('stone', u0, u1, v - 0.16, v, 0, d, color); this.slab('stone', u0 + 0.1, u1 - 0.1, v - 0.32, v - 0.16, 0, d - 0.14, color);
    const n = Math.max(2, Math.round((u1 - u0) / 1.7));
    for (let i = 0; i < n; i++) { const u = u0 + 0.35 + (u1 - u0 - 0.7) * i / (n - 1); this.slab('stone', u - 0.12, u + 0.12, v - 0.95, v - 0.32, 0, 0.18, color, true, d * 0.75); }
    const h = 1.0, e = d - 0.07;
    for (const y of [0.08, 0.72, h]) { this.slab('flat', u0 + 0.04, u1 - 0.04, v + y - 0.02, v + y + 0.025, e - 0.025, e + 0.025, rail);
      for (const u of [u0 + 0.04, u1 - 0.08]) this.slab('flat', u, u + 0.04, v + y - 0.02, v + y + 0.025, 0, e, rail); }
    for (let u = u0 + 0.05; u < u1 - 0.03; u += 0.13) this.slab('flat', u, u + 0.018, v, v + h, e - 0.01, e + 0.01, rail);
    for (let u = u0 + 0.12; u < u1 - 0.1; u += 0.26) this.slab('flat', u, u + 0.11, v + 0.76, v + 0.86, e - 0.012, e + 0.012, rail);
    for (let q = 0.1; q < e; q += 0.13) for (const u of [u0 + 0.05, u1 - 0.07]) this.slab('flat', u, u + 0.018, v, v + h, q, q + 0.018, rail);
  }
  // offset outline in plan, for cores, roofs and kerbs
  outline(d) { return this.v.map((p, i) => [p.x + this.mit[i][0] * d, p.s + this.mit[i][1] * d]); }
}
