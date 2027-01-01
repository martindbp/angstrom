// Street furniture, cables, neon, cameras.
import * as THREE from 'three';
import { T, solidBox, glows, lights } from './city.js';
import { within, watch, at, faces, signs as SIGNS } from './plan.js';
import { rnd, pick } from './build.js';

import { car } from './car.js';
function canvasTex(w, h, draw, scale = 1) { // scale < 1 draws it large and stores it small

  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  let o = c; if (scale < 1) { o = document.createElement('canvas'); o.width = Math.round(w * scale); o.height = Math.round(h * scale); const g = o.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, o.width, o.height); }
  const t = new THREE.CanvasTexture(o); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
const FONT = '"Helvetica Neue", Arial, sans-serif';

// illuminated box sign; faces along local z on both sides
function sign(group, B, { text, x, y, s, w, h, ry = 0, color, bg = '#081012', vertical, solid: fill, icon, power = 2.6, flick }) {
  const k = 180, tex = canvasTex(Math.round(w * k), Math.round(h * k), (g, W, H) => {
    g.fillStyle = fill ? color : bg; g.fillRect(0, 0, W, H);
    g.strokeStyle = fill ? '#1c1408' : color; g.fillStyle = fill ? '#1c1408' : color; g.lineWidth = Math.min(W, H) * 0.045; const m = g.lineWidth * 1.4;
    if (!fill) { g.shadowColor = color; g.shadowBlur = Math.min(W, H) * 0.12; } g.strokeRect(m, m, W - 2 * m, H - 2 * m);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    if (icon) { const r = W * 0.33, cx = W / 2, cy = H * 0.5; g.lineWidth *= 1.2; g.beginPath(); g.arc(cx, cy, r, 0, 7); g.stroke(); g.font = `700 ${r * 1.25}px ${FONT}`; g.fillText(icon, cx, cy + r * 0.05); }
    else if (vertical) { const n = text.length, c = (H - 4 * m) / n; g.font = `700 ${Math.min(c * 0.92, W * 0.72)}px ${FONT}`; [...text].forEach((q, i) => g.fillText(q, W / 2, 2 * m + c * (i + 0.54))); }
    else { let f = H * 0.58; g.font = `700 ${f}px ${FONT}`; const mw = g.measureText(text).width; if (mw > W - 5 * m) f *= (W - 5 * m) / mw; g.font = `700 ${f}px ${FONT}`; g.fillText(text, W / 2, H * 0.53); }
    g.shadowBlur = 0; g.globalCompositeOperation = 'multiply'; for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(20,20,20,${rnd(0.05, 0.25)})`; g.fillRect(rnd(W), rnd(H), rnd(2, 6), rnd(5, H * 0.4)); }
  });
  const mat = new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(power, power, power) }), geo = new THREE.PlaneGeometry(w, h);
  B.box('metal', w + 0.1, h + 0.1, 0.2, T(x, y, s, ry), '#1b2224');
  for (const f of [0, Math.PI]) { const m = new THREE.Mesh(geo, mat); m.position.set(x + Math.sin(ry + f) * 0.106, y, -s + Math.cos(ry + f) * 0.106); m.rotation.y = ry + f; group.add(m); }
  glows.push({ p: [x + Math.sin(ry) * 0.3, y, -s + Math.cos(ry) * 0.3], color, size: Math.max(w, h) * 2.2, alpha: 0.32 });
  return { mat, power, flick };
}

function dumpster(B, x, s, ry, c = '#3b4446') {
  const M = (a, y, d) => T(x, 0, s, ry).multiply(new THREE.Matrix4().makeTranslation(a, y, d)), y0 = 0.14;
  const P = (a, y, d) => { const v = new THREE.Vector3(a, y, d).applyMatrix4(T(x, 0, s, ry)); return v.toArray(); };
  const b = [[-0.62, -0.38], [0.62, -0.38], [0.62, 0.38], [-0.62, 0.38]], t = [[-0.75, -0.5], [0.75, -0.5], [0.75, 0.5], [-0.75, 0.5]], lo = y0 + 0.2, hi = y0 + 1.05;
  for (const [i, j] of [[3, 2], [2, 1], [1, 0], [0, 3]]) B.quad('metal', P(b[i][0], lo, b[i][1]), P(b[j][0], lo, b[j][1]), P(t[j][0], hi, t[j][1]), P(t[i][0], hi, t[i][1]), [i, 0, i + 1.4, 0, i + 1.4, 1, i, 1], c);
  B.box('metal', 1.6, 0.07, 1.08, M(0, hi, 0), c); B.lathe('metal', [[0.56, -0.78], [0.56, 0.78]], 14, T(x, hi + 0.02, s, ry).multiply(new THREE.Matrix4().makeRotationZ(Math.PI / 2)).multiply(new THREE.Matrix4().makeScale(0.55, 1, 0.95)), '#2c3335');
  B.box('metal', 1.2, 0.05, 0.72, M(0, lo, 0), '#1c2224'); for (const k of [-1, 1]) { B.box('metal', 0.03, 0.55, 1.0, M(k * 0.76, hi + 0.08, 0), '#2c3335'); for (const q of [-1, 1]) B.cyl('flat', 0.09, 0.05, 10, M(k * 0.5, y0 + 0.1, q * 0.3).multiply(new THREE.Matrix4().makeRotationZ(Math.PI / 2)), '#0c0d0d'); for (const q of [-0.35, 0, 0.35]) B.box('metal', 0.05, 0.75, 0.05, M(q * 1.4, y0 + 0.65, k * 0.47), c); }
  solidBox(x, s, 1.6, 1.1, ry);
}
function railing(B, x0, s0, x1, s1, y0, h, c, step = 1.6, bars = 2, r = 0.028) {
  const L = Math.hypot(x1 - x0, s1 - s0), n = Math.max(1, Math.round(L / step)), P = (t, y) => [x0 + (x1 - x0) * t, y, -(s0 + (s1 - s0) * t)];
  for (let i = 0; i <= n; i++) B.bar('metal', P(i / n, y0), P(i / n, y0 + h), r * 1.25, c); for (let k = 0; k < bars; k++) B.bar('metal', P(0, y0 + h * (1 - k * 0.45)), P(1, y0 + h * (1 - k * 0.45)), r, c);
  solidBox((x0 + x1) / 2, (s0 + s1) / 2, L, 0.12, Math.atan2(s1 - s0, x1 - x0));
}

// a hand-painted board: Swedish first, then the second language in the owner's own hand
function painted(group, B, F, u, { text, sub, v, out, w, h, bg, color, was, fade = 0.8 }) {
  const t = canvasTex(Math.round(w * 150), Math.round(h * 150), (g, W, H) => {
    g.fillStyle = bg; g.fillRect(0, 0, W, H); g.fillStyle = color; g.textBaseline = 'middle'; g.textAlign = 'left';
    if (was) { g.globalAlpha = 0.2; g.font = `600 ${H * 0.9}px "Songti TC", "Noto Serif CJK TC", "PMingLiU", serif`; [...was].forEach((c, i, l) => g.fillText(c, W * (i + 0.2) / l.length, H * 0.5)); g.globalAlpha = 1; } // the board it was before, showing through
    const big = `600 ${H * 0.62}px "Songti TC", "Noto Serif CJK TC", "PMingLiU", serif`; g.font = big; const sw = sub ? g.measureText(sub).width : 0, room = W - sw - H * 0.9;
    g.globalAlpha = fade; g.fillText(sub || '', W - sw - H * 0.3, H * 0.52); g.globalAlpha = 1; let f = H * 0.5; g.font = `700 ${f}px Georgia, serif`; f *= Math.min(1, room / g.measureText(text).width); g.font = `700 ${f}px Georgia, serif`; g.fillText(text, H * 0.3, H * 0.54);
    for (let i = 0; i < 90; i++) { g.fillStyle = pick([`rgba(30,28,24,${rnd(0.04, 0.2)})`, `rgba(150,146,130,${rnd(0.05, 0.25)})`]); g.fillRect(rnd(W), rnd(H), rnd(1, 9), rnd(1, H * 0.35)); } });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, roughness: 0.9 })); const on = (d) => F.frame(u, v, 0).multiply(new THREE.Matrix4().makeTranslation(0, 0, d)); m.applyMatrix4(on(out + 0.035)); m.receiveShadow = true; group.add(m); B.box('wood', w + 0.08, h + 0.08, 0.05, on(out), '#3b3329');
}
export function buildProps(B) {
  const group = new THREE.Group(), anim = [], y0 = 0.14; watch(group.children, (m, dx, ds) => { m.position.x += dx; m.position.z -= ds; });
  within('ne.pavement', () => {
  // ---- electrical cabinets, barriers, blocks outside the corner building
  for (const [x, w, h] of [[10.0, 1.15, 1.65], [11.25, 1.2, 1.85]]) {
    const c = '#6b7472'; B.box('metal', w, h, 0.75, T(x, y0 + 0.12 + h / 2, 18.0), c); B.box('stone', w + 0.06, 0.14, 0.8, T(x, y0 + 0.07, 18), '#4a4e4e'); B.box('metal', w + 0.1, 0.07, 0.86, T(x, y0 + h + 0.14, 18), '#5d6c70');
    B.box('flat', 0.015, h - 0.2, 0.02, T(x, y0 + 0.1 + h / 2, 17.62), '#1c2223'); for (const k of [-1, 1]) { B.box('metal', w / 2 - 0.08, h - 0.2, 0.02, T(x + k * w / 4, y0 + 0.12 + h / 2, 17.62), c); for (let i = 0; i < 5; i++) B.box('flat', 0.26, 0.018, 0.03, T(x + k * w / 4, y0 + h - 0.15 - i * 0.05, 17.6), '#1f2627'); }
    B.box('flat', 0.03, 0.16, 0.04, T(x + 0.07, y0 + 0.95, 17.6), '#111'); solidBox(x, 18, w, 0.8);
  }
  railing(B, 5.6, 17.5, 7.3, 17.4, y0, 0.95, '#6a4229', 0.85); railing(B, 7.6, 17.4, 9.0, 17.6, y0, 0.95, '#6a4229', 0.7);
  for (const [x, s] of [[3.9, 17.7], [4.5, 17.5]]) { B.bar('metal', [x, y0, -s], [x, y0 + 0.95, -s], 0.045, '#2a3032', 8); solidBox(x, s, 0.12, 0.12); }
  { const x = 15.9, s = 17.9; B.box('stone', 2.1, 0.32, 0.72, T(x, y0 + 0.16, s, 0.05), '#777b78'); B.box('stone', 2.0, 0.6, 0.44, T(x, y0 + 0.6, s, 0.05), '#7d817e'); solidBox(x, s, 2.1, 0.72, 0.05); }
  { const x = 17.2, s = 17.0, m = T(x, 0, s); B.bar('metal', [x, y0, -s], [x, 4.0, -s], 0.075, '#22282a', 10); B.cyl('metal', 0.14, 0.7, 12, T(x, y0, s), '#22282a'); solidBox(x, s, 0.2, 0.2); // traffic signal
    const head = (hx, hy, hs, ry) => { B.box('metal', 0.34, 1.0, 0.24, T(hx, hy, hs, ry), '#14181a'); B.box('metal', 0.5, 1.16, 0.03, T(hx - Math.sin(ry) * 0.1, hy, hs + Math.cos(ry) * 0.1, ry), '#0e1112'); const set = [];
      ['#ff2418', '#ffa01e', '#2effa0'].forEach((c, i) => { const mt = new THREE.MeshBasicMaterial({ color: '#111' }), me = new THREE.Mesh(new THREE.CircleGeometry(0.105, 20), mt), px = hx + Math.sin(ry) * 0.126, pz = -hs + Math.cos(ry) * 0.126; me.position.set(px, hy + 0.31 - i * 0.31, pz); me.rotation.y = ry; group.add(me); B.lathe('flat', [[0.125, 0], [0.13, 0.16]], 12, T(hx, hy + 0.31 - i * 0.31, hs, ry).multiply(new THREE.Matrix4().makeTranslation(0, 0, 0.12)).multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2)), '#0b0d0e'); set.push([mt, new THREE.Color(c)]); }); return set; };
    const a = head(x, 3.55, s - 0.18, -0.5), b = head(x - 0.32, 2.2, s, Math.PI / 2), g = { p: [x - 0.07, 3.86, -s + 0.31], color: '#ff2418', size: 0.8 }; glows.push(g);
    anim.push((t) => { const c = t % 26, st = c < 14 ? 0 : c < 15.5 ? 3 : c < 24 ? 2 : 1; const put = (h, on) => h.forEach(([mt, co], i) => mt.color.copy(co).multiplyScalar(on.includes(i) ? 4 : 0.03)); put(a, st === 3 ? [0, 1] : [st]); put(b, st === 2 ? [0] : st === 0 ? [2] : [1]); g.alpha = st === 0 || st === 3 ? 1 : 0; }); }
  // fire hydrant, cable drum, bollards by the pole
  B.cyl('metal', 0.13, 0.62, 12, T(24.6, y0, 17.6), '#7a3320'); B.lathe('metal', [[0.17, 0], [0.17, 0.06], [0.1, 0.18], [0, 0.22]], 12, T(24.6, y0 + 0.6, 17.6), '#7a3320');
  { const M = T(25.6, y0 + 0.5, 17.9, 0.5, 0, Math.PI / 2); B.cyl('metal', 0.5, 0.06, 20, M, '#4d3a2c'); B.cyl('metal', 0.25, 0.4, 14, M, '#22201e'); B.cyl('metal', 0.5, 0.06, 20, M.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0.4, 0)), '#4d3a2c'); solidBox(25.4, 17.9, 0.7, 0.9); }
  for (const x of [21.0, 21.9]) { B.cyl('stone', 0.2, 0.7, 12, T(x - 0.3, y0, 20.2), '#5d5850'); }
  // leaning pole between the two façades
  B.tube('metal', [[28.7, 0.1, -19.9], [28.45, 10, -20.1], [28.25, 20.5, -20.3]], 0.13, 10, '#1b2022'); B.box('metal', 0.55, 0.8, 0.4, T(28.45, 9.2, 19.7), '#2a3133'); B.lathe('flat', [[0.35, -0.06], [0.42, 0], [0.35, 0.06]], 16, T(28.5, 8.2, 19.9), '#0c0d0e'); solidBox(28.7, 19.9, 0.3, 0.3);
  // ramp with parapet and railing in front of the white building
  B.box('concrete', 24, 0.75, 0.35, T(41.5, y0 + 0.37, 17.4), '#5b6364'); railing(B, 29.5, 17.4, 53.5, 17.4, y0 + 0.75, 0.75, '#39474a', 1.7); solidBox(41.5, 17.4, 24, 0.4); railing(B, 29.5, 17.4, 29.5, 19.3, y0, 1.1, '#39474a', 1);
  }, 'street things');
  // ---- near right: wooden barrier, slatted bin, cameras, lit sign
  within('se.pavement', () => {
  { const M = (a, y, d, rx = 0) => T(14.0, 0, 7.6, -0.6).multiply(new THREE.Matrix4().makeTranslation(a, y, d)).multiply(new THREE.Matrix4().makeRotationX(rx));
    for (const k of [-1, 1]) { for (let i = 0; i < 7; i++) B.box('wood', 0.2, 0.78, 0.03, M(-0.78 + i * 0.26, y0 + 0.62, k * 0.2, -k * 0.2), i % 3 ? '#5b5142' : '#443b30'); for (const v of [0.35, 0.9]) B.box('wood', 1.75, 0.09, 0.05, M(0, y0 + v, k * (0.27 - v * 0.13), -k * 0.2), '#4b4133'); for (const q of [-1, 1]) B.box('wood', 0.08, 1.12, 0.06, M(q * 0.85, y0 + 0.54, k * 0.22, -k * 0.2), '#4b4133'); } solidBox(14.0, 7.6, 1.8, 0.6, -0.6); }
  { const x = 13.2, s = 5.3; for (let i = 0; i < 22; i++) { const a = i / 22 * Math.PI * 2, p = (r, y) => [x + Math.cos(a) * r, y, -s + Math.sin(a) * r]; B.tube('metal', [p(0.27, y0 + 0.06), p(0.3, y0 + 0.5), p(0.33, y0 + 0.86), p(0.38, y0 + 0.95)], 0.021, 4, '#1c2624'); }
    B.cyl('flat', 0.24, 0.72, 16, T(x, y0 + 0.08, s), '#070908', 0.28); B.lathe('metal', [[0.31, 0], [0.35, 0], [0.35, 0.05], [0.31, 0.05]], 22, T(x, y0 + 0.84, s), '#1c2624'); solidBox(x, s, 0.7, 0.7); }
  }, 'barrier and bin');
  const cams = [];
  const cctv = (x, y, s, wx, ws) => { B.box('metal', 0.32, 0.5, 0.14, T(wx, y - 0.1, ws, Math.atan2(x - wx, -(s - ws))), '#6b3a2c'); B.tube('metal', [[wx, y - 0.1, -ws], [(x + wx) / 2, y - 0.12, -(s + ws) / 2], [x, y - 0.05, -s], [x, y + 0.12, -s]], 0.045, 8, '#6b3a2c'); B.cable([wx, y - 0.25, -ws], [x, y, -s], 0.22, 0.014);
    const g = new THREE.Group(), body = new THREE.MeshStandardMaterial({ color: '#7d8688', roughness: 0.55 }), dk = new THREE.MeshStandardMaterial({ color: '#121516', roughness: 0.3 }), red = new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 0.4, 0.2) });
    const add = (geo, m, a, b, c, rx = 0) => { const e = new THREE.Mesh(geo, m); e.position.set(a, b, c); e.rotation.x = rx; e.castShadow = true; g.add(e); }; add(new THREE.BoxGeometry(0.26, 0.24, 0.78), body, 0, 0, 0.12); add(new THREE.BoxGeometry(0.34, 0.035, 0.98), body, 0, 0.15, 0.18); add(new THREE.BoxGeometry(0.22, 0.2, 0.05), dk, 0, 0, 0.52); add(new THREE.CylinderGeometry(0.075, 0.085, 0.08, 16), dk, 0, 0.02, 0.56, Math.PI / 2); add(new THREE.SphereGeometry(0.022, 8, 6), red, 0.075, -0.07, 0.56);
    g.scale.setScalar(1.45); g.position.set(x, y + 0.3, -s); g.rotation.order = 'YXZ'; group.add(g); cams.push({ g, home: Math.atan2(-x, s - 6) }); };
  within('se.yellow', () => { cctv(17.1, 12.2, 8.3, 18.15, 7.15); cctv(16.8, 7.9, 8.2, 18.0, 7.1); }, 'cameras');
  const S = [];
  // every sign hangs on a façade by address: u along the wall, v up, out from it (slide = hung further along than its fixing)
  for (const o of SIGNS) within(o.on, () => {
    const { F, U } = faces[o.on], P = (v, d, slide = 0) => F.spot(U(o.u), v, d, slide), [x, y, z] = P(o.v, o.out, o.slide); if (o.painted) { o.world = at(o.on.split('.')[0], [x, y, z]); return painted(group, B, F, U(o.u), o); } S.push(sign(group, B, { ...o, x, y, s: -z, ry: o.ry || 0 })); o.world = at(o.on.split('.')[0], [x, y, z]);
    if (o.bars === 'side') for (const k of [-0.3, 0.3]) { const v = y + k * o.h; B.bar('metal', [x - o.w / 2, v, z], P(v, -0.1), 0.03, '#14181a'); }
    for (const [v, d0, d1] of o.brackets || []) B.bar('metal', P(v, d0), P(v, d1), 0.04, '#14181a');
    if (o.light) { const { d, ...l } = o.light; lights.push({ ...l, p: [x + d[0], y + d[1], z + d[2]] }); }
  }, 'sign ' + o.id);
  within('ne.white', () => B.bar('metal', [47.0, 0.1, -19.4], [47.0, 11.5, -19.4], 0.08, '#1b2022', 8), 'sign post');
  // caged lamp by a west door
  within('ne.horn', () => { B.box('glow', 0.14, 0.24, 0.14, T(4.2, 2.7, 27.8), [5, 2.6, 0.9]); glows.push({ p: [4.1, 2.7, -27.8], color: '#ff9a42', size: 1.6 }); lights.push({ p: [3.6, 2.7, -27.8], color: '#ff9440', intensity: 9, dist: 8 }); }, 'lamp');
  // ---- left side: lamp post, dumpsters, signs
  within('nw.pavement', () => {
  { const x = -3.9, s = 21.8; B.tube('metal', [[x, y0, -s], [x, 5.2, -s], [x + 0.08, 5.9, -s], [x + 0.35, 6.4, -s], [x + 0.8, 6.65, -s], [x + 2.6, 6.7, -s]], 0.06, 8, '#4b5557'); B.cyl('metal', 0.1, 1.2, 10, T(x, y0, s), '#454e50'); B.box('metal', 0.75, 0.12, 0.26, T(x + 2.8, 6.68, s), '#5a6466'); B.box('flat', 0.6, 0.02, 0.2, T(x + 2.8, 6.61, s), '#aab4b0'); solidBox(x, s, 0.2, 0.2); }
  for (const s of [44, 66, 88]) { const x = -3.9; B.tube('metal', [[x, y0, -s], [x, 6, -s], [x + 0.5, 6.6, -s], [x + 2.4, 6.7, -s]], 0.06, 6, '#4b5557'); B.box('glow', 0.7, 0.06, 0.26, T(x + 2.6, 6.66, s), [2.6, 1.9, 1.1]); glows.push({ p: [x + 2.6, 6.5, -s], color: '#ffb468', size: 3, alpha: 0.6 }); solidBox(x, s, 0.2, 0.2); }
  }, 'lamps');
  within('nw.pavement', () => dumpster(B, -4.85, 24.6, Math.PI / 2, '#525d5f'), 'dumpster'); within('ne.pavement', () => dumpster(B, 2.9, 29.6, Math.PI / 2, '#333c3e'), 'dumpster'); within('se.pavement', () => dumpster(B, 14.4, -7, Math.PI / 2, '#39463f'), 'dumpster');
  within('ne.pavement', () => {
  { const x = 2.05, s = 19.9; B.bar('metal', [x, y0, -s], [x, 2.75, -s], 0.035, '#7a5a42', 8); solidBox(x, s, 0.1, 0.1); // no-stopping sign
    const t = canvasTex(256, 256, (g) => { g.fillStyle = '#7e1f1a'; g.beginPath(); g.arc(128, 128, 127, 0, 7); g.fill(); g.fillStyle = '#1f3352'; g.beginPath(); g.arc(128, 128, 98, 0, 7); g.fill(); g.strokeStyle = '#7e1f1a'; g.lineWidth = 26; g.beginPath(); g.moveTo(58, 58); g.lineTo(198, 198); g.moveTo(198, 58); g.lineTo(58, 198); g.stroke(); });
    const m = new THREE.Mesh(new THREE.CircleGeometry(0.33, 28), new THREE.MeshStandardMaterial({ map: t, roughness: 0.6 })); m.position.set(x, 2.55, -s + 0.05); m.rotation.y = 0.15; group.add(m); B.lathe('metal', [[0, 0], [0.34, 0], [0.34, 0.015], [0, 0.015]], 24, T(x, 2.55, s, 0.15).multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2)), '#4a4f50'); }
  }, 'no-stopping sign');
  // ---- paper on doors and walls
  const paper = (x, y, s, ry, w, h, k) => { const [bg, ink] = pick([['#8c8a7c', '#23211f'], ['#7a2f22', '#d9cfb2'], ['#2f5560', '#d2d6c8'], ['#a18a4c', '#1c1a16']]), big = pick(['LYD', '§ 14', 'ÅNGA', '03:00', 'TYST', 'NEJ']);
    const t = canvasTex(192, 270, (g) => { g.fillStyle = bg; g.fillRect(0, 0, 192, 270); g.fillStyle = ink; g.font = `800 58px ${FONT}`; g.textAlign = 'center'; g.fillText(big, 96, 90, 176); for (let i = 0; i < 6; i++) g.fillRect(20, 130 + i * 16, rnd(80, 150), 6); g.fillStyle = 'rgba(20,24,24,.35)'; for (let i = 0; i < 40; i++) g.fillRect(rnd(192), rnd(270), rnd(3, 30), rnd(2, 12)); g.clearRect(rnd(100, 170), 0, 90, rnd(20, 60)); });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, roughness: 0.95, alphaTest: 0.5 })); m.position.set(x, y, -s); m.rotation.set(0, ry, rnd(-0.05, 0.05), 'YXZ'); m.receiveShadow = true; group.add(m); };
  within('ne.horn', () => { paper(14.75, 1.5, 20.88, 0, 0.5, 0.7); paper(15.1, 0.95, 20.87, 0, 0.42, 0.6); paper(19.6, 1.45, 20.88, 0, 0.5, 0.7); paper(10.7, 1.35, 21.28, 0, 0.35, 0.5); paper(11.0, 1.2, 17.575, 0, 0.32, 0.45); paper(9.75, 1.4, 17.575, 0, 0.26, 0.36); }, 'papers');
  within('se.yellow', () => { paper(15.33, 1.6, 3.2, -Math.PI / 2, 0.55, 0.8); paper(15.33, 1.5, 2.5, -Math.PI / 2, 0.55, 0.8); }, 'papers'); within('ne.horn', () => paper(4.4 - 0.14, 1.6, 31, -Math.PI / 2, 0.5, 0.7), 'paper north'); within('sw.k1', () => { for (let i = 0; i < 4; i++) paper(-6.86, 1.6, -4 - i * 0.7, Math.PI / 2, 0.55, 0.8); }, 'papers');
  within('street.car', () => car(B, group, { x: -2.42, s: 33.5, ry: -Math.PI / 2, canvasTex }));
  // litter
  within('street.litter', () => { const [kx, , kz] = at('ne', [1.6, 0, -16.6]); for (let i = 0; i < 70; i++) { const a = rnd(-4, 24), s = rnd(3, 20.5), w = a > kx && s > -kz ? 0.147 : 0.006; if (s < 11 && a > 9) continue; B.box('flat', rnd(0.04, 0.2), 0.012, rnd(0.04, 0.14), T(a, w, s, rnd(6)), pick(['#6d6c62', '#3e3a30', '#565c5c', '#2c2a25'])); } });
  // ---- cables
  const strand = (za, a, zb, b, ...o) => B.cable(at(za, a), at(zb, b), ...o); // each end is fixed to something in its own zone
  within('street.cables', () => {
    const j = [10.7, 11.5, -20.6], e = [17.6, 14.7, -7.9];
    strand('se', [e[0], 14.75, e[2]], 'ne', j, 1.25, 0.03); strand('se', [e[0] + 0.1, 14.6, e[2]], 'ne', [j[0] - 0.3, 11.4, j[2]], 1.55, 0.025); strand('se', [e[0] - 0.1, 14.5, e[2] - 0.1], 'ne', [j[0] + 0.3, 11.35, j[2]], 1.95, 0.025);
    for (const [a, b, ...o] of [[[-5.0, 16.4, -20.5], [4.6, 11.0, -22.6], 0.9, 0.03], [[-5.5, 7.9, -24], [4.3, 9.4, -27.3], 0.9], [[-5.5, 7.7, -24], [4.0, 9.2, -27.4], 1.2], [[-5.5, 7.5, -24], [4.0, 9.1, -27.2], 1.55], [[-5.5, 14.2, -30], [4, 15.8, -33], 1.0], [[-5.5, 15.2, -38], [4, 14.4, -40], 1.1], [[-5.5, 9.5, -42], [4, 8, -40], 1.2]]) strand('nw', a, 'ne', b, ...o);
    for (let i = 0; i < 9; i++) strand('nw', [-5.72, rnd(7, 13), -(46 + i * 6.3)], 'ne', [4.42, rnd(7, 13), -(45 + i * 6.3 + rnd(-3, 3))], rnd(0.6, 1.7), 0.02);
    for (const v of [9.3, 9.0, 8.6]) { strand('ne', [28.4, v, -19.9], 'ne', [47.1, v + 1.6, -19.4], 0.9, 0.022); strand('ne', [47.1, v + 1.6, -19.4], 'e', [61.8, v + 1, -16], 0.8, 0.022); }
    strand('ne', [28.4, 8.9, -20], 'se', [38.5, 12, -7.12], 1.5); strand('sw', [-7, 13, 4], 'se', [15.3, 13.5, 3], 1.6, 0.025); strand('sw', [-7, 9, 14], 'se', [15.3, 10.5, 12], 1.4, 0.022);
  });
  within('se.yellow', () => { B.bar('metal', [17.6, 14.4, -7.9], [17.6, 14.85, -7.9], 0.05, '#1b2022'); B.bar('metal', [17.6, 14.6, -6.4], [17.6, 14.6, -7.95], 0.05, '#1b2022'); }, 'cable arm');
  within('nw.k1', () => B.box('metal', 0.35, 0.9, 0.6, T(-5.45, 7.6, 24), '#22282a'), 'junction box'); within('ne.horn', () => B.box('metal', 0.5, 0.8, 0.5, T(4.1, 9.2, 27.3), '#2a3133'), 'junction box');
  return { group, anim, cams, signs: S };
}
