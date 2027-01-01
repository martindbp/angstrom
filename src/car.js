// The ÅNGSTRÖM saloon. Local axes: x forward, y up, z to the car's right; metres, wheels at x = ±1.25, ground at y = 0.
// Everything is drawn for the right-hand side and mirrored, except what is fixed to one side only.
import * as THREE from 'three';
import { Batch } from './build.js';
import { T, solidBox } from './city.js';

const AX = 1.25, WR = 0.315, ARCH = 0.375, SILL = 0.235, BELT = 0.945;
const sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, mix = (a, b, t) => a + (b - a) * t;
const curve = (pts) => (x) => { // smooth through its points, without overshooting
  let i = 0; while (i < pts.length - 2 && x > pts[i + 1][0]) i++; const g = (j) => (pts[j + 1][1] - pts[j][1]) / (pts[j + 1][0] - pts[j][0]), m = (j) => { if (j === 0) return g(0); if (j === pts.length - 1) return g(j - 1); const a = g(j - 1), b = g(j); return a * b <= 0 ? 0 : 2 * a * b / (a + b); };
  const [a, b] = [pts[i], pts[i + 1]], h = b[0] - a[0], t = Math.max(0, Math.min(1, (x - a[0]) / h)); return a[1] * (1 + 2 * t) * (1 - t) ** 2 + m(i) * h * t * (1 - t) ** 2 + b[1] * t * t * (3 - 2 * t) + m(i + 1) * h * t * t * (t - 1); };
// height of the body's upper edge, and half its width
const top = curve([[-2.3, 0.90], [-2.24, 0.945], [-2.1, 0.96], [-1.5, 0.985], [-1.2, 0.98], [0.5, 0.965], [0.8, 0.953], [1.05, 0.930], [1.5, 0.877], [1.97, 0.821], [2.06, 0.810]]);
const half = (x) => -0.05 * Math.max(0, (x - 1.96) / 0.10, (-x - 2.20) / 0.10) ** 2 + 0.845 * (1 - 0.085 * Math.pow(Math.max(0, x - 0.7) / 1.35, 2) - 0.085 * Math.pow(Math.max(0, -x - 0.8) / 1.5, 2));
const side = (x, y) => half(x) * (1 - (y < 0.6 ? 0.45 : 0.33) * (y - 0.6) ** 2);
const bend = (x, z) => x - 0.085 * (z / 0.8) ** 2 * sm(1.2, 2.05, x) + 0.07 * (z / 0.8) ** 2 * sm(1.4, 2.25, -x); // nose and tail are bowed in plan
// the shoulder is soft along the cabin and tightens to a crisp fold along the bonnet; the bonnet reaches forward to a sharp lip over the grille
const edge = (x) => mix(0.07, 0.024, sm(0.75, 1.5, x)), lean = (x, t) => 0.022 * sm(1.85, 2.06, x) * (1 - 0.8 * sm(0.70, 0.93, t));
const ROOFZ = 0.585, RAIL = 1.342, upper = (y) => mix(0.752, ROOFZ + 0.012, (y - BELT) / (RAIL - BELT)) + 0.03 * Math.sin(Math.PI * Math.max(0, Math.min(1, (y - BELT) / (RAIL - BELT))));
const roofX = (s, t) => mix(-1.16 + 0.10 * s * s, 0.40 - 0.14 * s * s, t), roofY = (s, t) => { const c = 1.38 + 0.045 * Math.sin(Math.PI * (0.12 + 0.76 * t)); return c - (c - RAIL) * (0.45 * s * s + 0.55 * s ** 8); };

