// World Desk: the city plan, each building's record and drawing, and the reference images. Reads the same data as the game.
const $ = (i) => document.getElementById(i), get = async (p, as = 'json') => { try { const r = await fetch('../' + p); return r.ok ? await r[as]() : null; } catch { return null; } };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const [plan, draft, signs, horn, refs] = await Promise.all([get('data/plan.json'), get('world/draft.json'), get('data/signs.json'), get('data/buildings/ne.horn.json'), get('world/references/index.json')]);
const ref = refs?.length ? await get(`world/references/${refs[0]}.json`) : null; let notes = [], sel = 'ne.horn', spot = null, tab = 'info';
const move = (p, id) => p.zones[id.split('.')[0]].move, pts = (p, id) => { const b = p.buildings[id], [dx, ds] = move(p, id); return [...b.pts, ...b.back].map(([x, s]) => [x + dx, s + ds]); };
const poly = (q, c, a = '') => `<polygon class="${c}" ${a} points="${q.map(([x, s]) => `${x},${-s}`).join(' ')}"/>`, mid = (q) => [q.reduce((a, p) => a + p[0], 0) / q.length, q.reduce((a, p) => a + p[1], 0) / q.length];
const show = draft || plan; // signs need the façades, so the world is built once (without drawing it)
history.replaceState(0, '', location.pathname + (draft ? '?plan=/world/draft.json' : '') + location.hash);
const C = await import('../src/city.js'), P = await import('../src/props.js'), W = await import('../src/plan.js'); { const { B } = C.buildCity(); P.buildProps(B); }

