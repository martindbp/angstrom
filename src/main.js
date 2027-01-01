import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { shared, FOG, makeSky } from './materials.js';
import { buildCity, glows, lights } from './city.js';
import { buildProps } from './props.js';
import { Player } from './player.js';
import { VR } from './vr.js';
import { MobileCity } from './mobile.js';
import { Settings, DEFS } from './settings.js';
import { Panel } from './panel.js';
import { makeAudio } from './audio.js';

const $ = (id) => document.getElementById(id);
const zoom = +new URLSearchParams(location.search).get('view')?.split(',')[5] || 0; // ?view=x,s,yaw,pitch[,eye height,field of view]
const renderer = new THREE.WebGLRenderer({ preserveDrawingBuffer: false, canvas: $('view'), antialias: 'xr' in navigator, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.NoToneMapping;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.shadowMap.autoUpdate = false;

const scene = new THREE.Scene(); scene.fog = new THREE.FogExp2(FOG.color, FOG.density);
const camera = new THREE.PerspectiveCamera(61, 1, 0.08, 600);
const player = new Player(camera), audio = makeAudio();

// ---- world
const { B, G } = buildCity(), props = buildProps(B), ground = new THREE.Group();
const full = new THREE.Group(), static_ = [...B.meshes()]; full.add(...static_);
for (const m of G.meshes()) { m.castShadow = false; ground.add(m); static_.push(m); }
const sky = makeSky(); full.add(ground); scene.add(sky, full, props.group);

// ---- light: overcast dusk
{ const env = new THREE.Scene(); env.add(new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, vertexShader: 'varying vec3 d; void main(){ d=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: 'varying vec3 d; void main(){ float y=normalize(d).y; vec3 c=mix(vec3(.34,.375,.395),vec3(.55,.605,.635),smoothstep(-.02,.5,y)); c=mix(c,vec3(.035,.037,.038),smoothstep(.02,-.15,y)); gl_FragColor=vec4(c,1.); }' })));
  const p = new THREE.PMREMGenerator(renderer); scene.environment = p.fromScene(env, 0.02).texture; scene.environmentIntensity = 1.0; }
const sun = new THREE.DirectionalLight('#c3d2dc', 1.25); sun.position.set(-26, 62, 34); sun.target.position.set(10, 0, -22);
sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); Object.assign(sun.shadow.camera, { left: -62, right: 62, top: 62, bottom: -62, near: 1, far: 190 }); sun.shadow.radius = 5; sun.shadow.normalBias = 0.06; sun.shadow.bias = -0.0004;
scene.add(sun, sun.target);
const points = lights.map((l) => { const p = new THREE.PointLight(l.color, l.intensity, l.dist, 1.8); p.position.set(...l.p); p.userData = l; scene.add(p); return p; });

// ---- halos and drifting mist share one point shader
const NG = glows.length, NM = 46, pos = new Float32Array((NG + NM) * 3), dat = new Float32Array((NG + NM) * 4), cl = new Float32Array((NG + NM) * 3), tc = new THREE.Color();
glows.forEach((g, i) => { pos.set(g.p, i * 3); tc.set(g.color); cl.set([tc.r, tc.g, tc.b], i * 3); dat.set([g.size, g.alpha ?? 0.8, 0, i], i * 4); });
for (let i = 0; i < NM; i++) { const k = NG + i, n = i < 30; pos.set(n ? [Math.random() * 9 - 5, 1 + Math.random() * 5, -30 - Math.random() * 75] : [Math.random() * 70 - 15, 24 + Math.random() * 26, -44 - Math.random() * 14], k * 3); cl.set([0.17, 0.205, 0.235], k * 3); dat.set([n ? 9 + Math.random() * 7 : 22 + Math.random() * 14, n ? 0.13 : 0.16, 1, i * 1.7], k * 4); }
const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); pg.setAttribute('color', new THREE.BufferAttribute(cl, 3)); pg.setAttribute('dat', new THREE.BufferAttribute(dat, 4));
const pm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  uniforms: { ...shared, uH: { value: 800 } },
  vertexShader: `attribute vec4 dat; attribute vec3 color; varying vec3 c; varying vec3 k; uniform float uH,uTime;
    void main(){ vec3 p=position; if(dat.z>.5) p.x+=sin(uTime*.05+dat.w)*3.; vec4 m=modelViewMatrix*vec4(p,1.); float D=-m.z; c=color; float near=smoothstep(3.,14.,D);
      k=vec3(dat.y*(dat.z>.5?near:exp(-D*.006)),dat.z,dat.w); if(dat.z<.5) m.xyz*=1.-min(.6,D*.05)/D; gl_Position=projectionMatrix*m; gl_PointSize=min(dat.x*uH*projectionMatrix[1][1]*.5/D,900.); }`,
  fragmentShader: `varying vec3 c; varying vec3 k; uniform sampler2D uNoise; uniform float uTime;
    void main(){ vec2 u=gl_PointCoord-.5; float r=length(u)*2.; if(r>1.) discard; float f=1.-r; vec2 w; // colour and opacity weights
      if(k.y>.5){ float n=texture2D(uNoise,u*.35+k.z*.13+uTime*.004).r; float a=k.x*f*f*(3.-2.*f)*smoothstep(.2,.8,n)*1.6; w=vec2(a,a); }
      else { float a=(f*f*f*.42+pow(f,9.)*.8)*k.x; w=vec2(a,0.); }
      gl_FragColor=vec4(c,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      gl_FragColor=vec4(gl_FragColor.rgb*w.x,w.y); // weight after grading, or stacked layers glow
    }` });