export function car(B, group, { x: cx, s: cs, ry, canvasTex, color = '#3d7690', plate = 'ÅNGSTRÖM' }) {
  const M = T(cx, 0, cs, ry), N = new THREE.Matrix3().getNormalMatrix(M), v = new THREE.Vector3(), glass = new Batch(); let k = 1;
  const W = (p) => v.set(p[0], p[1], p[2] * k).applyMatrix4(M).toArray(), D = (n) => v.set(n[0], n[1], n[2] * k).applyMatrix3(N).normalize().toArray();
  const quad = (m, P, c, ns, uv, to = B) => { P = P.map(W); ns = ns?.map(D); uv = uv || [[0, 0], [1, 0], [1, 1], [0, 1]]; if (k < 0) { P.reverse(); ns?.reverse(); uv = [...uv].reverse(); } to.quad(m, ...P, uv.flat(), c, ns); };
  const both = (f) => { for (k of [1, -1]) f(k); k = 1; };
  const loc = (x, y, z, rx = 0, ry = 0, rz = 0) => M.clone().multiply(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z * k), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx * k, ry * k, rz)), new THREE.Vector3(1, 1, 1)));
  const box = (m, x, y, z, sx, sy, sz, c, ...r) => B.box(m, sx, sy, sz, loc(x, y, z, ...r), c);
  const wire = (m, pts, r, c, seg = 6) => B.tube(m, pts.map(W), r, seg, c);
  // a smooth skin over a grid of points: first index runs along, second across; lining = a dark inner side
  const skin = (m, G, c, { dir = 1, lining, to, flat, two, solid, face, up } = {}) => {
    const cloth = m === 'cloth'; const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], X = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], at = (i, j) => G[Math.max(0, Math.min(G.length - 1, i))][Math.max(0, Math.min(G[0].length - 1, j))];
    const nor = G.map((r, i) => r.map((p, j) => { const n = X(sub(at(i + 1, j), at(i - 1, j)), sub(at(i, j + 1), at(i, j - 1))), l = Math.hypot(...n) * dir; if (Math.abs(l) < 1e-9) return solid ? [0, Math.sign(p[1] - r[5][1]) || 1, 0] : [0, 1, 0]; if (Math.abs(p[2]) < 1e-6 && !flat && !solid) n[2] = 0; return n.map((q) => q / l); }));
    const V = G.map((r) => { let d = 0; return r.map((p, j) => (d += j ? Math.hypot(...sub(p, r[j - 1])) : p[1])); });
    for (let i = 0; i < G.length - 1; i++) for (let j = 0; j < G[0].length - 1; j++) { let I = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]]; if (dir < 0) I = I.reverse();
      const P = I.map(([a, b]) => G[a][b]), ns = flat ? null : I.map(([a, b]) => nor[a][b]); const q0 = nor[i][j], wv = cloth && (Math.abs(q0[1]) > 0.75 ? 1 : Math.abs(q0[2]) > 0.75 ? 2 : 3); quad(m, P, c, ns, I.map(([a, b]) => up ? [20 + G[a][b][2] * k, 4 + G[a][b][0]] : wv ? [[], [G[a][b][0], G[a][b][2]], [G[a][b][0], G[a][b][1]], [G[a][b][2], G[a][b][1]]][wv] : face ? [3.1 + G[a][b][2] * k, G[a][b][1]] : [G[a][b][0] + (0.83 - G[a][b][2]) * 0.3 + (k < 0 ? 10 : 0), V[a][b]]), to);
      if (two) quad(m, [...I].reverse().map(([a, b]) => G[a][b]), c, ns && [...I].reverse().map(([a, b]) => nor[a][b].map((q) => -q)));
      if (lining) quad('rubber', [...I].reverse().map(([a, b]) => G[a][b].map((q, h) => q - nor[a][b][h] * 0.016)), lining, [...I].reverse().map(([a, b]) => nor[a][b].map((q) => -q))); }
  };
  const range = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => mix(a, b, i / n));
  // a raised band that follows the body side
  const band = (m, x0, x1, y, h, d, c, f = side, n = Math.ceil(Math.abs(x1 - x0) / 0.14)) => { const Y = typeof y === 'function' ? y : () => y; skin(m, range(x0, x1, n).map((x) => [[-h / 2, -0.004], [-h / 2, d], [h / 2, d], [h / 2, -0.004]].map(([a, o]) => [bend(x, f(x, Y(x))), Y(x) + a, f(x, Y(x) + a) + o])), c, { flat: true }); };
  const gap = (pts, w = 0.008) => { pts = pts.flatMap((p, i) => { const q = pts[i + 1]; if (!q) return [p]; const n = Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 0.06); return range(0, 1, n).slice(0, -1).map((t) => [mix(p[0], q[0], t), mix(p[1], q[1], t)]); }); for (let i = 0; i < pts.length - 1; i++) { const [a, b] = [pts[i], pts[i + 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / l * w / 2, ny = (b[0] - a[0]) / l * w / 2, P = (x, y) => [bend(x, side(x, y)), y, side(x, y) + 0.004]; const q = [P(a[0] - nx, a[1] - ny), P(b[0] - nx, b[1] - ny), P(b[0] + nx, b[1] + ny), P(a[0] + nx, a[1] + ny)]; quad('rubber', (q[1][0] - q[0][0]) * (q[2][1] - q[0][1]) - (q[1][1] - q[0][1]) * (q[2][0] - q[0][0]) > 0 ? q : q.reverse(), '#07090a'); } };
  // a profile [[out, y], ...] swept along a path [[x, z], ...] from the flank to the middle of the car
  const sweep = (m, path, prof, c, dir, soft) => { const nr = path.map((_, i) => { const a = path[Math.max(0, i - 1)], b = path[Math.min(path.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) * dir; return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; }); nr[nr.length - 1] = [dir, 0];
    if (soft) return skin(m, path.map(([x, z], i) => prof.map(([d, y]) => [x + nr[i][0] * d, y, Math.max(0, z + nr[i][1] * d)])), c, { dir });
    for (let j = 0; j < prof.length - 1; j++) skin(m, path.map(([x, z], i) => [prof[j], prof[j + 1]].map(([d, y]) => [x + nr[i][0] * d, y, Math.max(0, z + nr[i][1] * d)])), c, { dir }); };
  // an outline in side view, laid on the flank of the cabin, with holes
  const fillet = (P, r) => P.flatMap((p, i) => { const a = P[(i + P.length - 1) % P.length], b = P[(i + 1) % P.length], la = Math.hypot(a[0] - p[0], a[1] - p[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]), A = [0, 1].map((q) => p[q] + (a[q] - p[q]) * r / la), Z = [0, 1].map((q) => p[q] + (b[q] - p[q]) * r / lb); return [0, 0.25, 0.5, 0.75, 1].map((t) => [0, 1].map((q) => A[q] * (1 - t) ** 2 + 2 * p[q] * t * (1 - t) + Z[q] * t * t)); });
  const sheet = (m, out, holes, c, o = {}) => { const all = [out, ...holes].flat(), off = o.off || 0, U = ([x, y]) => [x, y, upper(y) + off], slope = ([, y]) => [0, -(upper(y + 0.01) - upper(y - 0.01)) / 0.02, 1];
    for (const t of THREE.ShapeUtils.triangulateShape(out.map((p) => new THREE.Vector2(...p)), holes.map((h) => h.map((p) => new THREE.Vector2(...p))))) { let [a, b, d] = t.map((i) => all[i]); if ((b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0]) < 0) [b, d] = [d, b]; const q = [a, b, d, d]; quad(m, q.map(U), c, q.map(slope), q, o.to); if (o.lining) { const e = [a, d, b, b]; quad('rubber', e.map((p) => { const w = U(p); w[2] -= 0.016; return w; }), o.lining, e.map((p) => slope(p).map((z) => -z))); } } };

  const paint = color, black = '#17191a', grey = '#474948', chrome = '#85888a', dark = '#0c0e0f';
  // ---- helpers for soft shapes
  const spline = (P, n) => new THREE.CatmullRomCurve3(P.map((p) => new THREE.Vector3(p[0], p[1], p[2] || 0)), false, 'centripetal').getPoints(n).map((p) => p.toArray());
  const hose = (m, P, r, c, n = P.length * 4, seg = 7) => wire(m, spline(P, n), r, c, seg);
  // a rounded block: e near 0 is a box, 1 an ellipsoid
  const pillow = (m, x, y, z, sx, sy, sz, c, { e = 0.35, rz = 0, ry = 0, n = 20 } = {}) => { const q = (v) => Math.sign(v) * Math.abs(v) ** e, cz = Math.cos(rz), s = Math.sin(rz), cy = Math.cos(ry), sy2 = Math.sin(ry);
    skin(m, range(0, Math.PI * 2, n).map((a) => range(-Math.PI / 2, Math.PI / 2, 10).map((b) => { const X = q(Math.cos(b)) * q(Math.cos(a)) * sx / 2, Y = q(Math.sin(b)) * sy / 2, Z = q(Math.cos(b)) * q(Math.sin(a)) * sz / 2, A = X * cz - Y * s, B2 = X * s + Y * cz; return [x + A * cy + Z * sy2, y + B2, z - A * sy2 + Z * cy]; })), c, { dir: -1, flat: false, solid: true }); };
  const screenX = (s) => 1.03 - 0.33 * s * s, rearX = (s) => -1.74 + 0.21 * s * s;
  const edgeZ = (x) => side(x, top(x) - edge(x)) - edge(x);
  // a flat bonnet with a raised middle as wide as the grille
  const skinAt = (x, z) => { const t = Math.abs(z) / edgeZ(x); return top(x) + mix(0.035, 0.012, sm(1.03, 1.4, x)) * (1 - t * t) * sm(-2.3, -2.1, x) + 0.022 * sm(1.03, 1.35, x) * (1 - sm(0.53, 0.59, t)) + (x > 0 && t < 0.94 ? 0.011 * sm(0.72, 0.9, x) : 0); };
  const across = (x) => x > 0 ? [1, 0.93, 0.84, 0.74, 0.65, 0.59, 0.57, 0.55, 0.53, 0.47, 0.35, 0.2, 0] : range(1, 0, 8);
  const ribbon = (P, r = 0.004) => wire('rubber', P, r, '#07090a', 4);
  const windowF = fillet([[0.585, 0.972], [0.235, 1.318], [-0.135, 1.318], [-0.135, 0.972]], 0.03), windowR = fillet([[-0.225, 0.972], [-0.225, 1.318], [-0.80, 1.312], [-1.05, 0.985]], 0.035);
  let front;
  both(() => {
    // ---- body: flanks with the wheel arches cut out, shoulders, bonnet and boot
    const xs = [...new Set([-2.3, -2.293, -2.28, -2.26, -2.235, -2.2, -2.15, -2.1, ...range(-2.1, -AX - ARCH - 0.001, 4), ...range(-1, 1, 16).map((t) => -AX + Math.sin(t * Math.PI / 2) * ARCH), ...range(-AX + ARCH + 0.001, AX - ARCH - 0.001, 13), ...range(-1, 1, 16).map((t) => AX + Math.sin(t * Math.PI / 2) * ARCH), ...range(AX + ARCH + 0.001, 1.97, 4), 1.99, 2.015, 2.035, 2.05, 2.06])].sort((a, b) => a - b);
    const low = (x) => { const d = Math.min(Math.abs(x - AX), Math.abs(x + AX)); return d <= ARCH + 1e-6 ? Math.max(SILL, WR + Math.sqrt(Math.max(0, ARCH * ARCH - d * d))) : Math.abs(x) > AX ? mix(WR, 0.45, sm(ARCH, ARCH + 0.1, d)) : SILL; };
    const flank = (x) => { const y1 = top(x) - edge(x), y0 = low(x); return range(0, 1, 9).map((t) => { const y = mix(y0, y1, t), z = side(x, y); return [bend(x, z), y, z]; }); };
    const arc = (x) => { const E = edge(x), y = top(x) - E, z = edgeZ(x); return [1, 2, 3, 4, 5].map((i) => { const a = i / 5 * Math.PI / 2, q = z + Math.cos(a) * E, Y = y + Math.sin(a) * E; return [bend(x, q), Y, q]; }); };
    skin('enamel', xs.map((x) => [...flank(x), ...arc(x)]), paint);
    // bonnet and boot lid stop where the glass begins
    const lid = (part, stop, T = across) => skin('enamel', part.map((x) => T(x).map((t) => { const q = stop(x, t), z = edgeZ(q) * t; return [bend(q, z), skinAt(q, z), z]; })), paint, { up: true });
    lid(xs.filter((x) => x > 0.6), (x, t) => Math.max(x, screenX(t) - 0.03), () => [1, 0.98, 0.955]); lid(xs.filter((x) => x < -1.38), (x, t) => Math.min(x, rearX(t) + 0.03));
    for (const [x, d] of [[2.06, 1], [-2.3, -1]]) { const E = edge(x); skin('enamel', [...range(0.40, top(x) - E, 5), top(x) - E * 0.64, top(x) - E * 0.28, top(x) - E * 0.07, top(x) + 0.0].map((y) => [...across(x)].reverse().map((t) => { const e = Math.max(0, y - (top(x) - E)), zm = side(x, Math.min(y, top(x) - E)) - E + Math.sqrt(Math.max(0, E * E - e * e)), z = zm * t; return [bend(x, z), y + (e > E - 0.001 ? skinAt(x, Math.min(z, edgeZ(x))) - top(x) : 0), z]; })), paint, { dir: d, face: true }); }
    // the bonnet is its own panel: a little proud of the wings, edges rolled under, a dark gap all round
    { const X = xs.filter((x) => x > 0.6), at = (x, t, dx, dy) => { const q = Math.max(x, screenX(t) - 0.03), z = edgeZ(q) * t; return [bend(q, z) + lean(q, t) + dx, skinAt(q, z) + dy, z]; };
      const roll = [[0.936, -0.026], [0.936, -0.007], [0.934, -0.002], [0.928, 0], ...across(1).slice(2).map((t) => [t, 0])], nose = [[0.009, -0.003], [0.014, -0.010], [0.014, -0.024], [0.009, -0.029], [-0.030, -0.030]];
      skin('enamel', [...X.map((x) => [x, 0, 0]), ...nose.map(([dx, dy]) => [2.06, dx, dy])].map(([x, dx, dy]) => roll.map(([t, e]) => at(x, t, e < -0.005 ? Math.min(dx, 0.004) : dx, Math.max(-0.030, dy + e)))), paint, { up: true });
      ribbon([...X.filter((x) => x > 0.78).map((x) => { const z = edgeZ(x) * 0.947; return [bend(x, z), skinAt(x, z) - 0.002, z]; }), ...[0.004, 0.02, 0.036].map((d) => [bend(2.06, edgeZ(2.06) * 0.947) + 0.003, top(2.06) - d, edgeZ(2.06) * 0.947])], 0.0075);
      skin('rubber', [0, 0.35, 0.7, 1].map((v) => [0.947, ...across(1).slice(2)].map((t) => { const z = edgeZ(2.06) * t, y = mix(0.765, skinAt(2.06, Math.min(z, edgeZ(2.06) * 0.93)) - 0.018, v); return [bend(2.06, z) + 0.003, y, z]; })), '#050607', { dir: 1, two: true }); }
    // wheel houses, arch lips, floor
    for (const a of [-AX, AX]) { const ring = range(-0.06, 1.06, 20).map((t) => [a - Math.cos(t * Math.PI) * ARCH, WR + Math.sin(t * Math.PI) * ARCH]);
      skin('rubber', ring.map(([x, y]) => [[x, y, 0.45], [x, y, side(x, y) - 0.002]]), '#090b0c', { dir: 1 }); quad('rubber', [[a - 0.42, 0.2, 0.46], [a + 0.42, 0.2, 0.46], [a + 0.42, 0.78, 0.46], [a - 0.42, 0.78, 0.46]], '#090b0c');
      const lip = (r, o) => ring.slice(1, -1).map(([x, y]) => { const X = a + (x - a) * r, Y = WR + (y - WR) * r; return [bend(X, side(X, Y)), Y, side(X, Y) + o]; }); const L = [lip(0.975, -0.012), lip(0.985, 0.010), lip(1.03, 0.014), lip(1.07, 0.010), lip(1.13, 0.0005)]; skin('enamel', L[0].map((_, i) => L.map((l) => l[i])), paint);
      // flap behind the wheel
      const f = a - ARCH - 0.005; skin('rubber', [0.40, 0.30, 0.20, 0.115].map((y, i) => [0.60, 0.72, 0.815].map((z) => [f - i * 0.008, y, z])), '#141617', { dir: 1, two: true }); }
    skin('rubber', [-2.2, -1.0, 1.0, 2.0].map((x) => [[x, 0.27, 0], [x, 0.27, 0.60], [x, SILL + 0.004, side(x, SILL) - 0.006]]), '#08090a', { dir: 1 });

    // ---- cabin: one sheet with two window openings, roof, screens. All meet along the same edges.
    const flankTop = [...range(0, 1, 6).map((h) => [mix(0.70, 0.26, h), mix(BELT - 0.006, RAIL, h)]), [-0.14, RAIL], [-0.6, RAIL], ...range(1, 0, 6).map((h) => [mix(-1.53, -1.06, h), mix(BELT + 0.006, RAIL, h)]), [-1.0, BELT - 0.006], [-0.2, BELT - 0.006]];
    sheet('enamel', flankTop, [windowF, windowR], paint, { lining: '#3a3530' });
    const RS = [1, 0.985, 0.95, 0.88, 0.75, 0.5, 0.25, 0];
    skin('enamel', range(0, 1, 12).map((t) => RS.map((s) => [roofX(s, t), roofY(s, t), s * upper(RAIL)])), paint, { up: true, lining: '#7b776a' });
    wire('rubber', range(-0.02, 1.02, 12).map((t) => [roofX(1, t), RAIL + 0.001, upper(RAIL) + 0.002]), 0.006, black, 5); // gutter
    const pane = (t, b, lo, hi, dir) => { const at = (s, h) => { const bow = 0.032 * Math.sin(Math.PI * h) * dir * (1 - s * s), y = mix(s > 0.999 ? BELT - 0.006 : 0.985 - 0.046 * s * s, roofY(s, t), h); return [mix(b(s), roofX(s, t), h) + bow, y, s * upper(Math.min(RAIL, mix(BELT - 0.006, RAIL, h)))]; }, SS = range(0, 0.94, 8), HH = range(0, 1, 6);
      skin('glass', SS.map((s) => range(lo, hi, 5).map((h) => at(s, h))), '#ffffff', { dir: -dir, to: glass });
      skin('enamel', [0.94, 0.97, 1].map((s) => HH.map((h) => at(s, h))), paint, { dir: -dir, lining: '#3a3530' }); skin('rubber', SS.map((s) => [at(s, -0.02), at(s, lo)]), dark, { dir: -dir, two: true }); skin('enamel', SS.map((s) => [at(s, hi), at(s, 1)]), paint, { dir: -dir, lining: '#7b776a' });
      wire('rubber', [...SS.map((s) => at(s, lo)), ...range(lo, hi, 6).slice(1).map((h) => at(0.94, h)), ...range(0.94, 0, 8).slice(1).map((s) => at(s, hi))], 0.011, black, 6); return at; };
    front = pane(1, screenX, 0.05, 0.95, 1); pane(0, rearX, 0.06, 0.94, -1);
    for (const w of [windowF, windowR]) { sheet('glass', w, [], '#ffffff', { off: -0.008, to: glass }); wire('rubber', [...w, w[0]].map(([x, y]) => [x, y, upper(y) + 0.002]), 0.009, black, 5); }
    wire('rubber', range(0.978, 1.313, 4).map((y) => [mix(-0.86, -0.70, (y - 0.978) / 0.335), y, upper(y) + 0.001]), 0.010, black, 5); wire('rubber', range(0.68, -1.12, 12).map((x) => [x, 0.956, upper(0.956) + 0.005]), 0.007, black, 5);
    sheet('rubber', [[0.60, 0.965], [0.475, 0.965], [0.475, 1.075]].reverse(), [], black, { off: 0.006 });
    // slatted vent along the edge of the rear window: one dark panel with fine ribs
    { const e = (t, o) => { const y = mix(BELT, RAIL, t), x = mix(-1.53, -1.06, t) + o; return [x, y, upper(y) + 0.003]; }, t0 = 0.10, t1 = 0.90; skin('rubber', range(t0, t1, 6).map((t) => [e(t, 0.125), e(t, 0.045)]), '#0a0b0c', { dir: -1 }); for (const t of range(t0 + 0.03, t1 - 0.03, 19)) wire('rubber', [e(t, 0.047), e(t, 0.123)], 0.0045, '#1d2021', 5); wire('rubber', [e(t0, 0.045), e(t0, 0.125), ...range(t0, t1, 5).map((t) => e(t, 0.125)), e(t1, 0.045), ...range(t1, t0, 5).map((t) => e(t, 0.045))], 0.005, black, 5); }

    // ---- shut lines, bright strip, rub strip, pressed ribs
    gap([[0.70, 0.93], [0.712, 0.80], [0.712, 0.245]]); gap([[-0.18, 0.93], [-0.18, 0.245]]); gap([[-1.05, 0.93], [-1.035, 0.88], [-1.0, 0.81], [-0.945, 0.73], [-0.89, 0.64], [-0.855, 0.54], [-0.84, 0.42], [-0.835, 0.245]]);
    const line = (x) => 0.792 - 0.012 * x; gap([[1.80, line(1.8) + 0.012], [0.72, line(0.7) + 0.012]], 0.006); band('metal', -2.10, 1.79, line, 0.013, 0.007, '#6f7274');
    for (const [a, b] of [[-0.815, -0.19], [-0.17, 0.702], [0.722, 0.83]]) { band('rubber', a, b, 0.50, 0.058, 0.014, black); band('metal', a + 0.004, b - 0.004, 0.503, 0.011, 0.0165, '#777a7a'); }
    for (const [a, b] of [[-0.79, -0.22], [-0.14, 0.67]]) for (let i = 0; i < 4; i++) { band('enamel', a + i * 0.008, b, 0.432 - i * 0.033, 0.016, 0.0045, paint); gap([[a + i * 0.008, 0.421 - i * 0.033], [b, 0.421 - i * 0.033]], 0.006); }
    for (const [x, y] of [[-0.05, 0.868], [-0.80, 0.885]]) { const z = side(x, y); pillow('rubber', x, y, z, 0.14, 0.04, 0.012, '#101213', { e: 0.3, n: 12 }); hose('metal', [[x - 0.055, y + 0.004, z], [x - 0.045, y + 0.007, z + 0.024], [x, y + 0.009, z + 0.03], [x + 0.045, y + 0.007, z + 0.024], [x + 0.055, y + 0.004, z]], 0.0085, chrome, 12); B.cyl('metal', 0.008, 0.008, 8, loc(x - 0.088, y, z - 0.001, Math.PI / 2), chrome); }
    for (let i = 0; i < 5; i++) { const x = -1.49 - i * 0.02; wire('rubber', [0.825, 0.86, 0.895].map((y) => [x, y, side(x, y) + 0.0005]), 0.0055, dark, 5); }
    // mirror
    pillow('rubber', 0.545, 1.005, 0.795, 0.06, 0.045, 0.15, black, { e: 0.5, n: 12 }); pillow('rubber', 0.535, 1.028, 0.90, 0.085, 0.108, 0.165, black, { e: 0.45, ry: -0.12 }); quad('glass', [[0.4905, 0.985, 0.968], [0.4905, 0.985, 0.838], [0.4905, 1.07, 0.838], [0.4905, 1.07, 0.968]], '#59646a');

    // ---- wheels: tyre, pierced steel rim, hub
    for (const a of [-AX, AX]) { const R = (o = 0) => loc(a, WR, 0.632 + o, Math.PI / 2), L = (m, p, c, s = 32) => B.lathe(m, p, s, R(), c);
      L('rubber', [[0.17, 0.0], [0.27, -0.004], [0.302, 0.012], [0.314, 0.03], [0.315, 0.065], [0.309, 0.067], [0.309, 0.073], [0.315, 0.075], [0.315, 0.11], [0.309, 0.112], [0.309, 0.118], [0.315, 0.12], [0.314, 0.155], [0.303, 0.174], [0.285, 0.184], [0.25, 0.188], [0.205, 0.182], [0.19, 0.172]], '#1d1e1e');
      L('rubber', [[0.264, 0.1865], [0.262, 0.1905], [0.256, 0.1905], [0.254, 0.1870]], '#242626'); L('rubber', [[0.196, 0.168], [0.197, 0.181], [0.188, 0.183], [0.180, 0.168]], '#77756d'); L('rubber', [[0.180, 0.168], [0.172, 0.118], [0.160, 0.112]], '#3f3b35'); L('rubber', [[0.160, 0.112], [0.128, 0.132], [0.10, 0.137]], '#67645b'); L('rubber', [[0.10, 0.137], [0.075, 0.124], [0.055, 0.126]], '#4b473f'); L('rubber', [[0.055, 0.126], [0.05, 0.150], [0.038, 0.157], [0, 0.158]], '#5b584f');
      const disc = (r, ang, rad, y, c) => B.lathe('rubber', [[rad, y], [0, y + 0.0015]], 10, R().multiply(new THREE.Matrix4().makeTranslation(Math.sin(ang) * r, 0, Math.cos(ang) * r)), c); for (let i = 0; i < 14; i++) disc(0.146, i / 14 * 6.2832, 0.0128, 0.1275, '#060707'); for (let i = 0; i < 4; i++) { const q = i / 4 * 6.2832 + 0.4; B.cyl('metal', 0.011, 0.02, 6, R().multiply(new THREE.Matrix4().makeTranslation(Math.sin(q) * 0.072, 0.122, Math.cos(q) * 0.072)), '#4a4844'); } B.cyl('rubber', 0.03, 0.006, 14, R().multiply(new THREE.Matrix4().makeTranslation(0, 0.156, 0)), '#16191a');
      wire('rubber', [[a, WR, 0], [a, WR, 0.66]], 0.05, '#0c0e0f', 8); }

    // ---- front: lamps with depth, grille
    const fx = (z, o = 0) => bend(2.06, z) + o, face = (m, z0, z1, y0, y1, o, c, n = 2) => skin(m, [y0, y1].map((y) => range(z0, z1, n).map((z) => [fx(z, o), y, z])), c, { flat: true }), rim = (z0, z1, y0, y1, r, c, o = 0.01) => { const q = range(z0, z1, 3); wire('metal', [...q.map((z) => [fx(z, o), y0, z]), ...[...q].reverse().map((z) => [fx(z, o), y1, z]), [fx(z0, o), y0, z0]], r, c, 5); };
    face('rubber', 0, 0.378, 0.572, 0.806, 0.007, dark, 10); for (let i = 0; i < 7; i++) { const y = 0.597 + i * 0.0317; wire('metal', range(0, 0.37, 3).map((z) => [fx(z, 0.014), y, z]), 0.0062, '#54585a', 5); } for (const z of [0.12, 0.245]) wire('metal', [[fx(z, 0.009), 0.575, z], [fx(z, 0.009), 0.806, z]], 0.005, '#3a3d3f', 4); wire('metal', [[0, 0.572], [0.13, 0.572], [0.26, 0.572], [0.378, 0.572], [0.378, 0.808], [0.26, 0.808], [0.13, 0.808], [0, 0.808]].map(([z, y]) => [fx(z, 0.015), y, z]), 0.010, '#767a7b', 6);
    face('rubber', 0.38, 0.722, 0.560, 0.779, 0.007, '#141617', 12);
    for (const [a, b] of [[0.397, 0.543], [0.557, 0.700]]) { const m = (a + b) / 2, w = (b - a) / 2; skin('metal', range(-1, 1, 6).map((v) => range(-1, 1, 8).map((u) => { const z = m + u * w; return [fx(z, 0.030 - 0.023 * (1 - u ** 4) * (1 - v ** 4)), 0.672 + v * 0.082, z]; })), '#b9bbb3'); pillow('rubber', fx(m, 0.014), 0.672, m, 0.016, 0.03, 0.03, '#d8d4bd', { e: 1, n: 10 }); skin('glass', [0.590, 0.754].map((y) => range(a, b, 2).map((z) => [fx(z, 0.031), y, z])), '#ffffff', { to: glass }); for (const z of range(a, b, 7).slice(1, -1)) wire('rubber', [[fx(z, 0.031), 0.594, z], [fx(z, 0.031), 0.750, z]], 0.0012, '#8d918c', 3); rim(a, b, 0.590, 0.754, 0.006, '#7d8182', 0.030); }
    { const ys = [0.572, 0.664, 0.774], wrap = (y, o) => [[fx(0.715, 0.022 + o), y, 0.715], ...[2.058, 2.045, 2.025, 1.99, 1.94, 1.86, 1.79].map((x, i) => [bend(x, side(x, y)) + 0.018 * (1 - i / 6), y, side(x, y) + 0.011 + o])]; [['#a8561c', 1], ['#83857e', 0]].forEach(([c, h]) => skin('rubber', range(0, 1, 6).map((t) => wrap(mix(ys[h], ys[h + 1], t), 0.002 * (Math.round(t * 6) % 2))), c, { dir: 1 })); for (const y of ys) wire('rubber', wrap(y, 0.002), 0.005, '#242728', 5); for (const q of [0, 7]) wire('rubber', ys.map((y) => wrap(y, 0.001)[q]), 0.006, '#242728', 5); }

    // ---- bumpers: one soft profile swept round each end, its ends running into the body beside the wheel arch
    const P = [[-0.07, 0.360], [0.010, 0.360], [0.016, 0.361], [0.036, 0.380], [0.038, 0.384], [0.040, 0.390], [0.040, 0.443], [0.039, 0.446], [0.031, 0.449], [0.030, 0.452], [0.030, 0.466], [0.031, 0.469], [0.039, 0.472], [0.040, 0.475], [0.040, 0.525], [0.038, 0.532], [0.022, 0.550], [0.016, 0.553], [0.008, 0.554], [-0.12, 0.556]];
    const F = spline([[1.675, 0.765], [1.70, 0.818], [1.82, 0.822], [1.96, 0.806], [2.055, 0.765], [2.108, 0.69], [2.135, 0.57], [2.158, 0.33], [2.168, 0]], 32), K = spline([[-1.675, 0.765], [-1.70, 0.81], [-1.90, 0.806], [-2.12, 0.79], [-2.24, 0.745], [-2.31, 0.67], [-2.345, 0.55], [-2.375, 0.3], [-2.385, 0]], 32);
    for (const [Q, d, up] of [[F, 1, 0], [K, -1, 0.02]]) { const mid = Q.map(([x, z]) => [x, z]), off = (r, z) => Q.map((p) => [p[0] - r * d, Math.max(0, p[1] - z)]);
      sweep('rubber', mid, P.map(([o, y]) => [o, y + up]), grey, d, true); sweep('metal', mid.slice(6, 14), [[0.029, 0.450], [0.034, 0.453], [0.034, 0.465], [0.029, 0.468]].map(([o, y]) => [o, y + up]), '#77786f', d);
      sweep('rubber', off(0.025, 0.018), [[-0.30, 0.235], [-0.045, 0.228], [-0.040, 0.229], [-0.006, 0.300], [-0.003, 0.308], [-0.002, 0.372 + up]], '#131516', d, true); }
    { const z = 0.335, X = 2.19; hose('rubber', [[X - 0.03, 0.375, z], [X + 0.022, 0.385, z], [X + 0.036, 0.43, z], [X + 0.036, 0.54, z], [X + 0.02, 0.60, z], [X - 0.03, 0.628, z], [X - 0.11, 0.630, z]], 0.036, '#2e3132', 20, 10); pillow('rubber', X, 0.465, z, 0.07, 0.15, 0.105, '#292c2d', { e: 0.4 }); }
    pillow('rubber', 2.166, 0.411, 0.53, 0.035, 0.066, 0.17, black, { e: 0.25, ry: 0.13, n: 16 }); pillow('rubber', 2.176, 0.411, 0.53, 0.028, 0.046, 0.145, '#a8561c', { e: 0.25, ry: 0.13, n: 16 });

    // ---- rear (not in the picture): lamps that wrap the corner, lip on the boot lid
    const rx = (z, o = 0) => bend(-2.3, z) - o, ly = [0.60, 0.69, 0.782], rw = (y, o) => [...range(0.45, 0.68, 4).map((z) => [rx(z, 0.012 + o), y, z]), ...[-2.298, -2.285, -2.265, -2.235, -2.19, -2.14, -2.08].map((x, i) => [bend(x, side(x, y)) - 0.012 * (1 - i / 6), y, side(x, y) + 0.010 + o])];
    for (const [i, j, c] of [[0, 2, '#83857e'], [2, 4, '#6d1511'], [4, 11, '#a8561c']]) skin('rubber', range(0, 1, 8).map((t) => rw(mix(ly[0], ly[2], t), 0.002 * (Math.round(t * 8) % 2)).slice(i, j + 1)), c, { dir: -1 }); for (const y of [ly[0], ly[2]]) wire('rubber', rw(y, 0.001), 0.006, '#1b1d1e', 5); for (const q of [0, 2, 4, 11]) wire('rubber', ly.map((y) => rw(y, 0.002)[q] || rw(y, 0.002).at(-1)), 0.005, '#1b1d1e', 5);
    skin('enamel', [0, 0.15, 0.3, 0.40, 0.47, 0.52, 0.56, 0.59].map((z) => { const h = 1 - sm(0.44, 0.59, z); return [[-2.02, 0], [-2.08, 0.008], [-2.15, 0.028], [-2.23, 0.050], [-2.275, 0.056], [-2.298, 0.045], [-2.302, 0.01], [-2.302, -0.05]].map(([x, d], i) => [bend(x, z) - 0.004 * h, (i < 6 ? skinAt(Math.max(-2.29, x), z) : top(-2.3)) + d * h + 0.001, z]); }), paint, { dir: -1, up: true });
    ribbon([...range(0, 1, 24).map((t) => { const x = mix(-1.59, -2.298, t), z = 0.62; return [bend(x, z), skinAt(x, z) + 0.002, z]; }), ...[0.90, 0.87, 0.84, 0.80].map((y) => [rx(0.62, 0.002), y, 0.62])]); ribbon([0.62, 0.54, 0.43].map((z) => [rx(z, 0.0005), 0.80, z])); ribbon([0.80, 0.70, 0.60].map((y) => [rx(0.43, 0.0005), y, 0.43])); ribbon(range(0, 0.43, 4).map((z) => [rx(z, 0.0005), 0.60, z]));

    // ---- inside
    const seat = '#54453a', mid = '#6d5a48', trim = '#3a3530', plastic = '#1f2122';
    skin('cloth', [-1.5, -0.9, -0.2, 0.5, 0.86].map((x) => [[x, 0.33, 0], [x, 0.33, 0.66], [x, 0.36, 0.70]]), '#221f1c', { dir: -1 });
    skin('rubber', range(-1.5, 0.86, 8).map((x) => [[x, 0.34, 0.700], [x, 0.60, 0.712], [x, 0.90, 0.716], [x, 0.95, 0.745]]), trim, { dir: -1 }); // door cards
    for (const x of [0.28, -0.55]) { pillow('cloth', x, 0.72, 0.702, 0.56, 0.20, 0.03, seat, { e: 0.2, n: 16 }); pillow('rubber', x - 0.02, 0.625, 0.685, 0.36, 0.05, 0.075, plastic, { e: 0.5, n: 14 }); hose('rubber', [[x + 0.16, 0.60, 0.69], [x + 0.14, 0.595, 0.665], [x + 0.06, 0.56, 0.665]], 0.008, plastic, 8); pillow('rubber', x + 0.06, 0.56, 0.65, 0.022, 0.022, 0.03, plastic, { e: 0.8, n: 8 }); hose('metal', [[x + 0.20, 0.80, 0.70], [x + 0.19, 0.80, 0.682], [x + 0.12, 0.80, 0.684]], 0.006, chrome, 6); }
    // front seat: cushion and back with side bolsters, headrest on two rods
    { const z = 0.365, r = 0.30, bx = (h, f) => [-0.11 - Math.sin(r) * h + Math.cos(r) * f, 0.54 + Math.cos(r) * h + Math.sin(r) * f];
      pillow('cloth', 0.14, 0.505, z, 0.54, 0.15, 0.50, seat, { rz: 0.10 }); pillow('cloth', 0.15, 0.545, z, 0.49, 0.11, 0.28, mid, { rz: 0.10 }); for (const q of [-1, 1]) pillow('cloth', 0.13, 0.55, z + q * 0.20, 0.50, 0.12, 0.10, seat, { rz: 0.10, e: 0.5, n: 14 });
      { const [x, y] = bx(0.27, 0); pillow('cloth', x, y, z, 0.13, 0.62, 0.48, seat, { rz: r }); const [u, v2] = bx(0.27, 0.035); pillow('cloth', u, v2, z, 0.10, 0.56, 0.27, mid, { rz: r }); for (const q of [-1, 1]) { const [a, b] = bx(0.22, 0.05); pillow('cloth', a, b, z + q * 0.195, 0.10, 0.48, 0.095, seat, { rz: r, e: 0.5, n: 14 }); } }
      { const [x, y] = bx(0.68, 0.01); pillow('cloth', x, y, z, 0.085, 0.15, 0.26, seat, { rz: r * 0.7, e: 0.5 }); for (const q of [-0.05, 0.05]) { const [a, b] = bx(0.56, 0.0), [c, d] = bx(0.64, 0.005); wire('metal', [[a, b, z + q], [c, d, z + q]], 0.006, chrome, 6); } } pillow('rubber', 0.10, 0.395, z, 0.46, 0.10, 0.40, plastic, { e: 0.3, n: 14 }); }
    // rear bench, parcel shelf
    pillow('cloth', -0.86, 0.51, 0.34, 0.54, 0.19, 0.72, seat, { rz: 0.1, e: 0.3 }); pillow('cloth', -0.84, 0.545, 0.36, 0.48, 0.15, 0.46, mid, { rz: 0.1 }); pillow('cloth', -1.20, 0.80, 0.34, 0.15, 0.56, 0.72, seat, { rz: 0.36, e: 0.3 }); pillow('cloth', -1.165, 0.80, 0.36, 0.13, 0.48, 0.46, mid, { rz: 0.36 }); pillow('cloth', -1.315, 1.06, 0.36, 0.07, 0.11, 0.26, seat, { rz: 0.3, e: 0.5 });
    skin('cloth', [[-1.30, 0.995], [-1.45, 0.985], [-1.72, 0.975]].map(([x, y]) => [0, 0.35, 0.70].map((z) => [x + (x < -1.6 ? 0.21 * (z / 0.752) ** 2 : 0), y, z])), '#2b2825', { dir: 1 });
    // belt from the centre pillar, sun visor, grab handle
    hose('cloth', [[-0.19, 1.25, 0.60], [-0.17, 1.05, 0.69], [-0.18, 0.75, 0.695], [-0.18, 0.40, 0.69]], 0.011, '#191a1a', 12, 5); skin('cloth', [[0.335, 1.325], [0.20, 1.348]].map(([x, y]) => [0.07, 0.30, 0.50].map((z) => [x - 0.14 * (z / 0.6) ** 2, y - 0.02 * (z / 0.6) ** 2, z])), '#6e6a5e', { dir: 1, two: true });
    // dashboard: a padded shelf under the glass, a sloping face, heater slots
    skin('rubber', [[1.01, 0.962], [0.90, 0.968], [0.78, 0.962], [0.70, 0.944], [0.665, 0.905], [0.672, 0.86], [0.70, 0.78], [0.78, 0.66], [0.84, 0.50], [0.86, 0.33]].map(([x, y], i) => range(0, 0.715, 5).map((z) => [x - (i < 4 ? 0.33 * (z / 0.752) ** 2 * (1 - i / 4) : 0), y, z])), plastic, { dir: 1 });
    for (const z of [0.14, 0.60]) { pillow('rubber', 0.668, 0.878, z, 0.02, 0.05, 0.10, '#0c0d0e', { e: 0.3, n: 12 }); for (let i = 0; i < 3; i++) wire('rubber', [[0.656, 0.866 + i * 0.012, z - 0.042], [0.656, 0.866 + i * 0.012, z + 0.042]], 0.0025, '#34383a', 4); }
  });

  // ---- fixed to one side or to the middle
  const C = [0.50, 0.90, -0.365], tilt = 0.42, on = (a, r) => [C[0] - Math.sin(a) * r * Math.sin(tilt), C[1] + Math.sin(a) * r * Math.cos(tilt), C[2] + Math.cos(a) * r];
  wire('rubber', range(0, Math.PI * 2, 30).map((t) => on(t, 0.187)), 0.0135, '#141617', 8); for (const a of [0.15, Math.PI - 0.15, -Math.PI / 2]) wire('rubber', [[C[0] + 0.022, C[1], C[2]], on(a, 0.185)], 0.013, '#16181a', 6); pillow('rubber', C[0] + 0.012, C[1] - 0.008, C[2], 0.045, 0.085, 0.15, '#1a1c1d', { e: 0.5, rz: 0.4 }); wire('rubber', [[C[0] + 0.02, C[1], C[2]], [0.72, 0.81, C[2]]], 0.032, '#16181a', 8);
  for (const z of [0.05, -0.05]) hose('rubber', [[0.60, 0.865, C[2] + z], [0.575, 0.875, C[2] + z * 3], [0.57, 0.88, C[2] + z * 3.8]], 0.006, '#101112', 6);
  pillow('rubber', 0.72, 0.965, C[2], 0.20, 0.105, 0.36, '#1b1d1e', { e: 0.45 }); // instrument hood
  pillow('rubber', 0.705, 0.975, 0.0, 0.15, 0.13, 0.25, '#1b1d1e', { e: 0.35 }); for (const z of [-0.095, 0.095]) B.cyl('metal', 0.012, 0.016, 12, loc(0.632, 0.932, z, 0, 0, Math.PI / 2), '#8d8f8b');
  pillow('rubber', 0.36, 0.42, 0, 0.72, 0.19, 0.17, '#1c1e1f', { e: 0.3 }); hose('rubber', [[0.30, 0.50, 0], [0.285, 0.60, 0], [0.27, 0.66, 0]], 0.010, '#141617', 6); pillow('rubber', 0.27, 0.675, 0, 0.04, 0.045, 0.04, '#17191a', { e: 0.8, n: 12 }); hose('rubber', [[0.02, 0.50, 0.03], [-0.02, 0.525, 0.03], [-0.15, 0.55, 0.03]], 0.014, '#17191a', 6);
  pillow('rubber', 0.335, 1.275, 0, 0.03, 0.062, 0.22, black, { e: 0.4, rz: 0.1 }); wire('rubber', [[0.345, 1.29, 0], [0.37, 1.355, 0]], 0.008, black);
  // wipers, lying on the glass
  const onGlass = (z, h, o = 0.012) => { const p = front(Math.abs(z) / 0.752, h); return [p[0] + o * 0.75, p[1] + o * 0.7, z]; };
  for (const z of [-0.47, 0.02]) { wire('rubber', range(z, z + 0.50, 8).map((q) => onGlass(q, 0.085 + 0.05 * (q - z))), 0.0065, '#0b0c0d', 5); const p = z + 0.05; hose('rubber', [[screenX(p / 0.752) + 0.035, skinAt(1.05, p) - 0.002, p], onGlass(p + 0.05, 0.03, 0.03), onGlass(p + 0.20, 0.092, 0.018)], 0.0065, '#131516', 10, 5); pillow('rubber', screenX(p / 0.752) + 0.035, skinAt(1.05, p), p, 0.04, 0.03, 0.04, '#131516', { e: 0.8, n: 10 }); }
  // bonnet: badge, washer jets, air slots
  B.cyl('metal', 0.03, 0.005, 18, loc(1.90, skinAt(1.90, 0) - 0.002, 0, 0, 0, -0.12), '#63686a'); for (let i = 0; i < 9; i++) { const x = 1.02 + i * 0.016; wire('rubber', [0.34, 0.41, 0.48].map((z) => [x, skinAt(x, z) + 0.001, z]), 0.0045, '#0a0b0c', 4); } for (const z of [-0.2, 0.2]) pillow('rubber', 1.14, skinAt(1.14, z) + 0.003, z, 0.026, 0.014, 0.018, '#111314', { e: 0.7, n: 10 });
  { const X = bend(2.06, 0) + 0.022, r = 0.062; B.lathe('metal', [[r, -0.012], [r, 0], [r * 0.86, 0.004], [r * 0.82, 0.001], [0, 0.001]], 6, loc(X, 0.66, 0, 0, 0, -Math.PI / 2), '#8a8d8b'); B.lathe('rubber', [[r * 0.80, 0], [0, 0.002]], 6, loc(X + 0.0015, 0.66, 0, 0, 0, -Math.PI / 2), '#1a1d1e'); wire('metal', [[X + 0.005, 0.634, -0.027], [X + 0.005, 0.687, 0], [X + 0.005, 0.634, 0.027]], 0.006, '#a2a5a4', 5); wire('metal', [[X + 0.005, 0.648, -0.018], [X + 0.005, 0.648, 0.018]], 0.005, '#a2a5a4', 4); }
  // recovery gear under the plate
  pillow('metal', 2.185, 0.39, 0, 0.06, 0.085, 0.22, '#3e4244', { e: 0.3 }); for (const z of [-0.085, 0.085]) { pillow('metal', 2.225, 0.395, z, 0.05, 0.12, 0.026, '#4d5152', { e: 0.3, n: 12 }); B.cyl('metal', 0.014, 0.022, 8, loc(2.245, 0.42, z, 0, 0, -Math.PI / 2), '#6c7070'); }
  const loop = (x, y, z, r, c, t, sy = 1.25) => wire('metal', range(0, Math.PI * 2, 18).map((a) => [x + 0.004 * Math.sin(a * 2), y - Math.cos(a) * r * sy, z + Math.sin(a) * r]), t, c, 7); loop(2.235, 0.315, 0.12, 0.034, '#63686a', 0.0095); loop(2.20, 0.335, -0.56, 0.033, '#6d211d', 0.0105, 1.5); for (const z of [-0.56, 0.50]) pillow('metal', 2.165, 0.378, z, 0.10, 0.035, 0.035, '#3a3d3e', { e: 0.5, n: 10 });
  hose('cloth', [[2.19, 0.372, 0.50], [2.215, 0.325, 0.515], [2.22, 0.285, 0.47], [2.225, 0.27, 0.40], [2.235, 0.285, 0.30], [2.24, 0.33, 0.20], [2.238, 0.355, 0.12]], 0.013, '#7a2620', 26, 8);
  // ---- the eye: a self-driving unit bolted to the right wing, with its cable and aerials
  { const x = 0.95, y = 0.998, z = 0.60, yb = skinAt(x, z); pillow('rubber', x - 0.005, yb + 0.002, z, 0.15, 0.035, 0.12, '#17191a', { e: 0.3 }); pillow('rubber', x, y + 0.012, z, 0.17, 0.088, 0.14, '#565b5a', { e: 0.18, n: 24 }); pillow('rubber', x + 0.079, y + 0.012, z, 0.02, 0.07, 0.122, '#0f1112', { e: 0.25, n: 16 });
    for (const [q, r] of [[-0.029, 0.023], [0.031, 0.019]]) { const L = loc(x + 0.085, y + 0.014, z + q, 0, 0, -Math.PI / 2); B.lathe('metal', [[r + 0.006, 0], [r + 0.006, 0.02], [r, 0.02], [r, 0.008]], 18, L, '#2a2d2f'); B.lathe('glass', [[r, 0.009], [r * 0.6, 0.014], [0, 0.016]], 18, L, '#1b2a33'); } for (const a of [-0.055, 0.05]) for (const b of [-0.045, 0.045]) B.cyl('metal', 0.006, 0.005, 6, loc(x + a, y + 0.055, z + b), '#7c8080');
    B.lathe('rubber', [[0.012, 0], [0.010, 0.02], [0.006, 0.05], [0, 0.052]], 10, loc(x - 0.062, y + 0.054, z - 0.04), black); wire('rubber', [[x - 0.062, y + 0.09, z - 0.04], [x - 0.085, y + 0.22, z - 0.042], [x - 0.115, y + 0.36, z - 0.045]], 0.0035, black, 5);
    const yj = 0.665, xj = 0.80, zj = side(xj, yj); hose('rubber', [[x - 0.07, y + 0.01, z + 0.04], [x - 0.105, y + 0.008, z + 0.085], [x - 0.085, y - 0.015, z + 0.17], [x - 0.03, 0.92, 0.852], [x - 0.0, 0.83, 0.866], [x - 0.005, 0.745, 0.878], [x - 0.06, 0.685, 0.885], [xj + 0.03, yj, zj + 0.032]], 0.0105, '#131516', 40, 8); pillow('rubber', xj, yj, zj + 0.008, 0.09, 0.062, 0.035, '#26292a', { e: 0.25, n: 16 }); pillow('metal', xj, yj, zj + 0.03, 0.055, 0.042, 0.026, '#4c5051', { e: 0.3, n: 16 }); }
  for (const [x, z, l, r] of [[-0.42, 0.20, 0.50, -0.26], [-0.30, 0.02, 0.40, -0.12]]) { const y = roofY(Math.abs(z) / ROOFZ, (x + 1.16) / 1.56); B.lathe('rubber', [[0.026, -0.004], [0.022, 0.012], [0.010, 0.028], [0.007, 0.07], [0, 0.072]], 12, loc(x, y, z), black); wire('rubber', [[x, y + 0.06, z], [x + r * 0.45, y + l * 0.5, z], [x + r, y + l, z]], 0.0042, black, 5); }
  both(() => { const x = 0.79, y = 0.745; pillow('rubber', x, y, side(x, y) + 0.004, 0.066, 0.032, 0.022, '#a8561c', { e: 0.3, n: 14 }); }); // side repeaters
  { const c = [-1.80, 0.685], ring = range(0, Math.PI * 2, 24).map((a) => [c[0] + Math.cos(a) * 0.072, c[1] + Math.sin(a) * 0.078]); gap(ring, 0.006); } // filler flap, on the right
  hose('metal', [[-1.9, 0.25, -0.42], [-2.2, 0.215, -0.42], [-2.42, 0.20, -0.42]], 0.022, '#4a4038', 8, 12); B.cyl('metal', 0.014, 0.01, 12, loc(-2.3, 0.855, 0, 0, 0, Math.PI / 2), chrome);

  // ---- see-through glass and lettering are separate meshes
  const g = new THREE.BufferGeometry(), b = glass.b.glass; g.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2)); g.setIndex(b.i);
  const grime = canvasTex(256, 256, (c) => { c.clearRect(0, 0, 256, 256); c.fillStyle = 'rgba(18,24,26,.24)'; c.fillRect(0, 0, 256, 256); let q = 7; const R = (n) => (q = (q * 16807) % 2147483647) / 2147483647 * n; for (let i = 0; i < 900; i++) { c.fillStyle = `rgba(${120 + R(40)},${118 + R(36)},${104 + R(30)},${0.006 + R(0.018)})`; const x = R(256), y = R(256), r = 2 + R(16); c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); } for (let i = 0; i < 70; i++) { c.fillStyle = `rgba(140,138,124,${0.015 + R(0.035)})`; c.fillRect(R(256), R(200), 1 + R(2), 20 + R(90)); } }); grime.wrapS = grime.wrapT = THREE.RepeatWrapping;
  const pane = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: grime, roughness: 0.34, metalness: 0, envMapIntensity: 0.8, transparent: true, depthWrite: false })); pane.name = 'car glass'; group.add(pane);
  const label = (w, h, px, draw, p, rot) => { const t = canvasTex(px, Math.round(px * h / w), draw, Math.min(1, Math.max(w * 300, 90) / px)), m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, roughness: 0.55, alphaTest: 0.4 })); m.matrixAutoUpdate = true; loc(...p, ...rot).decompose(m.position, m.quaternion, m.scale); m.receiveShadow = true; group.add(m); };
  const number = (c, w, h) => { c.fillStyle = '#c3c5bd'; c.fillRect(0, 0, w, h); c.fillStyle = '#1b2a55'; c.fillRect(0, 0, w * 0.085, h); c.fillStyle = '#c9c5ae'; c.font = `700 ${h * 0.3}px Arial`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('NU', w * 0.043, h * 0.72, w * 0.07); c.fillStyle = '#15181b'; c.font = `700 ${h * 0.74}px "Helvetica Neue", Arial, sans-serif`; c.fillText(plate, w * 0.545, h * 0.55, w * 0.85); c.strokeStyle = '#2a2d30'; c.lineWidth = h * 0.05; c.strokeRect(0, 0, w, h); c.fillStyle = 'rgba(70,60,45,.25)'; for (let i = 0; i < 60; i++) c.fillRect((i * 73) % w, h * (0.6 + ((i * 37) % 40) / 100), 3, 2); };
  box('rubber', 2.207, 0.492, 0, 0.012, 0.118, 0.50, black); label(0.48, 0.105, 512, number, [2.2145, 0.492, 0], [0, Math.PI / 2, 0]);
  box('rubber', bend(-2.3, 0) - 0.006, 0.70, 0, 0.012, 0.118, 0.50, black); label(0.48, 0.105, 512, number, [bend(-2.3, 0) - 0.0135, 0.70, 0], [0, -Math.PI / 2, 0]);
  const badge = (c, w, h) => { c.fillStyle = '#c4c8c8'; c.textAlign = 'left'; c.textBaseline = 'middle'; c.font = `800 ${h * 0.46}px "Helvetica Neue", Arial, sans-serif`; c.fillText('ÅNGSTRÖM', w * 0.02, h * 0.30, w * 0.96); c.font = `italic 700 ${h * 0.34}px "Helvetica Neue", Arial, sans-serif`; c.fillText('AUTOMATIK', w * 0.02, h * 0.76, w * 0.7); };
  both((q) => { const x = 0.865, y = 0.858; label(0.19, 0.058, 384, badge, [x - 0.035, y, side(x, y) + 0.005], q > 0 ? [-0.16, 0.0, 0] : [-0.16, Math.PI, 0]); });
  // instruments and the map on its rollers
  const dials = (c, w, h) => { c.fillStyle = '#0c0d0e'; c.fillRect(0, 0, w, h); for (const [x, r, n] of [[0.28, 0.42, 10], [0.66, 0.42, 8], [0.90, 0.20, 4]]) { c.strokeStyle = c.fillStyle = '#b9b59c'; c.lineWidth = 2; c.beginPath(); c.arc(w * x, h * 0.52, h * r, 0, 7); c.stroke(); for (let i = 0; i <= n; i++) { const a = 2.4 + i / n * 4.6; c.beginPath(); c.moveTo(w * x + Math.cos(a) * h * r * 0.8, h * 0.52 + Math.sin(a) * h * r * 0.8); c.lineTo(w * x + Math.cos(a) * h * r * 0.95, h * 0.52 + Math.sin(a) * h * r * 0.95); c.stroke(); } c.strokeStyle = '#b5532a'; c.lineWidth = 3; c.beginPath(); c.moveTo(w * x, h * 0.52); c.lineTo(w * x + Math.cos(2.5) * h * r * 0.75, h * 0.52 + Math.sin(2.5) * h * r * 0.75); c.stroke(); } };
  label(0.27, 0.078, 384, dials, [0.6185, 0.962, -0.365], [0, -Math.PI / 2, 0]);
  const chart = (c, w, h) => { c.fillStyle = '#a49c80'; c.fillRect(0, 0, w, h); c.strokeStyle = '#5e5846'; for (let i = 0; i < 9; i++) { c.lineWidth = i % 3 ? 1.5 : 4; c.beginPath(); c.moveTo(0, h * (i * 0.13 - 0.05)); c.lineTo(w, h * (i * 0.13 + 0.06)); c.stroke(); c.beginPath(); c.moveTo(w * (i * 0.13), 0); c.lineTo(w * (i * 0.13 - 0.07), h); c.stroke(); } c.fillStyle = '#6f8288'; c.beginPath(); c.moveTo(w, h * 0.55); c.quadraticCurveTo(w * 0.6, h * 0.7, w * 0.65, h); c.lineTo(w, h); c.fill(); c.strokeStyle = '#a03a22'; c.lineWidth = 4; c.beginPath(); c.moveTo(w * 0.2, h); c.lineTo(w * 0.27, h * 0.45); c.lineTo(w * 0.7, h * 0.52); c.stroke(); };
  label(0.16, 0.074, 256, chart, [0.6255, 0.982, 0], [0, -Math.PI / 2, 0]);
  solidBox(cx, cs, 4.6, 1.75, ry);
}
