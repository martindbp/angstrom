// WebXR: a rig that carries the headset, stick walking, snap turn and teleport.
import * as THREE from 'three';
import { groundAt } from './city.js';

const SNAP = Math.PI / 6, DOTS = 26;

export class VR {
  constructor(renderer, scene, camera, player, hooks) {
    Object.assign(this, { renderer, scene, camera, player, hooks });
    this.standalone = /OculusBrowser|Quest|Pico|Wolvic|Android/i.test(navigator.userAgent);
    this.rig = new THREE.Group(); this.rig.add(camera); scene.add(this.rig);
    this.yaw = 0; this.prev = null; this.turned = false; this.aim = null; this.resetHeld = false; this.sources = [];
    const xr = renderer.xr; xr.enabled = true; xr.setReferenceSpaceType('local-floor');
    this.panel = hooks.panel; scene.add(this.panel.mesh); camera.add(this.panel.fps); this.menuHeld = false;
    const dark = new THREE.MeshBasicMaterial({ color: '#14191b' }), dot = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 0.8, 0.3) });
    for (const i of [0, 1]) {
      const ray = xr.getController(i), grip = xr.getControllerGrip(i);
      ray.addEventListener('connected', (e) => { this.sources[i] = e.data; grip.visible = !e.data.hand && e.data.targetRayMode === 'tracked-pointer'; });
      ray.addEventListener('disconnected', () => { this.sources[i] = null; if (this.aim === ray) this.aim = null; });
      ray.addEventListener('selectstart', () => {
        if (this.sources[i]?.hand && this.sources[i].handedness === 'left') return this.openPanel(); // left pinch opens settings when there are no buttons
        if (this.panel.point(ray)) return this.panel.click(); this.aim = ray;
      });
      ray.addEventListener('selectend', () => { if (this.aim === ray) { this.land(); this.aim = null; } });
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.03, 0.13), dark), led = new THREE.Mesh(new THREE.SphereGeometry(0.006, 8, 6), dot); led.position.set(0, 0.018, -0.045); grip.add(body, led);
      this.rig.add(ray, grip);
    }
    // teleport arc and landing ring
    this.marker = new THREE.Group(); this.marker.visible = false; scene.add(this.marker);
    this.dots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.018, 6, 5), dot, DOTS); this.dots.frustumCulled = false;
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.27, 0.33, 40).rotateX(-Math.PI / 2), dot); this.marker.add(this.dots, this.ring);
    // comfort vignette, only visible while gliding
    this.vig = new THREE.Mesh(new THREE.PlaneGeometry(14, 14), new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, fog: false, uniforms: { a: { value: 0 } },
      vertexShader: 'varying vec2 p; void main(){ p=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: 'varying vec2 p; uniform float a; void main(){ gl_FragColor=vec4(0.,0.,0.,a*smoothstep(.48,.95,length(p))); }' }));
    this.vig.position.z = -1; this.vig.renderOrder = 999; this.vig.visible = false; camera.add(this.vig);
    xr.addEventListener('sessionend', () => this.leave());
  }
  get on() { return this.renderer.xr.isPresenting; }
  async supported() { try { return !!(await navigator.xr?.isSessionSupported('immersive-vr')); } catch { return false; } }
  openPanel() { this.panel.toggle(this.camera.getWorldPosition(new THREE.Vector3()), this.headYaw()); }
  // foveation and refresh rate can change while running
  tune() { const v = this.hooks.settings.v, s = this.renderer.xr.getSession(); if (!s) return; this.renderer.xr.setFoveation(v.fov); const r = s.supportedFrameRates; if (r?.length) s.updateTargetFrameRate([...r].sort((a, b) => Math.abs(a - v.hz) - Math.abs(b - v.hz))[0])?.catch?.(() => {}); }
  async enter() {
    const xr = this.renderer.xr; if (xr.isPresenting) return;
    xr.setFramebufferScaleFactor(this.hooks.settings.v.res);
    const session = await navigator.xr.requestSession('immersive-vr', { requiredFeatures: ['local-floor'], optionalFeatures: ['hand-tracking', 'layers'] });
    this.player.xr = true; this.player.keys.clear(); this.player.touch.set(0, 0); this.player.v.set(0, 0); this.prev = null;
    this.hooks.start();
    try { await xr.setSession(session); this.tune(); } catch (e) { session.end().catch(() => {}); if (this.player.xr) this.leave(); throw e; }
  }
  leave() {
    if (!this.player.xr) return;
    const p = this.player; p.xr = false; p.yaw = this.headYaw(); p.pitch = 0; p.touch.set(0, 0); p.keys.clear(); p.v.set(0, 0);
    this.rig.position.set(0, 0, 0); this.rig.rotation.set(0, 0, 0); this.rig.updateMatrixWorld(true); this.camera.scale.set(1, 1, 1);
    this.marker.visible = this.vig.visible = this.panel.mesh.visible = false; this.aim = null; p.apply(); this.hooks.end();
  }
  offset() { const { x, z } = this.camera.position, c = Math.cos(this.yaw), s = Math.sin(this.yaw); return [x * c + z * s, -x * s + z * c]; }
  headYaw() { const e = this.camera.matrixWorld.elements; return Math.hypot(e[8], e[10]) > 0.2 ? Math.atan2(e[8], e[10]) : Math.atan2(-e[4] * Math.sign(e[9]), -e[6] * Math.sign(e[9])); }
  place() { const [x, z] = this.offset(), p = this.player; this.rig.position.set(p.x - x, p.y, -p.s - z); this.rig.rotation.set(0, this.yaw, 0); this.rig.updateMatrixWorld(true); }
  reset() { this.player.reset(); const e = new THREE.Euler().setFromQuaternion(this.camera.quaternion, 'YXZ'); this.yaw = this.player.yaw - e.y; this.prev = this.offset(); this.place(); }

  update(dt, onStep) {
    const { player: p, renderer, camera } = this; renderer.xr.updateCamera(camera);
    if (camera.position.lengthSq() < 1e-6) return; // no pose yet
    if (!this.prev) { const e = new THREE.Euler().setFromQuaternion(camera.quaternion, 'YXZ'); this.yaw = p.yaw - e.y; this.prev = this.offset(); this.place(); }
    // steps taken in the real room move the body, and walls still stop it
    const [ox, oz] = this.offset(); p.x += ox - this.prev[0]; p.s -= oz - this.prev[1]; p.collide();
    let mx = 0, my = 0, turn = 0, run = false, home = false, menu = false;
    for (const s of this.sources) {
      const g = s?.gamepad; if (!g || s.hand) continue; const n = g.axes.length >= 4 ? 2 : 0, x = g.axes[n] || 0, y = g.axes[n + 1] || 0;
      if (s.handedness === 'right') { turn = x; home ||= !!g.buttons[5]?.pressed; } else { if (Math.hypot(x, y) > 0.15) { mx = x; my = -y; } menu ||= !!(g.buttons[4]?.pressed || g.buttons[5]?.pressed); run = !!(g.buttons[1]?.pressed || g.buttons[3]?.pressed); }
    }
    if (menu && !this.menuHeld) this.openPanel(); this.menuHeld = menu;
    if (this.panel.mesh.visible) { const r = [0, 1].find((i) => this.sources[i]?.handedness === 'right') ?? 0; this.panel.point(renderer.xr.getController(r)); }
    if (home && !this.resetHeld) { this.reset(); this.resetHeld = true; return; } this.resetHeld = home;
    if (Math.abs(turn) > 0.6 && !this.turned) { this.yaw -= Math.sign(turn) * SNAP; this.turned = true; } else if (Math.abs(turn) < 0.3) this.turned = false;
    this.place(); renderer.xr.updateCamera(camera);
    p.yaw = this.headYaw(); p.touch.set(mx, my); run ? p.keys.add('ShiftLeft') : p.keys.delete('ShiftLeft'); p.update(dt, onStep);
    this.prev = this.offset(); this.place();
    const a = this.vig.material.uniforms.a; a.value += (Math.min(1, p.v.length() / 2.5) * 0.92 - a.value) * Math.min(1, dt * 7); this.vig.visible = a.value > 0.02;
    this.marker.visible = !!this.aim; if (this.aim) this.trace();
  }
  trace() {
    const o = new THREE.Vector3(), q = new THREE.Quaternion(), m = new THREE.Matrix4(); this.aim.updateWorldMatrix(true, false); this.aim.matrixWorld.decompose(o, q, new THREE.Vector3());
    const v = new THREE.Vector3(0, 0, -1).applyQuaternion(q).multiplyScalar(8.5), a = o.clone(); let n = 0;
    for (let i = 1; i <= 90; i++) { v.y -= 9.8 * 0.03; a.addScaledVector(v, 0.03); if (i % 3 === 0 && n < DOTS) this.dots.setMatrixAt(n++, m.makeTranslation(a.x, a.y, a.z)); if (a.y <= groundAt(a.x, -a.z)) break; }
    this.dots.count = n; this.dots.instanceMatrix.needsUpdate = true;
    // walk there in small steps so a jump can never pass through a wall
    const p = this.player, x = p.x, s = p.s, d = Math.hypot(a.x - x, -a.z - s), k = Math.max(1, Math.ceil(d / 0.2)), dx = (a.x - x) / k, ds = (-a.z - s) / k;
    for (let i = 0; i < k; i++) { p.x += dx; p.s += ds; p.collide(); } this.target = [p.x, p.s]; p.x = x; p.s = s;
    this.ring.position.set(this.target[0], groundAt(...this.target) + 0.02, -this.target[1]);
  }
  land() { if (!this.on || !this.prev) return; this.trace(); const p = this.player; [p.x, p.s] = this.target; p.y = groundAt(p.x, p.s); p.vy = 0; p.v.set(0, 0); this.place(); }
}