const pts = new THREE.Points(pg, pm); pts.frustumCulled = false; pts.renderOrder = 5; scene.add(pts);

// ---- planar mirror for the wet ground
const mirror = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }), mcam = new THREE.PerspectiveCamera(); shared.uRefl.value = mirror.texture;
const dir = new THREE.Vector3();
function renderMirror() {
  camera.updateMatrixWorld(); camera.getWorldDirection(dir); mcam.copy(camera, false); mcam.up.set(0, 1, 0); mcam.position.set(camera.position.x, -camera.position.y, camera.position.z);
  mcam.rotation.order = 'YXZ'; mcam.rotation.set(-player.pitch, player.yaw, 0); mcam.updateMatrixWorld(); mcam.updateProjectionMatrix();
  shared.uReflPV.value.multiplyMatrices(mcam.projectionMatrix, mcam.matrixWorldInverse);
  ground.visible = false; renderer.setRenderTarget(mirror); renderer.clear(); renderer.render(scene, mcam); renderer.setRenderTarget(null); ground.visible = true;
}

// ---- post
const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }), composer = new EffectComposer(renderer, rt);
composer.addPass(new RenderPass(scene, camera));
const ao = new GTAOPass(scene, camera, 4, 4); ao.updateGtaoMaterial({ radius: 1.1, distanceExponent: 1.4, thickness: 1.2, scale: 0.95, samples: 12, distanceFallOff: 1 }); ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 5, rings: 2, samples: 12 }); ao.blendIntensity = 0.8;
ao.gtaoMaterial.fragmentShader = ao.gtaoMaterial.fragmentShader.replace('gl_FragColor = FRAGMENT_OUTPUT;', 'ao = mix(ao, 1., smoothstep(25., 75., -viewPos.z)); gl_FragColor = FRAGMENT_OUTPUT;'); composer.addPass(ao);
const bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.42, 0.75, 0.95); composer.addPass(bloom);
const grade = new ShaderPass({ uniforms: { tDiffuse: { value: null }, uT: { value: 0 }, uExp: { value: 1.2 }, uR: { value: new THREE.Vector2() } }, vertexShader: 'varying vec2 u; void main(){ u=uv; gl_Position=vec4(position,1.); }',
  fragmentShader: `varying vec2 u; uniform sampler2D tDiffuse; uniform float uT,uExp; uniform vec2 uR;
    float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
    vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
    void main(){ vec2 q=u-.5; float r2=dot(q,q); vec2 o=q*r2*.0045; vec3 c=vec3(texture2D(tDiffuse,u+o).r,texture2D(tDiffuse,u).g,texture2D(tDiffuse,u-o).b);
      vec2 e=1./uR; vec3 b=(texture2D(tDiffuse,u+vec2(e.x,0.)).rgb+texture2D(tDiffuse,u-vec2(e.x,0.)).rgb+texture2D(tDiffuse,u+vec2(0.,e.y)).rgb+texture2D(tDiffuse,u-vec2(0.,e.y)).rgb)*.25; c=mix(c,b,.38);
      c=aces(c*uExp*.82); float l=dot(c,vec3(.2126,.7152,.0722)); c=mix(vec3(l),c,.92); c=mix(c*vec3(.985,1.0,.995),c*vec3(1.02,1.,.97),smoothstep(.05,.6,l));
      c*=1.-r2*.62; c=mix(c*12.92,1.055*pow(max(c,1e-5),vec3(1./2.4))-.055,step(.0031308,c)); c+=(h(gl_FragCoord.xy+fract(uT)*61.)-.5)*.034; gl_FragColor=vec4(c,1.); }` }); composer.addPass(grade);

