// The ÅNGSTRÖM saloon. Local axes: x forward, y up, z to the car's right; metres, wheels at x = ±1.25, ground at y = 0.
// Everything is drawn for the right-hand side and mirrored, except what is fixed to one side only.
import * as THREE from 'three';
import { Batch } from './build.js';
import { T, solidBox } from './city.js';

const AX = 1.25, WR = 0.315, ARCH = 0.375, SILL = 0.235, BELT = 0.945, EDGE = 0.07;
const sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, mix = (a, b, t) => a + (b - a) * t;
const curve = (pts) => (x) => { let i = 0; while (i < pts.length - 2 && x > pts[i + 1][0]) i++; const [a, b] = [pts[i], pts[i + 1]]; return mix(a[1], b[1], Math.max(0, Math.min(1, (x - a[0]) / (b[0] - a[0])))); };
// height of the body's upper edge, and half its width
const top = curve([[-2.3, 0.90], [-2.24, 0.945], [-2.1, 0.96], [-1.5, 0.985], [-1.2, 0.98], [0.5, 0.965], [0.8, 0.955], [1.3, 0.905], [1.75, 0.845], [1.97, 0.80], [2.03, 0.775], [2.06, 0.745]]);
const half = (x) => 0.845 * (1 - 0.085 * Math.pow(Math.max(0, x - 0.7) / 1.35, 2) - 0.085 * Math.pow(Math.max(0, -x - 0.8) / 1.5, 2));
const side = (x, y) => half(x) * (1 - (y < 0.6 ? 0.45 : 0.33) * (y - 0.6) ** 2);
const bend = (x, z) => x - 0.085 * (z / 0.8) ** 2 * sm(1.2, 2.05, x) + 0.07 * (z / 0.8) ** 2 * sm(1.4, 2.25, -x); // nose and tail are bowed in plan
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
  const skin = (m, G, c, { dir = 1, lining, to, flat } = {}) => {
    const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], X = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], at = (i, j) => G[Math.max(0, Math.min(G.length - 1, i))][Math.max(0, Math.min(G[0].length - 1, j))];
    const nor = G.map((r, i) => r.map((p, j) => { const n = X(sub(at(i + 1, j), at(i - 1, j)), sub(at(i, j + 1), at(i, j - 1))), l = Math.hypot(...n) * dir || 1; if (Math.abs(p[2]) < 1e-6 && !flat) n[2] = 0; return n.map((q) => q / l); }));
    const V = G.map((r) => { let d = 0; return r.map((p, j) => (d += j ? Math.hypot(...sub(p, r[j - 1])) : p[1])); });
    for (let i = 0; i < G.length - 1; i++) for (let j = 0; j < G[0].length - 1; j++) { let I = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]]; if (dir < 0) I = I.reverse();
      const P = I.map(([a, b]) => G[a][b]), ns = flat ? null : I.map(([a, b]) => nor[a][b]); quad(m, P, c, ns, I.map(([a, b]) => [G[a][b][0] + G[a][b][2] * 0.3, V[a][b]]), to);
      if (lining) quad('rubber', [...I].reverse().map(([a, b]) => G[a][b].map((q, h) => q - nor[a][b][h] * 0.016)), lining, [...I].reverse().map(([a, b]) => nor[a][b].map((q) => -q))); }
  };
  const range = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => mix(a, b, i / n));
  // a raised band that follows the body side
  const band = (m, x0, x1, y, h, d, c, f = side, n = Math.ceil(Math.abs(x1 - x0) / 0.14)) => { const Y = typeof y === 'function' ? y : () => y; skin(m, range(x0, x1, n).map((x) => [[-h / 2, -0.004], [-h / 2, d], [h / 2, d], [h / 2, -0.004]].map(([a, o]) => [bend(x, f(x, Y(x))), Y(x) + a, f(x, Y(x) + a) + o])), c, { flat: true }); };
  const gap = (pts, w = 0.008) => { pts = pts.flatMap((p, i) => { const q = pts[i + 1]; if (!q) return [p]; const n = Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 0.06); return range(0, 1, n).slice(0, -1).map((t) => [mix(p[0], q[0], t), mix(p[1], q[1], t)]); }); for (let i = 0; i < pts.length - 1; i++) { const [a, b] = [pts[i], pts[i + 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / l * w / 2, ny = (b[0] - a[0]) / l * w / 2, P = (x, y) => [bend(x, side(x, y)), y, side(x, y) + 0.004]; const q = [P(a[0] - nx, a[1] - ny), P(b[0] - nx, b[1] - ny), P(b[0] + nx, b[1] + ny), P(a[0] + nx, a[1] + ny)]; quad('rubber', (q[1][0] - q[0][0]) * (q[2][1] - q[0][1]) - (q[1][1] - q[0][1]) * (q[2][0] - q[0][0]) > 0 ? q : q.reverse(), '#07090a'); } };
  // a profile [[out, y], ...] swept along a path [[x, z], ...] from the flank to the middle of the car
  const sweep = (m, path, prof, c, dir) => { const nr = path.map((_, i) => { const a = path[Math.max(0, i - 1)], b = path[Math.min(path.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) * dir; return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; }); nr[nr.length - 1] = [dir, 0];
    for (let j = 0; j < prof.length - 1; j++) skin(m, path.map(([x, z], i) => [prof[j], prof[j + 1]].map(([d, y]) => [x + nr[i][0] * d, y, Math.max(0, z + nr[i][1] * d)])), c, { dir }); };
  // an outline in side view, laid on the flank of the cabin, with holes
  const fillet = (P, r) => P.flatMap((p, i) => { const a = P[(i + P.length - 1) % P.length], b = P[(i + 1) % P.length], la = Math.hypot(a[0] - p[0], a[1] - p[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]), A = [0, 1].map((q) => p[q] + (a[q] - p[q]) * r / la), Z = [0, 1].map((q) => p[q] + (b[q] - p[q]) * r / lb); return [0, 0.25, 0.5, 0.75, 1].map((t) => [0, 1].map((q) => A[q] * (1 - t) ** 2 + 2 * p[q] * t * (1 - t) + Z[q] * t * t)); });
  const sheet = (m, out, holes, c, o = {}) => { const all = [out, ...holes].flat(), off = o.off || 0, U = ([x, y]) => [x, y, upper(y) + off], slope = ([, y]) => [0, -(upper(y + 0.01) - upper(y - 0.01)) / 0.02, 1];
    for (const t of THREE.ShapeUtils.triangulateShape(out.map((p) => new THREE.Vector2(...p)), holes.map((h) => h.map((p) => new THREE.Vector2(...p))))) { let [a, b, d] = t.map((i) => all[i]); if ((b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0]) < 0) [b, d] = [d, b]; const q = [a, b, d, d]; quad(m, q.map(U), c, q.map(slope), q, o.to); if (o.lining) { const e = [a, d, b, b]; quad('rubber', e.map((p) => { const w = U(p); w[2] -= 0.016; return w; }), o.lining, e.map((p) => slope(p).map((z) => -z))); } } };

  const paint = color, black = '#14171a', grey = '#3b3e40', chrome = '#8d9294', dark = '#0c0e0f', cloth = '#2b2d2d';
  const windowF = fillet([[0.585, 0.972], [0.235, 1.318], [-0.135, 1.318], [-0.135, 0.972]], 0.03), windowR = fillet([[-0.225, 0.972], [-0.225, 1.318], [-0.80, 1.312], [-1.05, 0.985]], 0.035);
  both(() => {
    // ---- body: flanks with the wheel arches cut out, shoulders, bonnet and boot
    const xs = [...new Set([...range(-2.3, -2.1, 4), ...range(-2.1, -AX - ARCH - 0.001, 4), ...range(-1, 1, 16).map((t) => -AX + Math.sin(t * Math.PI / 2) * ARCH), ...range(-AX + ARCH + 0.001, AX - ARCH - 0.001, 13), ...range(-1, 1, 16).map((t) => AX + Math.sin(t * Math.PI / 2) * ARCH), ...range(AX + ARCH + 0.001, 1.97, 4), 2.0, 2.03, 2.05, 2.06])].sort((a, b) => a - b);
    const low = (x) => { const d = Math.min(Math.abs(x - AX), Math.abs(x + AX)); return d <= ARCH + 1e-6 ? Math.max(SILL, WR + Math.sqrt(Math.max(0, ARCH * ARCH - d * d))) : SILL + 0.10 * sm(1.7, 2.0, Math.abs(x)); };
    const flank = (x) => { const y1 = top(x) - EDGE, y0 = low(x); return range(0, 1, 9).map((t) => { const y = mix(y0, y1, t), z = side(x, y); return [bend(x, z), y, z]; }); };
    const arc = (x) => { const y = top(x) - EDGE, z = side(x, y) - EDGE; return [1, 2, 3, 4, 5].map((i) => { const a = i / 5 * Math.PI / 2, q = z + Math.cos(a) * EDGE; return [bend(x, q), y + Math.sin(a) * EDGE, q]; }); };
    const crown = (x) => { const y = top(x), z = side(x, y - EDGE) - EDGE; return range(1, 0, 7).slice(1).map((t) => [bend(x, z * t), y + 0.035 * (1 - t * t) * sm(-2.3, -2.1, x), z * t]); };
    skin('enamel', xs.map((x) => [...flank(x), ...arc(x)]), paint);
    for (const part of [xs.filter((x) => x > 0.6), xs.filter((x) => x < -1.38)]) skin('enamel', part.map((x) => [arc(x)[4], ...crown(x)]), paint);
    for (const [x, d] of [[2.06, 1], [-2.3, -1]]) skin('enamel', range(0.34, top(x) - EDGE, 5).concat([top(x) - 0.02, top(x) + 0.03]).map((y) => range(0, 1, 6).map((t) => { const z = side(x, Math.min(y, top(x) - EDGE)) * t - (y > top(x) - EDGE ? 0.03 * t : 0); return [bend(x, z), y, z]; })), paint, { dir: d });
    // wheel houses, arch lips, floor
    for (const a of [-AX, AX]) { const ring = range(-0.06, 1.06, 18).map((t) => [a - Math.cos(t * Math.PI) * ARCH, WR + Math.sin(t * Math.PI) * ARCH]);
      skin('rubber', ring.map(([x, y]) => [[x, y, 0.5], [x, y, side(x, y) - 0.002]]), '#090b0c', { dir: 1 }); quad('rubber', [[a - 0.4, 0.2, 0.5], [a + 0.4, 0.2, 0.5], [a + 0.4, 0.75, 0.5], [a - 0.4, 0.75, 0.5]], '#090b0c');
      const lip = (r, o) => ring.slice(1, -1).map(([x, y]) => { const X = a + (x - a) * r, Y = WR + (y - WR) * r; return [bend(X, side(X, Y)), Y, side(X, Y) + o]; }); const L = [lip(0.985, -0.01), lip(0.985, 0.014), lip(1.06, 0.014), lip(1.12, 0.001)]; skin('enamel', L[0].map((_, i) => L.map((l) => l[i])), paint); }
    quad('rubber', [[-2.2, 0.26, 0.78], [-2.2, 0.26, 0], [2.0, 0.26, 0], [2.0, 0.26, 0.78]].reverse(), '#08090a'); for (const s of [-1, 1]) quad('rubber', s > 0 ? [[-0.87, SILL + 0.002, 0.62], [0.87, SILL + 0.002, 0.62], [0.87, SILL + 0.002, 0.785], [-0.87, SILL + 0.002, 0.785]].reverse() : [[-0.87, 0.19, 0.55], [0.87, 0.19, 0.55], [0.87, 0.25, 0.62], [-0.87, 0.25, 0.62]], '#0a0c0d');

    // ---- cabin: one sheet with two window openings, roof, screen pillars
    const flankTop = [[0.70, BELT - 0.006], [0.26, RAIL], [-0.14, RAIL], [-0.6, RAIL], [-1.06, RAIL], [-1.53, BELT + 0.012], [-1.0, BELT - 0.006], [-0.2, BELT - 0.006]];
    sheet('enamel', flankTop, [windowF, windowR], paint, { lining: '#1a1c1d' });
    skin('enamel', range(0, 1, 10).map((t) => [1, 0.98, 0.94, 0.88, 0.75, 0.5, 0.25, 0].map((s) => [roofX(s, t), roofY(s, t), s === 1 ? ROOFZ + 0.012 : s * ROOFZ])), paint, { lining: '#54544e' });
    const pane = (t, b, lo, hi, dir) => { const at = (s, h) => { const A = b(s), Z = [roofX(s, t), roofY(s, t), s * (ROOFZ + 0.012)], bow = 0.03 * Math.sin(Math.PI * h) * dir; return [mix(A[0], Z[0], h) + bow, mix(A[1], Z[1], h), mix(A[2], Z[2], h)]; };
      skin('glass', range(0, 0.93, 8).map((s) => range(lo, hi, 5).map((h) => at(s, h))), '#ffffff', { dir: -dir, to: glass });
      skin('enamel', range(0.93, 1, 2).map((s) => range(0, 1, 5).map((h) => at(s, h))), paint, { dir: -dir, lining: '#1a1c1d' }); skin('rubber', range(0, 0.93, 8).map((s) => [at(s, 0), at(s, lo)]), dark, { dir: -dir }); skin('enamel', range(0, 0.93, 8).map((s) => [at(s, hi), at(s, 1)]), paint, { dir: -dir, lining: '#1a1c1d' });
      wire('rubber', [...range(0, 0.93, 8).map((s) => at(s, lo)), ...range(lo, hi, 5).map((h) => at(0.93, h)), ...range(0.93, 0, 8).map((s) => at(s, hi))], 0.011, black, 5); return at; };
    const front = pane(1, (s) => [1.03 - 0.33 * s * s, 0.985 - 0.035 * s * s, s * 0.752], 0.05, 0.95, 1), rear = pane(0, (s) => [-1.74 + 0.21 * s * s, 0.995 - 0.035 * s * s, s * 0.752], 0.06, 0.94, -1);
    for (const w of [windowF, windowR]) { sheet('glass', w, [], '#ffffff', { off: -0.008, to: glass }); wire('rubber', [...w, w[0]].map(([x, y]) => [x, y, upper(y) + 0.002]), 0.0085, black, 5); }
    wire('rubber', [[-0.86, 0.978, upper(0.978) + 0.001], [-0.70, 1.313, upper(1.313) + 0.001]], 0.010, black, 5); wire('metal', [[0.69, 0.953, upper(0.953) + 0.006], [-1.1, 0.957, upper(0.957) + 0.006]], 0.007, black, 5);
    wire('enamel', range(0, 1, 8).map((t) => [roofX(1, t), RAIL + 0.002, ROOFZ + 0.012]), 0.009, paint, 6);
    // louvres beside the rear window
    for (let i = 0; i < 9; i++) { const t = 0.13 + i * 0.085, a = [mix(-1.49, -1.06, t) + 0.045, mix(BELT, RAIL, t)], b = [a[0] + 0.095, a[1] - 0.012], z = (p, o) => [p[0], p[1], upper(p[1]) + o]; quad('rubber', [z(a, 0.003), z(b, 0.003), z([b[0], b[1] + 0.027], 0.012), z([a[0], a[1] + 0.027], 0.012)], i % 2 ? '#15191b' : '#0b0d0e'); }

    // ---- shut lines, bright strip, rub strip, pressed ribs
    gap([[0.70, 0.94], [0.715, 0.80], [0.715, 0.27]]); gap([[-0.18, 0.94], [-0.18, 0.27]]); gap([[-1.06, 0.94], [-1.0, 0.82], [-0.86, 0.60], [-0.83, 0.27]]); gap([[-0.83, 0.272], [0.715, 0.272]], 0.006);
    const line = (x) => 0.792 - 0.012 * x; gap([[1.80, line(1.8) + 0.012], [0.72, line(0.7) + 0.012]], 0.006); band('metal', -2.24, 1.79, line, 0.014, 0.008, chrome);
    for (const [a, b] of [[-0.82, -0.19], [-0.17, 0.705], [0.725, 0.855], [1.66, 1.80], [-1.90, -1.65]]) { band('rubber', a, b, 0.50, 0.062, 0.016, black); band('metal', a + 0.006, b - 0.006, 0.503, 0.013, 0.021, chrome); }
    for (const [a, b] of [[-0.79, -0.23], [-0.13, 0.67]]) for (let i = 0; i < 4; i++) { band('enamel', a + i * 0.008, b, 0.432 - i * 0.033, 0.015, 0.006, paint); gap([[a + i * 0.008, 0.421 - i * 0.033], [b, 0.421 - i * 0.033]], 0.005); }
    for (const [x, y] of [[-0.05, 0.868], [-0.80, 0.885]]) { const z = side(x, y); box('rubber', x, y, z + 0.001, 0.135, 0.034, 0.012, black); wire('metal', [[x - 0.055, y + 0.006, z + 0.004], [x - 0.04, y + 0.008, z + 0.03], [x + 0.045, y + 0.008, z + 0.03], [x + 0.06, y + 0.006, z + 0.004]], 0.009, chrome); B.cyl('metal', 0.008, 0.01, 8, loc(x - 0.085, y, z - 0.001, Math.PI / 2), chrome); }
    for (let i = 0; i < 5; i++) { const x = -1.47 - i * 0.021; quad('rubber', [[x - 0.006, 0.825, side(x, 0.825) + 0.003], [x + 0.006, 0.825, side(x, 0.825) + 0.003], [x + 0.006, 0.90, side(x, 0.90) + 0.003], [x - 0.006, 0.90, side(x, 0.90) + 0.003]], dark); } band('enamel', -1.575, -1.45, 0.908, 0.01, 0.007, paint);
    // mirror
    box('rubber', 0.56, 0.985, 0.79, 0.09, 0.035, 0.09, black); { const m = [[0.48, 0.96], [0.60, 0.965], [0.625, 1.0], [0.615, 1.065], [0.585, 1.085], [0.48, 1.085]]; const ring = (z, g) => m.map(([x, y]) => [0.55 + (x - 0.55) * g, 1.022 + (y - 1.022) * g, z]); const R = [ring(0.80, 0.85), ring(0.825, 1), ring(0.965, 1), ring(0.99, 0.8)]; for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) quad('rubber', [R[j][i], R[j + 1][i], R[j + 1][(i + 1) % 6], R[j][(i + 1) % 6]].reverse(), black); quad('rubber', [R[3][0], R[3][1], R[3][2], R[3][3]], black); quad('rubber', [R[3][0], R[3][3], R[3][4], R[3][5]], black); quad('glass', [[0.478, 0.97, 0.955], [0.478, 0.97, 0.835], [0.478, 1.075, 0.835], [0.478, 1.075, 0.955]].reverse(), '#4a5458'); }

    // ---- wheels: tyre, pierced steel rim, hub
    for (const a of [-AX, AX]) { const R = (o = 0) => loc(a, WR, 0.632 + o, Math.PI / 2), L = (m, p, c, s = 28) => B.lathe(m, p, s, R(), c), w = (p) => (k > 0 ? p : p.map(([r, y]) => [r, y]));
      L('rubber', w([[0.17, 0.0], [0.27, -0.004], [0.302, 0.012], [0.314, 0.03], [0.315, 0.065], [0.309, 0.067], [0.309, 0.073], [0.315, 0.075], [0.315, 0.11], [0.309, 0.112], [0.309, 0.118], [0.315, 0.12], [0.314, 0.155], [0.303, 0.174], [0.285, 0.184], [0.25, 0.188], [0.205, 0.182], [0.19, 0.172]]), '#1b1d1e');
      L('rubber', [[0.264, 0.1865], [0.262, 0.1915], [0.256, 0.1915], [0.254, 0.1870]], '#232627'); L('metal', [[0.196, 0.168], [0.197, 0.181], [0.188, 0.183], [0.180, 0.168], [0.172, 0.118], [0.160, 0.112], [0.128, 0.132], [0.10, 0.137], [0.075, 0.124], [0.055, 0.126], [0.05, 0.150], [0.038, 0.157], [0, 0.158]], '#a3a6a3');
      const disc = (r, ang, rad, y, c, m = 'rubber') => B.lathe(m, [[rad, y], [0, y + 0.0015]], 10, R().multiply(new THREE.Matrix4().makeTranslation(Math.sin(ang) * r, 0, Math.cos(ang) * r)), c); for (let i = 0; i < 14; i++) disc(0.146, i / 14 * 6.2832, 0.0128, 0.1275, '#060707'); for (let i = 0; i < 4; i++) { const q = i / 4 * 6.2832 + 0.4; B.cyl('metal', 0.011, 0.02, 6, R().multiply(new THREE.Matrix4().makeTranslation(Math.sin(q) * 0.072, 0.122, Math.cos(q) * 0.072)), '#4c4f4f'); } B.cyl('rubber', 0.03, 0.006, 14, R().multiply(new THREE.Matrix4().makeTranslation(0, 0.156, 0)), '#16191a');
      box('rubber', a, WR, 0.33, 0.09, 0.09, 0.66, '#0c0e0f'); box('rubber', a - 0.43, 0.25, 0.71, 0.012, 0.25, 0.2, '#101213', 0, 0, -0.1); }

    // ---- front: lamps, grille, bumper
    const fx = (z, o = 0) => bend(2.06, z) + o, face = (m, z0, z1, y0, y1, o, c, n = 2) => skin(m, range(y0, y1, 1).map((y) => range(z0, z1, n).map((z) => [fx(z, o), y, z])), c, { flat: true }), rim = (z0, z1, y0, y1, r, c, o = 0.01) => wire('metal', [[fx(z0, o), y0, z0], [fx(z1, o), y0, z1], [fx(z1, o), y1, z1], [fx(z0, o), y1, z0], [fx(z0, o), y0, z0]], r, c, 5);
    face('rubber', 0, 0.375, 0.575, 0.742, 0.004, dark, 4); for (let i = 0; i < 6; i++) { const y = 0.594 + i * 0.0265; wire('metal', range(0, 0.365, 3).map((z) => [fx(z, 0.016), y, z]), 0.0062, '#5d6163', 5); } for (const z of [0.12, 0.245]) wire('metal', [[fx(z, 0.011), 0.58, z], [fx(z, 0.011), 0.738, z]], 0.005, '#3a3d3f', 4); wire('metal', [...range(0, 0.375, 3).map((z) => [fx(z, 0.012), 0.575, z]), ...range(0.375, 0, 3).map((z) => [fx(z, 0.012), 0.744, z])], 0.009, chrome, 6);
    face('rubber', 0.385, 0.70, 0.572, 0.745, 0.003, '#1a1d1e', 3); for (const [a, b, c] of [[0.40, 0.535, '#b9bcb4'], [0.55, 0.69, '#a9ada6']]) { face('glass', a, b, 0.595, 0.725, 0.012, c, 2); rim(a, b, 0.595, 0.725, 0.006, chrome, 0.012); for (let i = 1; i < 6; i++) { const z = mix(a, b, i / 6); wire('glass', [[fx(z, 0.0115), 0.60, z], [fx(z, 0.0115), 0.72, z]], 0.002, '#7e837f', 3); } } rim(0.387, 0.703, 0.575, 0.743, 0.008, grey, 0.008);
    { const ys = [0.575, 0.655, 0.742], wrap = (y, o) => [...range(0.708, 0.765, 2).map((z) => [fx(z, 0.014 + o), y, z]), ...[2.035, 1.99, 1.94, 1.86, 1.79].map((x) => [bend(x, side(x, y)) + 0.006, y, side(x, y) + 0.012 + o])]; [['#cf6410', 1], ['#a3a6a0', 0]].forEach(([c, h]) => skin('enamel', [wrap(ys[h], 0), wrap(ys[h + 1], 0)], c, { dir: 1, flat: true })); for (const y of ys) wire('rubber', wrap(y, 0.001), 0.005, '#2b2e2f', 4); wire('rubber', [[1.79, ys[0]], [1.79, ys[2]]].map(([x, y]) => [bend(x, side(x, y)), y, side(x, y) + 0.009]), 0.005, '#2b2e2f', 4); }
    const F = [[1.655, 0.825], [1.82, 0.822], [1.96, 0.806], [2.05, 0.765], [2.105, 0.69], [2.13, 0.58], [2.155, 0.35], [2.165, 0]], prof = [[-0.06, 0.362], [0.02, 0.365], [0.036, 0.385], [0.036, 0.445], [0.028, 0.45], [0.028, 0.468], [0.036, 0.473], [0.036, 0.532], [0.02, 0.552], [-0.10, 0.555]];
    sweep('rubber', F, prof, grey, 1); sweep('metal', F.slice(0, 3), [[0.030, 0.449], [0.034, 0.452], [0.034, 0.466], [0.030, 0.469]], '#a5a294', 1); quad('rubber', [[1.655, 0.362, 0.77], [1.655, 0.362, 0.861], [1.655, 0.555, 0.861], [1.655, 0.555, 0.77]].reverse(), grey);
    sweep('rubber', F.map(([x, z], i) => [x - 0.03, Math.max(0, z - 0.02)]), [[-0.12, 0.20], [-0.02, 0.205], [0.0, 0.29], [0.004, 0.362]], black, 1);
    { const z = 0.335, X = 2.20; for (const [m, x, y, sx, sy, sz] of [['rubber', X, 0.475, 0.07, 0.235, 0.085], ['rubber', X - 0.025, 0.605, 0.07, 0.05, 0.085]]) box(m, x, y, z, sx, sy, sz, '#303335'); wire('rubber', [[X + 0.02, 0.37, z], [X + 0.037, 0.42, z], [X + 0.037, 0.55, z], [X + 0.01, 0.615, z], [X - 0.06, 0.632, z]], 0.032, '#383b3d', 8); }
    box('rubber', 2.160, 0.458, 0.53, 0.03, 0.075, 0.17, black, 0, -0.13); box('enamel', 2.170, 0.458, 0.53, 0.022, 0.055, 0.145, '#cf6410', 0, -0.13);

    // ---- rear (not in the picture)
    const rx = (z, o = 0) => bend(-2.3, z) - o, back = (m, z0, z1, y0, y1, o, c) => skin(m, range(y0, y1, 1).map((y) => range(z0, z1, 3).map((z) => [rx(z, o), y, z])), c, { dir: -1, flat: true });
    for (const [a, b, c] of [[0.43, 0.55, '#8d918b'], [0.55, 0.66, '#8c1510'], [0.66, 0.765, '#cf6410']]) back('enamel', a, b, 0.605, 0.775, 0.008, c); back('rubber', 0.42, 0.775, 0.59, 0.79, 0.004, black); for (const z of [0.55, 0.66]) wire('rubber', [[rx(z, 0.009), 0.605, z], [rx(z, 0.009), 0.775, z]], 0.004, black, 4);
    skin('enamel', [0.605, 0.69, 0.775].map((y) => [-2.10, -2.18, -2.26].map((x) => [bend(x, side(x, y)), y, side(x, y) + 0.006])), '#8c1510', { dir: -1, flat: true });
    const K = [[-1.66, 0.815], [-1.95, 0.806], [-2.14, 0.79], [-2.25, 0.745], [-2.315, 0.67], [-2.345, 0.56], [-2.38, 0.3], [-2.39, 0]]; sweep('rubber', K, prof.map(([d, y]) => [d, y + 0.02]), grey, -1); sweep('metal', K.slice(0, 3), [[0.030, 0.469], [0.034, 0.472], [0.034, 0.486], [0.030, 0.489]], '#a5a294', -1); sweep('rubber', K.map(([x, z]) => [x + 0.04, Math.max(0, z - 0.02)]), [[-0.10, 0.24], [-0.01, 0.245], [0, 0.382]], black, -1);
    // lip on the boot lid
    skin('enamel', range(0, 0.70, 6).map((z) => [[-2.06, top(-2.06) + 0.028], [-2.17, 1.005], [-2.285, 1.022], [-2.30, 1.008], [-2.285, 0.93]].map(([x, y]) => [bend(x, z), y - 0.02 * (z / 0.7) ** 2, z])), paint, { dir: 1 }); quad('enamel', [[-2.06, 0.94, 0.70], [-2.245, 0.90, 0.70], [-2.235, 1.0, 0.70], [-2.11, 0.985, 0.70]].reverse(), paint);

    // ---- inside: tub, seats, lining
    quad('rubber', [[-1.5, 0.3, 0.70], [-1.5, 0.94, 0.72], [0.72, 0.94, 0.72], [0.72, 0.3, 0.70]], '#1a1c1c'); quad('rubber', [[-1.5, 0.32, 0], [-1.5, 0.32, 0.7], [0.9, 0.32, 0.7], [0.9, 0.32, 0]], '#141515');
    box('rubber', -1.53, 0.66, 0.36, 0.3, 0.60, 0.72, '#1e2020'); box('rubber', 0.80, 0.80, 0.36, 0.34, 0.24, 0.72, '#191b1c'); box('rubber', 0.66, 0.90, 0.36, 0.10, 0.07, 0.70, '#222526');
    box('rubber', 0.12, 0.50, 0.35, 0.52, 0.16, 0.50, cloth); box('rubber', -0.16, 0.79, 0.35, 0.13, 0.56, 0.48, cloth, 0, 0, 0.22); box('rubber', -0.235, 1.135, 0.35, 0.085, 0.16, 0.25, cloth, 0, 0, 0.16); box('rubber', -0.225, 1.06, 0.35, 0.03, 0.12, 0.13, black, 0, 0, 0.2);
    box('rubber', -0.90, 0.50, 0.34, 0.5, 0.18, 0.68, cloth); box('rubber', -1.19, 0.80, 0.34, 0.14, 0.52, 0.68, cloth, 0, 0, 0.3); box('rubber', -1.27, 1.06, 0.34, 0.07, 0.11, 0.24, cloth, 0, 0, 0.25);
    box('rubber', 0.24, 1.335, 0.33, 0.13, 0.012, 0.34, '#3a3b38', 0, 0, -0.15);
  });

  // ---- fixed to one side or to the middle
  const skinY = (x) => top(x) + 0.035;
  for (const z of [-0.37]) { const C = [0.50, 0.905, z], a = 0.42; wire('rubber', range(0, Math.PI * 2, 22).map((t) => [C[0] - Math.sin(t) * 0.185 * Math.sin(a), C[1] + Math.sin(t) * 0.185 * Math.cos(a), C[2] + Math.cos(t) * 0.185]), 0.013, '#0d0f10', 6); wire('rubber', [[C[0], C[1], z - 0.18], [C[0] + 0.03, C[1] - 0.01, z], [C[0], C[1], z + 0.18]], 0.014, black); wire('rubber', [[C[0] + 0.02, C[1], z], [0.68, 0.86, z]], 0.026, black); }
  box('rubber', 0.655, 0.965, 0.02, 0.08, 0.10, 0.22, '#1a1c1d'); box('flat', 0.613, 0.968, 0.02, 0.004, 0.072, 0.15, '#8f8a72'); for (const z of [-0.07, 0.11]) B.cyl('metal', 0.012, 0.014, 10, loc(0.615, 0.945, z, 0, 0, Math.PI / 2), chrome); // paper map on rollers
  wire('rubber', [[0.30, 1.37, 0], [0.33, 1.31, 0]], 0.008, black); box('rubber', 0.335, 1.285, 0, 0.022, 0.06, 0.22, black, 0, 0, 0.1);
  // wipers
  for (const z of [-0.36, 0.18]) { const e = z + 0.50, gx = (q, h) => { const s = Math.abs(q) / 0.752; return [mix(1.03 - 0.33 * s * s, 0.40 - 0.14 * s * s, h) + 0.045 + 0.03 * Math.sin(Math.PI * h), mix(0.985 - 0.035 * s * s, 1.37, h) + 0.012, q]; }; wire('rubber', [gx(z, 0.0), gx(z + 0.25, 0.10)], 0.008, black); wire('rubber', [gx(z - 0.03, 0.095), gx(e - 0.02, 0.135)], 0.007, '#090a0b'); B.cyl('rubber', 0.017, 0.045, 10, loc(1.03 - 0.33 * (z / 0.752) ** 2 + 0.035, 0.965, z), black); }
  // bonnet: badge, washer jets, air slots
  B.cyl('metal', 0.03, 0.006, 16, loc(1.93, skinY(1.93) - 0.005, 0, 0, 0, -0.2), '#6b7072'); for (let i = 0; i < 9; i++) wire('rubber', [[0.98 + i * 0.016, skinY(0.98 + i * 0.016) - 0.0115, 0.36], [0.98 + i * 0.016, skinY(0.98 + i * 0.016) - 0.021, 0.52]], 0.0042, dark, 4); for (const z of [-0.2, 0.2]) box('rubber', 1.12, skinY(1.12), z, 0.03, 0.012, 0.022, black);
  { const X = bend(2.06, 0) + 0.024, r = 0.062, hex = Array.from({ length: 7 }, (_, i) => [X, 0.66 + Math.cos(i * Math.PI / 3) * r, Math.sin(i * Math.PI / 3) * r]); B.lathe('metal', [[r * 0.93, 0], [0, 0.002]], 6, loc(X - 0.006, 0.66, 0, 0, 0, -Math.PI / 2), '#2d3133'); wire('metal', hex, 0.0055, '#a9adad', 5); wire('metal', [[X + 0.002, 0.637, -0.027], [X + 0.002, 0.685, 0], [X + 0.002, 0.637, 0.027]], 0.0065, '#a9adad', 5); wire('metal', [[X + 0.002, 0.650, -0.018], [X + 0.002, 0.650, 0.018]], 0.0055, '#a9adad', 4); }
  // recovery gear under the plate
  box('metal', 2.20, 0.395, 0.0, 0.05, 0.085, 0.20, '#3e4244'); for (const z of [-0.085, 0.085]) { box('metal', 2.235, 0.40, z, 0.03, 0.12, 0.022, '#55595b'); B.cyl('metal', 0.014, 0.03, 8, loc(2.245, 0.43, z, 0, 0, -Math.PI / 2), '#777b7b'); }
  const loop = (x, y, z, r, c, t, sy = 1.25) => wire('metal', range(0, Math.PI * 2, 14).map((a) => [x + 0.004 * Math.sin(a * 2), y - Math.cos(a) * r * sy, z + Math.sin(a) * r]), t, c, 6); loop(2.245, 0.315, 0.12, 0.034, '#6d7172', 0.0095); loop(2.235, 0.33, -0.56, 0.033, '#7a1f1b', 0.0105, 1.5); box('metal', 2.20, 0.385, -0.56, 0.06, 0.03, 0.03, '#3e4244'); box('metal', 2.20, 0.385, 0.50, 0.06, 0.03, 0.03, '#3e4244');
  wire('rubber', [[2.22, 0.375, 0.50], [2.25, 0.325, 0.515], [2.25, 0.285, 0.47], [2.25, 0.275, 0.40], [2.25, 0.30, 0.30], [2.245, 0.335, 0.20], [2.24, 0.36, 0.11]], 0.0125, '#8a241e', 7);
  // ---- the eye: a self-driving unit bolted to the right wing, with its cable and aerials
  { const x = 0.95, y = 0.995, z = 0.63; box('metal', x - 0.01, 0.945, z, 0.13, 0.03, 0.10, '#26292a'); box('metal', x, y, z, 0.165, 0.082, 0.135, '#70777a'); box('metal', x - 0.005, y + 0.045, z, 0.15, 0.012, 0.12, '#7d8486'); box('rubber', x + 0.083, y, z, 0.008, 0.066, 0.118, '#101213');
    for (const [q, r] of [[-0.029, 0.023], [0.031, 0.019]]) { const L = loc(x + 0.084, y + 0.002, z + q, 0, 0, -Math.PI / 2); B.lathe('metal', [[r + 0.006, 0], [r + 0.006, 0.02], [r, 0.02], [r, 0.008]], 16, L, '#2a2d2f'); B.lathe('glass', [[r, 0.009], [r * 0.6, 0.014], [0, 0.016]], 16, L, '#1b2a33'); } for (const a of [-0.055, 0.055]) for (const b of [-0.045, 0.045]) B.cyl('metal', 0.006, 0.006, 6, loc(x + a, y + 0.05, z + b), '#8d9294');
    wire('rubber', [[x - 0.06, y + 0.045, z - 0.04], [x - 0.062, y + 0.09, z - 0.04]], 0.009, black); wire('rubber', [[x - 0.062, y + 0.09, z - 0.04], [x - 0.115, y + 0.34, z - 0.045]], 0.0032, black, 5);
    const yj = 0.665, xj = 0.80, zj = side(xj, yj); wire('rubber', [[x - 0.08, y - 0.005, z + 0.04], [x - 0.10, y - 0.005, z + 0.085], [x - 0.095, y - 0.03, z + 0.16], [x - 0.015, 0.90, 0.855], [x + 0.012, 0.82, 0.872], [x - 0.005, 0.735, 0.885], [x - 0.07, 0.68, 0.885], [xj + 0.02, yj, zj + 0.035]], 0.0105, '#0e1011', 7); box('metal', xj, yj, zj + 0.012, 0.085, 0.055, 0.03, '#33383a'); box('metal', xj - 0.012, yj, zj + 0.032, 0.04, 0.04, 0.02, '#565b5d'); B.cyl('metal', 0.015, 0.03, 10, loc(xj + 0.02, yj, zj + 0.022, Math.PI / 2), '#6d7274'); }
  for (const [x, z, l, r] of [[-0.42, 0.20, 0.50, -0.26], [-0.30, 0.02, 0.40, -0.12]]) { const y = roofY(Math.abs(z) / ROOFZ, (x + 1.16) / 1.56); B.lathe('rubber', [[0.026, -0.004], [0.022, 0.012], [0.010, 0.028], [0.007, 0.07], [0, 0.072]], 12, loc(x, y, z), black); wire('rubber', [[x, y + 0.06, z], [x + r * 0.5, y + l * 0.5, z], [x + r, y + l, z]], 0.0048, black, 5); }
  both(() => { const x = 0.79, y = 0.745; box('enamel', x, y, side(x, y) + 0.006, 0.06, 0.028, 0.016, '#cf6410'); }); // side repeaters
  { const c = [-1.72, 0.70], ring = range(0, Math.PI * 2, 20).map((a) => [c[0] + Math.cos(a) * 0.072, c[1] + Math.sin(a) * 0.078]); gap(ring, 0.006); } // filler flap, on the right
  wire('metal', [[-2.0, 0.24, -0.42], [-2.44, 0.235, -0.42]], 0.022, '#4a4038', 10);
  { const L = [[-1.79, 0.655], [-2.05, 0.655]]; both(() => { wire('rubber', L.map(([x, z]) => [bend(x, z), top(x) + 0.0065, z]), 0.0035, dark, 4); wire('rubber', [[bend(-2.3, 0.40) - 0.001, 0.60, 0.40], [bend(-2.3, 0.40) - 0.001, 0.90, 0.40]], 0.0035, dark, 4); }); wire('rubber', [-0.40, -0.2, 0, 0.2, 0.40].map((z) => [bend(-2.3, z) - 0.001, 0.60, z]), 0.0035, dark, 4); B.cyl('metal', 0.014, 0.012, 10, loc(-2.3, 0.84, 0, 0, 0, Math.PI / 2), chrome); }

  // ---- see-through glass and lettering are separate meshes
  const g = new THREE.BufferGeometry(), b = glass.b.glass; g.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3)); g.setIndex(b.i);
  const pane = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: '#10181b', roughness: 0.12, metalness: 0, envMapIntensity: 1.5, transparent: true, opacity: 0.42, depthWrite: false })); pane.name = 'car glass'; group.add(pane);
  const label = (w, h, px, draw, p, rot) => { const t = canvasTex(px, Math.round(px * h / w), draw), m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, roughness: 0.55, alphaTest: 0.4 })); m.matrixAutoUpdate = true; loc(...p, ...rot).decompose(m.position, m.quaternion, m.scale); m.receiveShadow = true; group.add(m); };
  const number = (c, w, h) => { c.fillStyle = '#c3c5bd'; c.fillRect(0, 0, w, h); c.fillStyle = '#1b2a55'; c.fillRect(0, 0, w * 0.085, h); c.fillStyle = '#c9c5ae'; c.font = `700 ${h * 0.3}px Arial`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('NU', w * 0.043, h * 0.72, w * 0.07); c.fillStyle = '#15181b'; c.font = `700 ${h * 0.74}px "Helvetica Neue", Arial, sans-serif`; c.fillText(plate, w * 0.545, h * 0.55, w * 0.85); c.strokeStyle = '#2a2d30'; c.lineWidth = h * 0.05; c.strokeRect(0, 0, w, h); c.fillStyle = 'rgba(70,60,45,.25)'; for (let i = 0; i < 60; i++) c.fillRect((i * 73) % w, h * (0.6 + ((i * 37) % 40) / 100), 3, 2); };
  box('rubber', 2.207, 0.492, 0, 0.012, 0.118, 0.50, black); label(0.48, 0.105, 512, number, [2.2145, 0.492, 0], [0, Math.PI / 2, 0]);
  box('rubber', bend(-2.3, 0) - 0.006, 0.69, 0, 0.012, 0.125, 0.50, black); label(0.48, 0.105, 512, number, [bend(-2.3, 0) - 0.0135, 0.69, 0], [0, -Math.PI / 2, 0]);
  const badge = (c, w, h) => { c.fillStyle = '#c4c8c8'; c.textAlign = 'left'; c.textBaseline = 'middle'; c.font = `800 ${h * 0.46}px "Helvetica Neue", Arial, sans-serif`; c.fillText('ÅNGSTRÖM', w * 0.02, h * 0.30, w * 0.96); c.font = `italic 700 ${h * 0.34}px "Helvetica Neue", Arial, sans-serif`; c.fillText('AUTOMATIK', w * 0.02, h * 0.76, w * 0.7); };
  both((q) => { const x = 0.865, y = 0.858; label(0.19, 0.058, 384, badge, [x - 0.035, y, side(x, y) + 0.005], q > 0 ? [-0.16, 0.0, 0] : [-0.16, Math.PI, 0]); });
  solidBox(cx, cs, 4.6, 1.75, ry);
}
