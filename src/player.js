import * as THREE from 'three';
import { segs, groundAt } from './city.js';

const R = 0.36, EYE = 1.72;
export class Player {
  constructor(camera) {
    this.cam = camera; camera.rotation.order = 'YXZ'; this.v = new THREE.Vector2(); this.keys = new Set(); this.touch = new THREE.Vector2();
    this.reset();
  }
  reset() { this.x = 0; this.s = 0; this.y = 0; this.vy = 0; this.yaw = -0.478; this.pitch = 0.333; this.bob = 0; this.walk = 0; this.eye = EYE; this.v.set(0, 0); this.apply(); }
  look(dx, dy) { this.yaw -= dx; this.pitch = Math.max(-1.5, Math.min(1.5, this.pitch - dy)); }
  jump() { if (this.y <= groundAt(this.x, this.s) + 0.01) this.vy = 4.3; }
  collide() {
    for (let it = 0; it < 3; it++) for (const [a, b, c, d] of segs) {
      const ex = c - a, es = d - b, t = Math.max(0, Math.min(1, ((this.x - a) * ex + (this.s - b) * es) / (ex * ex + es * es)));
      const px = this.x - a - ex * t, ps = this.s - b - es * t, q = px * px + ps * ps;
      if (q < R * R && q > 1e-9) { const l = Math.sqrt(q), k = (R - l) / l; this.x += px * k; this.s += ps * k; }
    }
  }
  update(dt, onStep) {
    const k = this.keys, on = (...c) => c.some((q) => k.has(q)), run = on('ShiftLeft', 'ShiftRight'), duck = on('KeyC', 'ControlLeft');
    let f = (on('KeyW', 'ArrowUp') ? 1 : 0) - (on('KeyS', 'ArrowDown') ? 1 : 0) + this.touch.y, r = (on('KeyD', 'ArrowRight') ? 1 : 0) - (on('KeyA', 'ArrowLeft') ? 1 : 0) + this.touch.x;
    const l = Math.hypot(f, r); if (l > 1) { f /= l; r /= l; }
    const sp = duck ? 1.6 : run ? 6.2 : 3.1, sn = Math.sin(this.yaw), cs = Math.cos(this.yaw), e = 1 - Math.exp(-dt * 11);
    this.v.x += ((-sn * f + cs * r) * sp - this.v.x) * e; this.v.y += ((cs * f + sn * r) * sp - this.v.y) * e;
    const n = Math.max(1, Math.ceil(this.v.length() * dt / 0.15)); for (let i = 0; i < n; i++) { this.x += this.v.x * dt / n; this.s += this.v.y * dt / n; this.collide(); }
    const g = groundAt(this.x, this.s); this.vy -= 12.5 * dt; this.y += this.vy * dt; const air = this.y > g + 0.2;
    if (this.y <= g) { this.y += (g - this.y) * Math.min(1, dt * 14); if (g - this.y < 0.002) this.y = g; this.vy = Math.max(0, this.vy); }
    const v = this.v.length(), w = this.walk; if (!air) this.walk += v * dt / (run ? 1.05 : 0.78); if (Math.floor(w) !== Math.floor(this.walk) && v > 0.5) onStep?.(run);
    this.bob += (Math.min(1, v / 3) * (air ? 0 : 1) - this.bob) * Math.min(1, dt * 8); this.eye += ((duck ? 1.05 : EYE) - this.eye) * Math.min(1, dt * 10);
    this.apply();
  }
  apply() { if (this.xr) return; const b = this.bob, p = this.walk * Math.PI; this.cam.position.set(this.x, this.y + this.eye + Math.abs(Math.sin(p)) * 0.045 * b, -this.s); this.cam.rotation.set(this.pitch, this.yaw, Math.sin(p) * 0.0022 * b); }
}