// ---- sizing with adaptive resolution
let auto = true, ratio = Math.min(devicePixelRatio, 1.5), quality = 2;
function resize() {
  if (renderer.xr.isPresenting) return; const direct = settings.v.mode === 'mobile';
  const w = innerWidth, h = innerHeight; camera.aspect = w / h; camera.fov = zoom || (w / h < 1 ? 74 : 61); camera.updateProjectionMatrix();
  renderer.setPixelRatio(ratio); renderer.setSize(w, h, false); pm.uniforms.uH.value = h * ratio; if (direct) return; composer.setPixelRatio(ratio); composer.setSize(w, h);
  mirror.setSize(Math.max(2, w * ratio * 0.5 | 0), Math.max(2, h * ratio * 0.5 | 0)); grade.uniforms.uR.value.set(w * ratio, h * ratio); pm.uniforms.uH.value = h * ratio;
}
addEventListener('resize', resize);
const touchy = matchMedia('(pointer: coarse)').matches;
const settings = new Settings(touchy || /OculusBrowser|Quest|Pico|Wolvic|Android/i.test(navigator.userAgent)), panel = new Panel(settings);
function setQuality(q) { quality = q; ao.enabled = q > 0; shared.uReflOn.value = q > 0 ? 1 : 0; ratio = Math.min(devicePixelRatio, [0.7, 0.9, 1.2][q]); resize(); $('quality').textContent = ['Low', 'Medium', 'High'][q]; }

// ---- input
const menu = $('menu'), canvas = $('view'); let playing = false, dragging = null;
function play() { playing = true; menu.classList.add('off'); $('hint').classList.add('on'); setTimeout(() => $('hint').classList.remove('on'), 7000); audio.start(); try { canvas.focus(); const p = !touchy && canvas.requestPointerLock?.(); p?.catch?.(() => {}); } catch { /* drag to look instead */ } }
function pause() { if (vr.on) return; playing = false; player.keys.clear(); player.touch.set(0, 0); menu.classList.remove('off'); if (document.pointerLockElement) document.exitPointerLock(); }
$('play').onclick = play; $('reset').onclick = () => { player.reset(); play(); }; $('q').onclick = () => { auto = false; setQuality((quality + 2) % 3); }; $('s').onclick = () => { $('sound').textContent = audio.toggle() ? 'Off' : 'On'; };
document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && playing) pause(); });
document.addEventListener('mousemove', (e) => { if (document.pointerLockElement === canvas) player.look(e.movementX * 0.0021, e.movementY * 0.0021); });
addEventListener('keydown', (e) => { if (!playing) return; if (e.code === 'Escape') return pause(); if (e.metaKey) return; if (e.code === 'Space') player.jump(); if (e.code === 'KeyR') player.reset(); if (e.code === 'KeyM') $('s').click(); if (/^(Arrow|Space|Key[WASDC])/.test(e.code)) e.preventDefault(); player.keys.add(e.code); });
addEventListener('keyup', (e) => player.keys.delete(e.code)); addEventListener('blur', () => player.keys.clear());
canvas.addEventListener('pointerdown', (e) => { if (!playing || document.pointerLockElement) return; canvas.setPointerCapture(e.pointerId); if (touchy && e.clientX < innerWidth * 0.42) stick = { id: e.pointerId, x: e.clientX, y: e.clientY }; else dragging = { id: e.pointerId, x: e.clientX, y: e.clientY }; });
let stick = null;
canvas.addEventListener('pointermove', (e) => { if (dragging?.id === e.pointerId) { player.look((e.clientX - dragging.x) * 0.0042, (e.clientY - dragging.y) * 0.0042); dragging.x = e.clientX; dragging.y = e.clientY; } if (stick?.id === e.pointerId) player.touch.set(e.clientX - stick.x, stick.y - e.clientY).divideScalar(55).clampLength(0, 1); });
const up = (e) => { if (dragging?.id === e.pointerId) dragging = null; if (stick?.id === e.pointerId) { stick = null; player.touch.set(0, 0); } }; canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);