let view = [-60, -134, 148, 190];
function map() {
  const ids = Object.keys(plan.buildings).sort((a, b) => (plan.buildings[a].kind === 'tower') - (plan.buildings[b].kind === 'tower')); let h = plan.pavements.map((p) => { const [dx, ds] = move(show, p.id); return poly([...p.pts, ...p.back].map(([x, s]) => [x + dx, s + ds]), 'pav'); }).join('');
  h += ids.map((i) => poly(pts(show, i), `b ${plan.buildings[i].kind} ${i === sel ? 'sel' : ''}`, `data-id="${i}"`)).join('');
  if (draft) h += ids.filter((i) => String(move(draft, i)) !== String(move(plan, i))).map((i) => poly(pts(plan, i), 'ghost')).join('');
  if (ref) { const c = ref.camera, [dx, ds] = move(show, ref.anchor), x = c.x + dx, s = c.s + ds, a = c.yaw, f = 0.8; h += `<path class="cam" d="M${x},${-s}L${x - Math.sin(a - f) * 16},${-s - Math.cos(a - f) * 16}L${x - Math.sin(a + f) * 16},${-s - Math.cos(a + f) * 16}Z"/>`; }
  h += W.signs.map((o) => `<circle class="sign" r=".7" cx="${o.world[0]}" cy="${o.world[2]}"><title>${esc(o.text || o.icon)}</title></circle>`).join('');
  h += ids.map((i) => { const [x, s] = mid(pts(show, i)); return `<text x="${x}" y="${-s + 0.9}">${i}</text>`; }).join('');
  h += plan.streets.map((t) => { const k = t.axis === 'x' ? 0 : 1, m = t.walls.map((v, j) => v + move(show, t.across[j])[k]), w = m[1] - m[0], c = (m[0] + m[1]) / 2, at = { north: 70, east: 40, south: -20, west: -20, lane: 30 }[t.id]; return `<text ${k ? `x="${at}" y="${-c}"` : `x="${c}" y="${-at}"`}>${w.toFixed(1)} m</text>`; }).join('');
  h += notes.filter((n) => n.status === 'open').map((n) => { const p = n.at || (plan.buildings[n.on] && mid(pts(show, n.on))); return p ? `<circle class="note" r="1.3" cx="${p[0]}" cy="${-p[1]}"><title>${esc(n.text)}</title></circle>` : ''; }).join('');
  if (spot) h += `<circle class="note" r="1.6" cx="${spot[0]}" cy="${-spot[1]}"/>`;
  $('map').innerHTML = h; $('map').setAttribute('viewBox', view.join(' '));
}
function drawing() {
  const f = W.faces[sel], b = plan.buildings[sel]; if (!f) return '<p>No drawing: this tower is still built directly in the code.</p>';
  if (sel !== 'ne.horn') { const F = f.F, L = F.L, H = Math.max(...F.drawn.flatMap((d) => d.bands.map((q) => q[1]))) + 1, U = (o) => (Array.isArray(o.u) ? f.U(o.u) : f.U(o.u)); let h = '';
    for (const d of F.drawn) { for (const [v0, v1, , c] of d.bands) h += `<rect x="${d.u0}" y="${H - v1}" width="${d.u1 - d.u0}" height="${v1 - v0}" fill="${c}"/>`; for (const o of d.openings) h += `<rect x="${o.u - o.w / 2}" y="${H - o.v1}" width="${o.w}" height="${o.v1 - o.v0}" fill="${o.lit ? '#c79a4e' : o.kind === 'door' ? o.color : o.kind === 'dark' || o.kind === 'open' ? '#0f1416' : '#36434a'}" ${o.arch ? 'rx=".4"' : ''}/>`; }
    h += signs.filter((o) => o.on === sel).map((o) => `<text x="${U(o)}" y="${H - o.v}" text-anchor="middle" font-size=".8" fill="#fff" stroke="#12201f" stroke-width=".2" paint-order="stroke">${esc(o.text || o.icon)}</text>`).join(''); return `<p class="dim">The walls unrolled, ${L.toFixed(1)} m. Generated from ${b.kit ? 'the numbers in the city plan' : 'settings in the code'}.</p><svg id="draw" viewBox="-0.5 0 ${L + 1} ${H + 0.5}">${h}</svg>`; }
  const { F, U } = f, L = F.L, H = horn.height + 1.5, R = (u, w, v0, v1, c, x = '') => `<rect x="${u - w / 2}" y="${H - v1}" width="${w}" height="${v1 - v0}" fill="${c}" ${x}/>`; let h = horn.courses.map((c) => R(L / 2, L, ...c.v, c.color)).join('');
  h += horn.bays.map((q) => R(U(q.at), q.w, ...q.v, '#c3bea6', 'stroke="#6b6657" stroke-width=".06"')).join('');
  h += horn.openings.map((o) => { const u = U(o.at), c = { window: '#36434a', arch: o.kind === 'ply' ? '#8b6b3f' : '#2a2520', door: '#20282b' }[o.type], t = `<title>${o.type} at ${o.at.join(' ')}, ${o.w} m wide</title>`; return o.type === 'arch' ? `<path fill="${c}" d="M${u - o.w / 2},${H - o.v[0]}V${H - o.v[1] + o.w / 2}A${o.w / 2},${o.w / 2} 0 0 1 ${u + o.w / 2},${H - o.v[1] + o.w / 2}V${H - o.v[0]}Z">${t}</path>` : R(u, o.w, ...o.v, c).replace('/>', `>${t}</rect>`); }).join('');
  h += horn.hoods.map((q) => R(U(q.at), q.w, q.v + 0.1, q.v + 0.3, '#8d8773')).join('') + horn.balconies.map((q) => R((U(q.from) + U(q.to)) / 2, U(q.to) - U(q.from), q.v - 0.2, q.v + 0.95, 'none', 'stroke="#1b2224" stroke-width=".12"')).join('') + horn.pipes.map((q) => R(U(q), 0.12, 0, horn.height, '#20282b')).join('') + R(L / 2, L, 15, 15.5, '#2f5a45');
  h += signs.filter((o) => o.on === sel).map((o) => `<g>${R(U(o.u), 0.35, o.v - o.h / 2, o.v + o.h / 2, '#0f8f7f')}<text x="${U(o.u) + 0.35}" y="${H - o.v}" font-size=".9" fill="#fff" stroke="#12201f" stroke-width=".22" paint-order="stroke">${esc(o.text || o.icon)}</text></g>`).join('');
  h += [['north', 0], ['drum', U(['drum', 0])], ['south', U(['drum', 0]) + 10.2]].map(([t, u]) => `<line x1="${u}" x2="${u}" y1="0" y2="${H + 1.4}" stroke="#b4461c" stroke-width=".06" stroke-dasharray=".3 .2"/><text x="${u + 0.2}" y="${H + 1.1}" font-size=".95" fill="#b4461c">${t}</text>`).join('');
  return `<p class="dim">The walls unrolled, from the north end round the corner to the east end. ${horn.openings.length} openings. Signs are green and hang from their address on the wall. The roof addition isn't in the drawing yet.</p><svg id="draw" viewBox="-0.5 0 ${L + 1} ${H + 1.6}">${h}</svg>`;
}
function reference() {
  if (!ref) return '<p>No reference images yet.</p>'; const c = ref.camera, [dx, ds] = move(show, ref.anchor), v = [c.x + dx, c.s + ds, c.yaw, c.pitch].join(','), st = ref.shows[sel];
  return `<div id="ov"><iframe title="Game view" src="../index.html?mode=full&view=${v}${draft ? '&plan=/world/draft.json' : ''}"></iframe><img alt="Reference image" src="../world/references/${ref.image}" style="clip-path:inset(0 50% 0 0)"></div><label>Reference on the left, game on the right<input type="range" id="wipe" min="0" max="100" value="50"></label><p>${esc(sel)} in ${esc(ref.id)}: ${st ? esc(st) : 'not shown'}.${draft ? ' The camera has moved with the corner building in this draft.' : ''}</p>`;
}
async function record() {
  const b = plan.buildings[sel], text = await get(`world/places/${sel}.md`, 'text'), on = signs.filter((s) => s.on === sel).map((s) => s.text || s.icon);
  return `<dl><dt>Height</dt><dd>${b.h} m</dd><dt>Block</dt><dd>${esc(plan.zones[sel.split('.')[0]].name)}</dd><dt>Signs</dt><dd>${on.length ? esc(on.join(', ')) : 'none'}</dd><dt>Status</dt><dd>${b.locked ? 'approved, locked' : 'open to change'}</dd></dl>${text ? `<pre>${esc(text.replace(/^# .*\n/, ''))}</pre>` : '<p class="dim">Nothing written about this place yet.</p>'}`;
}
async function panel() {
  $('name').textContent = plan.buildings[sel].kind === 'tower' ? 'Tower ' + sel : sel; $('sub').textContent = (await get(`world/places/${sel}.md`, 'text'))?.match(/^# (.*)/)?.[1] || '';
  for (const b of document.querySelectorAll('nav button')) b.setAttribute('aria-selected', b.dataset.t === tab); for (const t of ['info', 'drawing', 'ref']) if (t !== tab) $(t).innerHTML = '';
  $(tab).innerHTML = tab === 'info' ? await record() : tab === 'drawing' ? drawing() : reference(); if ($('wipe')) $('wipe').oninput = (e) => { document.querySelector('#ov img').style.clipPath = `inset(0 ${100 - e.target.value}% 0 0)`; };
  $('where').textContent = spot ? `About the spot at ${spot[0].toFixed(0)} m east, ${spot[1].toFixed(0)} m north` : `About ${sel}`;
  $('notes').innerHTML = notes.filter((n) => n.on === sel || (!n.on && spot)).reverse().map((n) => `<div class="n">${esc(n.text)}<br><span class="dim">${esc(n.status)}</span></div>`).join('');
}
const load = async () => { notes = ((await get('world/feedback/notes.jsonl', 'text')) || '').split('\n').filter(Boolean).map((l) => JSON.parse(l)); };
document.querySelector('nav').onclick = (e) => { if (e.target.dataset.t) { tab = e.target.dataset.t; panel(); } };
$('save').onclick = async () => { const text = $('text').value.trim(); if (!text) return; const r = await fetch('/api/note', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text, on: spot ? null : sel, at: spot }) }).catch(() => null); $('saved').textContent = r?.ok ? 'Saved' : 'Not saved. Start the page with tools/serve.py.'; if (r?.ok) { $('text').value = ''; await load(); map(); panel(); } };
const svg = $('map'), where = (e) => { const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM().inverse()); return [p.x, p.y]; }; let drag = null;
svg.onwheel = (e) => { e.preventDefault(); const [x, y] = where(e), k = Math.exp(e.deltaY * 0.0015); view = [x - (x - view[0]) * k, y - (y - view[1]) * k, view[2] * k, view[3] * k]; svg.setAttribute('viewBox', view.join(' ')); };
svg.onpointerdown = (e) => { drag = { p: where(e), c: [e.clientX, e.clientY], id: e.target.dataset.id, moved: false }; svg.setPointerCapture(e.pointerId); };
svg.onpointermove = (e) => { if (!drag) return; if (Math.hypot(e.clientX - drag.c[0], e.clientY - drag.c[1]) > 4) drag.moved = true; if (drag.moved) { const [x, y] = where(e); view[0] -= x - drag.p[0]; view[1] -= y - drag.p[1]; svg.setAttribute('viewBox', view.join(' ')); } };
svg.onpointerup = () => { const d = drag; drag = null; if (!d || d.moved) return; if (d.id) { sel = d.id; spot = null; } else spot = [d.p[0], -d.p[1]]; map(); panel(); };
if (draft) { $('draft').hidden = false; $('draft').textContent = 'A draft plan is open. Dashed outlines show where moved buildings stand today.'; }
const q = new URLSearchParams(location.hash.slice(1)); if (q.get('tab')) tab = q.get('tab'); if (plan.buildings[q.get('on')]) sel = q.get('on'); await load(); map(); await panel(); document.title = 'World Desk';
