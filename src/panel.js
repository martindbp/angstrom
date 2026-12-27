// Settings panel and frame-rate readout inside the headset.
import * as THREE from 'three';
import { DEFS } from './settings.js';

const W = 640, ROW = 62, TOP = 84, H = TOP + DEFS.length * ROW + 24, FONT = '"Helvetica Neue", Arial, sans-serif';
const board = (w, h, mw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const m = new THREE.Mesh(new THREE.PlaneGeometry(mw, mw * h / w), new THREE.MeshBasicMaterial({ map: t, transparent: true, toneMapped: false, depthTest: false, fog: false })); m.renderOrder = 1000; m.visible = false; return { c, g: c.getContext('2d'), t, m }; };
export class Panel {
  constructor(settings) { this.s = settings; this.b = board(W, H, 0.62); this.mesh = this.b.m; this.hover = -1; this.f = board(220, 72, 0.11); this.fps = this.f.m; this.fps.position.set(-0.14, 0.17, -0.7); this.ray = new THREE.Raycaster(); this.dot = new THREE.Mesh(new THREE.CircleGeometry(0.006, 16), new THREE.MeshBasicMaterial({ color: '#ff9d4d', depthTest: false, fog: false, toneMapped: false })); this.dot.renderOrder = 1001; this.mesh.add(this.dot); settings.listeners.push(() => this.draw()); }
  draw() {
    const { g, t } = this.b; g.clearRect(0, 0, W, H); g.fillStyle = 'rgba(9,13,15,.93)'; g.fillRect(0, 0, W, H); g.textBaseline = 'middle'; g.textAlign = 'left'; g.fillStyle = '#e6eceb'; g.font = `700 34px ${FONT}`; g.fillText('Settings', 32, 46);
    DEFS.forEach((d, i) => { const y = TOP + i * ROW; g.globalAlpha = d.lite && this.s.v.mode !== 'mobile' ? 0.35 : 1; if (i === this.hover) { g.fillStyle = 'rgba(255,157,77,.16)'; g.fillRect(12, y, W - 24, ROW - 4); } g.font = `500 27px ${FONT}`; g.textAlign = 'left'; g.fillStyle = i === this.hover ? '#ff9d4d' : '#b9c5c6'; g.fillText(d.label + (d.later ? ' (next entry)' : ''), 32, y + ROW / 2 - 2); g.textAlign = 'right'; g.fillStyle = '#7fded0'; g.fillText(this.s.text(d), W - 32, y + ROW / 2 - 2); }); g.globalAlpha = 1; t.needsUpdate = true;
  }
  toggle(eye, yaw) { this.mesh.visible = !this.mesh.visible; if (!this.mesh.visible) return; this.mesh.position.set(eye.x - Math.sin(yaw) * 0.85, eye.y - 0.08, eye.z - Math.cos(yaw) * 0.85); this.mesh.rotation.set(0, yaw, 0); this.hover = -1; this.draw(); }
  // returns true while the controller points at the panel
  point(ctrl) { if (!this.mesh.visible) return false; ctrl.updateWorldMatrix(true, false); this.mesh.updateWorldMatrix(true, false); this.ray.ray.origin.setFromMatrixPosition(ctrl.matrixWorld); this.ray.ray.direction.set(0, 0, -1).transformDirection(ctrl.matrixWorld); const h = this.ray.intersectObject(this.mesh, false)[0]; this.dot.visible = !!h; if (!h) { if (this.hover !== -1) { this.hover = -1; this.draw(); } return false; } this.dot.position.copy(this.mesh.worldToLocal(h.point.clone())).setZ(0.002); const i = Math.floor(((1 - h.uv.y) * H - TOP) / ROW), k = i >= 0 && i < DEFS.length ? i : -1; if (k !== this.hover) { this.hover = k; this.draw(); } return true; }
  click() { const d = DEFS[this.hover]; if (d && !(d.lite && this.s.v.mode !== 'mobile')) this.s.cycle(DEFS[this.hover].id); }
  rate(n) { const { g, t } = this.f; g.clearRect(0, 0, 220, 72); g.fillStyle = 'rgba(9,13,15,.8)'; g.fillRect(0, 0, 220, 72); g.fillStyle = '#7fded0'; g.font = `700 40px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(`${n} fps`, 110, 38); t.needsUpdate = true; }
}
