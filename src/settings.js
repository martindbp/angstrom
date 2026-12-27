// Options shared by the page menu and the panel inside the headset.
const onOff = [[false, 'Off'], [true, 'On']];
export const DEFS = [
  { id: 'mode', label: 'Renderer', opts: [['full', 'Full'], ['mobile', 'Mobile']] },
  { id: 'preset', lite: true, label: 'Preset', opts: [['smooth', 'Smooth'], ['balanced', 'Balanced'], ['sharp', 'Sharp']] },
  { id: 'detail', lite: true, label: 'Small details', opts: [[8, 'Near'], [22, 'Medium'], [48, 'Far'], [1e4, 'All']] },
  { id: 'tex', lite: true, label: 'Textures', opts: [[512, 'Low'], [1024, 'High']] },
  { id: 'sheen', lite: true, label: 'Wet sheen', opts: onOff },
  { id: 'halo', lite: true, label: 'Light halos', opts: onOff },
  { id: 'mist', lite: true, label: 'Drifting mist', opts: onOff },
  { id: 'fov', label: 'Edge sharpness', vr: true, opts: [[1, 'Low'], [0.5, 'Medium'], [0, 'Full']] },
  { id: 'hz', label: 'Refresh rate', vr: true, opts: [[72, '72 Hz'], [90, '90 Hz'], [120, '120 Hz']] },
  { id: 'res', label: 'VR resolution', vr: true, opts: [[0.7, '70%'], [0.85, '85%'], [1, '100%'], [1.2, '120%']], later: true },
  { id: 'fps', label: 'Show frame rate', opts: onOff },
];
export const PRESETS = {
  smooth: { detail: 8, tex: 512, sheen: false, halo: true, mist: false, fov: 1, hz: 72, res: 0.7 },
  balanced: { detail: 22, tex: 1024, sheen: true, halo: true, mist: false, fov: 1, hz: 72, res: 0.85 },
  sharp: { detail: 48, tex: 1024, sheen: true, halo: true, mist: true, fov: 0.5, hz: 90, res: 1 },
};
const KEY = 'angstrom.settings.v1';
export class Settings {
  constructor(mobile) {
    this.v = { mode: mobile ? 'mobile' : 'full', preset: 'balanced', ...PRESETS.balanced, fps: false }; this.listeners = [];
    try { const s = JSON.parse(localStorage.getItem(KEY) || '{}'); for (const d of DEFS) if (d.opts.some((o) => o[0] === s[d.id]) || (d.id === 'preset' && s.preset === 'custom')) this.v[d.id] = s[d.id]; } catch { /* storage unavailable */ }
    const q = new URLSearchParams(location.search).get('mode'); if (q === 'mobile' || q === 'full') this.v.mode = q;
  }
  text(d) { const o = d.opts.find((x) => x[0] === this.v[d.id]); return o ? o[1] : 'Custom'; }
  cycle(id) { const d = DEFS.find((x) => x.id === id), i = d.opts.findIndex((o) => o[0] === this.v[id]); this.set(id, d.opts[(i + 1) % d.opts.length][0]); }
  set(id, value) {
    this.v[id] = value; if (id === 'preset' && PRESETS[value]) Object.assign(this.v, PRESETS[value]); else if (id in PRESETS.balanced) this.v.preset = Object.keys(PRESETS).find((k) => Object.entries(PRESETS[k]).every(([a, b]) => this.v[a] === b)) || 'custom';
    try { localStorage.setItem(KEY, JSON.stringify(this.v)); } catch { /* storage unavailable */ }
    for (const f of this.listeners) f(id);
  }
}
