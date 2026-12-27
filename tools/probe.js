import * as THREE from 'three';
const out = {}, el = document.getElementById('out');
try {
  const C = await import('../src/city.js'), P = await import('../src/props.js'), { Player } = await import('../src/player.js'), L = await import('../src/plan.js').catch(() => null);
  const { B, G } = C.buildCity(), props = P.buildProps(B), sum = (a, n) => { const s = Array(n).fill(0), q = Array(n).fill(0); for (let i = 0; i < a.length; i++) { s[i % n] += a[i]; q[i % n] += a[i] * a[i]; } return [...s, ...q].map((v) => +v.toFixed(1)); };
  // order-independent fingerprint of all geometry
  out.total = {}; for (const [k, b] of [...Object.entries(B.b), ...Object.entries(G.b)]) out.total[k] = [b.p.length / 3, b.i.length, ...sum(b.p, 3), ...sum(b.c, 3)];
  out.counts = { segs: C.segs.length, glows: C.glows.length, lights: C.lights.length, signs: props.signs.length, meshes: props.group.children.length };
  out.lights = sum(C.lights.flatMap((l) => l.p), 3); out.segs = sum(C.segs.flat(), 4); out.meshes = sum(props.group.children.flatMap((m) => m.position.toArray()), 3);
  if (L) {
    out.seeds = L.captured; out.owners = {};
    const own = (id) => (out.owners[id] ||= { n: 0, box: [1e9, 1e9, 1e9, -1e9, -1e9, -1e9], q: 0 });
    for (const X of [B, G]) for (const [m, b] of Object.entries(X.b)) { let seen = 0;
      for (const [a, z, id] of b.runs) { const o = own(id), [dx, ds] = L.moveOf(id); seen += z - a; o.n += z - a; for (let i = a; i < z; i++) { const p = [b.p[i * 3], b.p[i * 3 + 1], b.p[i * 3 + 2]]; for (let k = 0; k < 3; k++) { o.box[k] = Math.min(o.box[k], p[k]); o.box[k + 3] = Math.max(o.box[k + 3], p[k]); } o.q += (p[0] - dx) * 1.7 + p[1] * 2.3 + (p[2] + ds) * 0.9 + (p[0] - dx) * (p[2] + ds) * 0.01; } }
      if (seen !== b.p.length / 3) (out.unowned ||= {})[m] = b.p.length / 3 - seen; }
    for (const o of Object.values(out.owners)) { o.q = +o.q.toFixed(1); o.box = o.box.map((v) => +v.toFixed(2)); }
    out.signs = L.signs.map((s) => ({ id: s.id, at: s.world?.map((v) => +v.toFixed(2)) }));
  }
  // a robot walks every street in all directions
  const pl = new Player(new THREE.PerspectiveCamera()), box = [0, 0, 0, 0]; let bad = 0, runs = 0; const starts = [[0, 0], [-1, 50], [25, 13], [-15, 6], [4, 18.8], [56, 28], [13, -20]];
  for (const [x, s] of starts) { let far = 0; for (let k = 0; k < 16; k++) { pl.reset(); pl.x = x; pl.s = s; pl.yaw = k * Math.PI / 8; pl.keys = new Set(['KeyW', 'ShiftLeft']);
    for (let i = 0; i < 900; i++) { if (i % 150 === 149) pl.yaw += 0.9; pl.update(1 / 20); if (!isFinite(pl.x + pl.s)) bad++; far = Math.max(far, Math.hypot(pl.x - x, pl.s - s)); } runs++; box[0] = Math.min(box[0], pl.x); box[1] = Math.max(box[1], pl.x); box[2] = Math.min(box[2], pl.s); box[3] = Math.max(box[3], pl.s); }
    if (far < 3) (out.stuck ||= []).push([x, s]); }
  out.walk = { runs, bad, box: box.map((v) => +v.toFixed(1)) };
} catch (e) { out.error = String(e.stack || e); }
el.textContent = JSON.stringify(out); fetch('/api/result/probe', { method: 'POST', body: JSON.stringify(out) });
