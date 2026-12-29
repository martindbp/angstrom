// The world as data: where things stand, who owns what was built, and how to move it.
// Buildings with a "kit" are generated from numbers (src/kit.js).
// An id starts with its zone: "ne.horn" is in "ne". Moving a zone carries along everything its owners built.
import { seedState, setSeed } from './build.js';
const load = async (p) => (await fetch(new URL(p, import.meta.url))).json();
const asked = new URLSearchParams(location.search).get('plan'), local = asked && new URL(asked, new URL('../', import.meta.url));
export const data = await load(local && local.origin === location.origin ? local.href : '../data/plan.json');
export const signs = await load('../data/signs.json');
export const drawing = { 'ne.horn': await load('../data/buildings/ne.horn.json') };
export const captured = {}, faces = {};

const lists = [];
export const watch = (list, move) => lists.push([list, move]);
export const batches = [];
export const moveOf = (id) => data.zones[id.split('.')[0]]?.move || [0, 0];
export const at = (zone, [x, y, z]) => { const [dx, ds] = moveOf(zone); return [x + dx, y, z - ds]; };
// a plan coordinate tied to one zone, or halfway between two: "nw", "nw+ne"
export const edge = (v, zones, axis) => v + zones.split('+').reduce((a, z, _, l) => a + moveOf(z)[axis] / l.length, 0);
export const foot = (id) => { const b = data.buildings[id]; return { pts: b.pts, back: b.back }; };

// Everything fn builds belongs to id. Each owner starts from its own recorded random state, so changing one never disturbs another.
export function within(id, fn, part = '') {
  const key = part ? id + '/' + part : id, before = batches.map((b) => Object.fromEntries(Object.entries(b.b).map(([m, g]) => [m, g.p.length / 3]))), from = lists.map(([l]) => l.length);
  if (data.seeds) { let h = 2166136261; for (const c of key) h = Math.imul(h ^ c.charCodeAt(0), 16777619); setSeed(data.seeds[key] ?? h >>> 0); } else captured[key] = seedState();
  const r = fn(), [dx, ds] = moveOf(id);
  batches.forEach((b, i) => { for (const [m, g] of Object.entries(b.b)) { const a = before[i][m] || 0, z = g.p.length / 3; if (z === a) continue; g.runs.push([a, z, id]); if (dx || ds) for (let k = a; k < z; k++) { g.p[k * 3] += dx; g.p[k * 3 + 2] -= ds; } } });
  if (dx || ds) lists.forEach(([l, move], i) => { for (let k = from[i]; k < l.length; k++) l[k] = move(l[k], dx, ds) || l[k]; });
  return r;
}
export const markings = data.markings.map((m) => ({ ...m, rect: m.rect.map((v, i) => edge(v, m.edges[i], i % 2)) }));