// ---- loop
let last = performance.now(), acc = 0, frames = 0, t = 0;
const aim = new THREE.Vector3(), eye = new THREE.Vector3();
const step = (run) => audio.step(Math.random() < 0.3, run);

// ---- renderer choice. The mobile city is baked the first time it is needed.
let mobile = null;
const swapped = []; props.group.traverse((o) => { if (o.material?.isMeshStandardMaterial) { const m = o.material, b = new THREE.MeshBasicMaterial({ map: m.map, alphaTest: m.alphaTest, transparent: m.transparent, opacity: m.opacity, depthWrite: m.depthWrite, color: m.color.clone().multiplyScalar(0.33) }); swapped.push([o, m, b]); } });
function applySettings(id) {
  const v = settings.v, lite = v.mode === 'mobile', direct = lite || vr.on;
  if (lite) { const xr = renderer.xr, was = xr.enabled, target = renderer.getRenderTarget(); xr.enabled = false; // bake with our own cameras, even mid-session
    if (!mobile) { mobile = new MobileCity(renderer, static_, { lights, sun, fog: FOG.color }); scene.add(mobile.group); console.info('mobile city', JSON.stringify(mobile.stats)); for (const m of static_) m.geometry.dispose(); } mobile.textures(v.tex); mobile.sheen.value = v.sheen ? 1 : 0; xr.enabled = was; renderer.setRenderTarget(target); }
  full.visible = !lite; if (mobile) mobile.group.visible = lite; for (const [o, a, b] of swapped) o.material = lite ? b : a; for (const p of points) p.visible = !lite; sun.visible = !lite;
  sky.renderOrder = lite ? 4 : -10; const halo = !lite || v.halo, mist = !lite || v.mist; pg.setDrawRange(halo ? 0 : NG, (halo ? NG : 0) + (mist ? NM : 0)); pts.visible = halo || mist;
  renderer.toneMapping = direct ? THREE.CustomToneMapping : THREE.NoToneMapping; renderer.toneMappingExposure = lite ? 0.92 : direct ? 0.98 : 1; shared.uReflOn.value = !direct && quality > 0 ? 1 : 0;
  panel.fps.visible = vr.on && v.fps; $('fps').hidden = vr.on || !v.fps; $('q').hidden = lite; if (vr.on) vr.tune(); if (!id || id === 'mode') resize(); drawOptions();
}
function drawOptions() { const v = settings.v; for (const d of DEFS) { const b = $('set-' + d.id); b.querySelector('span').textContent = settings.text(d); b.hidden = d.lite && v.mode !== 'mobile' || (d.vr && $('vr').hidden); } }
for (const d of DEFS) { const b = document.createElement('button'); b.id = 'set-' + d.id; b.append(d.label + ' ', document.createElement('span')); b.onclick = () => settings.cycle(d.id); $('options').append(b); }
$('settings').onclick = () => { const o = $('options'); o.hidden = !o.hidden; $('settings').setAttribute('aria-expanded', String(!o.hidden)); };
settings.listeners.push(applySettings);

// ---- headset: drawn directly, without the post chain or mirror
const vr = new VR(renderer, scene, camera, player, {
  settings, panel,
  start() { playing = true; menu.classList.add('off'); audio.start(); shared.uReflOn.value = 0; renderer.toneMapping = THREE.CustomToneMapping; renderer.toneMappingExposure = settings.v.mode === 'mobile' ? 0.92 : 0.98; panel.fps.visible = settings.v.fps; },
  end() { playing = false; menu.classList.remove('off'); setQuality(quality); applySettings(); },
});
const vrButton = $('vr');
vr.supported().then((ok) => { vrButton.hidden = $('vrkeys').hidden = !ok; drawOptions(); });
navigator.xr?.addEventListener?.('devicechange', () => vr.supported().then((ok) => { vrButton.hidden = $('vrkeys').hidden = !ok; drawOptions(); }));
vrButton.onclick = async () => { try { if (document.pointerLockElement) document.exitPointerLock(); await vr.enter(); } catch (e) { $('hint').textContent = 'The headset could not start: ' + e.message; $('hint').classList.add('on'); } };
let mt = 0, mn = 0; function meter(raw) { mt += raw; mn++; if (mt > 0.5) { if (settings.v.fps) { const n = Math.round(mn / mt); vr.on ? panel.rate(n) : ($('fps').textContent = n + ' fps'); } mt = mn = 0; } }

function frame(now) {
  const raw = (now - last) / 1000, dt = Math.min(0.05, raw); last = now; t += dt; shared.uTime.value = t; grade.uniforms.uT.value = t;
  if (vr.on) vr.update(dt, step);
  else if (playing) player.update(dt, step);
  else { camera.rotation.y = player.yaw + Math.sin(t * 0.13) * 0.006; }
  camera.getWorldPosition(eye); const lite = settings.v.mode === 'mobile'; if (lite) mobile.update(eye, settings.v.detail);
  props.anim.forEach((f) => f(t));
  for (const { g, home } of props.cams) { aim.copy(eye).sub(g.position); const d = aim.length(), see = d < 26; const y = see ? Math.atan2(aim.x, aim.z) : home + Math.sin(t * 0.35 + home * 5) * 0.7, x = see ? Math.asin(-aim.y / d) : 0.35; let e = y - g.rotation.y; e = Math.atan2(Math.sin(e), Math.cos(e)); g.rotation.y += e * Math.min(1, dt * 1.7); g.rotation.x += (x - g.rotation.x) * Math.min(1, dt * 1.7); }
  const fl = Math.sin(t * 23) * Math.sin(t * 7.3) > 0.72 && Math.sin(t * 0.9) > 0.2 ? 0.35 : 1; for (const s of props.signs) s.mat.color.setScalar(s.power * (vr.on || settings.v.mode === 'mobile' ? 0.62 : 1) * (s.flick ? fl : 1)); for (const p of points) if (p.userData.tag === 'hotel') p.intensity = p.userData.intensity * fl;
  glows.forEach((g, i) => { if (g.blink !== undefined) dat[i * 4 + 1] = 0.12 + 0.95 * Math.pow(Math.max(0, Math.sin(t * 2.2 + g.blink)), 3); else if (g.alpha !== undefined) dat[i * 4 + 1] = g.alpha; }); pg.attributes.dat.needsUpdate = true;
  sky.position.copy(eye);
  if (vr.on) { const l = renderer.xr.getBaseLayer(); pm.uniforms.uH.value = l?.textureHeight || l?.framebufferHeight || 1800; renderer.render(scene, camera); meter(raw); return; }
  if (lite) { renderer.render(scene, camera); meter(raw); return; }
  if (shared.uReflOn.value > 0.5) renderMirror();
  composer.render(dt); meter(raw);
  acc += raw; frames++; if (acc > 2.5) { const fps = frames / acc; if (auto && t > 4 && document.hasFocus() && fps < 40 && ratio > 0.7) { ratio = Math.max(0.7, ratio * 0.82); resize(); } acc = 0; frames = 0; }
}
setQuality(2); renderer.shadowMap.needsUpdate = true; applySettings();
renderer.setAnimationLoop((n) => { frame(n); document.body.classList.add('ready'); });
// ?view=x,s,yaw,pitch opens straight onto a camera, without the menu; a click starts walking
{ const v = new URLSearchParams(location.search).get('view')?.split(',').map(Number); if (v?.length >= 4 && v.every(isFinite)) { [player.x, player.s, player.yaw, player.pitch] = v; if (v[4]) player.eye = v[4]; player.apply(); menu.style.display = 'none'; $('view').style.transition = 'none'; canvas.addEventListener('click', () => { menu.style.display = ''; play(); }, { once: true }); } }
window.angstrom = { player, scene, camera, renderer, setQuality, grade, vr, settings, applySettings, get mobile() { return mobile; } };
