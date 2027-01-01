// The mobile renderer. The full scene is baked once, on the GPU, into:
//   - one texture array holding a tile of every procedural surface (relief shading included)
//   - one light colour per vertex: sky occlusion, soft sun and every lamp
// and re-cut into spatial chunks, so drawing it costs about one texture fetch per pixel and no lights.
import * as THREE from 'three';
import { markings as lines } from './plan.js';
import { COMMON, WEAR, KIND, shared } from './materials.js';

// metres covered by one tile; mirrored repeat hides the seams
const TILE = { plaster: [12, 12], ashlar: [10, 8.32], rock: [9, 6.7], brick: [8, 8], concrete: [14.4, 11.8], stone: [8, 8], copper: [6, 6], metal: [6, 6], wood: [6.2, 6.8], ply: [5, 5], roof: [6.2, 6.2], flat: [4, 4], glass: [6, 6], enamel: [5, 5], cloth: [2, 2], rubber: [3, 3], ground: [22, 22], paving: [12.6, 11.2], paint: [6, 6] };
const LAYERS = Object.keys(TILE), WHITE = LAYERS.length, FLAT_UP = new Set(['ground', 'paving', 'roof', 'paint']);
const CORNER = [48, 16], CELL = 26, SKY_DIRS = 40, SUN_DIRS = 6, RANGE = 8, GAIN = 2.5;
const PAINT = `void surf(vec2 p,inout vec3 c,out float h,out float r){ float w=smoothstep(.30,.52,N(p*.6).g*.5+N(p*2.3).r*.3+N(p*.05).r*.25); c=mix(vec3(.10),vec3(.46),w); h=0.; r=.8; }`;
const FS = 'varying vec2 q; void main(){ q=uv; gl_Position=vec4(position.xy,0.,1.); }';

function bakeTextures(renderer, size, tints) {
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); quad.frustumCulled = false; const scene = new THREE.Scene(); scene.add(quad); const cam = new THREE.Camera();
  const aniso = Math.min(4, renderer.capabilities.getMaxAnisotropy());
  const opt = { wrapS: THREE.MirroredRepeatWrapping, wrapT: THREE.MirroredRepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, anisotropy: aniso, depthBuffer: false };
  const arr = new THREE.WebGLArrayRenderTarget(size, size, LAYERS.length + 1, opt), corner = new THREE.WebGLRenderTarget(size * 3, size, opt);
  const draw = (kind, target, layer, tile, origin) => {
    const up = FLAT_UP.has(kind), tint = tints[kind] || [0.25, 0.25, 0.25], amt = { glass: 0.35, enamel: 0.55, cloth: 0.5, rubber: 0.4, flat: 0.6, ground: 0.7, paving: 0.8, paint: 0.5 }[kind] || 1;
    quad.material = new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false, toneMapped: false, uniforms: { ...shared, tile: { value: new THREE.Vector2(...tile) }, org: { value: new THREE.Vector2(...origin) }, tint: { value: new THREE.Vector3(...tint) }, texel: { value: tile[0] / size } },
      vertexShader: `uniform vec2 tile,org; varying vec3 vWP; varying vec2 vM; varying float vUp; void main(){ vM=org+uv*tile; vWP=vec3(vM.x*.7,5.,vM.x*.3); vUp=${up ? '1.' : '0.'}; gl_Position=vec4(position.xy,0.,1.); }`,
      fragmentShader: `${COMMON}\n${WEAR}\n${kind === 'paint' ? PAINT : KIND[kind]}\nuniform vec3 tint; uniform float texel;
        void main(){ gF=fwidth(vM.x)+fwidth(vM.y); vec3 c=tint,k=tint; float h,r,hx,hy,q; surf(vM,c,h,r); wear(vM,c,${amt.toFixed(2)});
          vec2 e=vec2(max(texel,.012),0.); surf(vM+e.xy,k,hx,q); surf(vM+e.yx,k,hy,q);
          vec3 n=normalize(vec3((h-hx)/e.x,(h-hy)/e.x,1.)); float relief=clamp(dot(n,normalize(vec3(-.3,.62,.72)))/.72,.45,1.5);
          float a=${kind === 'ground' || kind === 'paving' ? 'smoothstep(.5,.1,r)' : '1.'}; gl_FragColor=vec4(sqrt(clamp(c*relief/tint/${GAIN.toFixed(1)},0.,1.)),a); }` });
    renderer.setRenderTarget(target, layer); renderer.render(scene, cam); quad.material.dispose();
  };
  LAYERS.forEach((k, i) => draw(k, arr, i, TILE[k], k === 'ground' ? [-120, -120] : [0, 0])); draw('corner', corner, 0, CORNER, [0, 0]);
  quad.material = new THREE.ShaderMaterial({ depthTest: false, toneMapped: false, vertexShader: FS, fragmentShader: `void main(){ gl_FragColor=vec4(vec3(${Math.sqrt(1 / GAIN).toFixed(5)}),1.); }` });
  renderer.setRenderTarget(arr, WHITE); renderer.render(scene, cam); renderer.setRenderTarget(null); quad.material.dispose(); quad.geometry.dispose();
  return { arr, corner };
}

// lane markings as thin geometry, matching the ones the full road shader draws
function paint(add) {
  const q = (x0, s0, x1, s1) => add([[x0, 0.012, -s0], [x1, 0.012, -s0], [x1, 0.012, -s1], [x0, 0.012, -s1]], [[x0, s0], [x1, s0], [x1, s1], [x0, s1]]);
  const run = (a, b, per, from, off, f) => { for (let k = Math.floor(a / per + off) - 1; (k - off) * per < b; k++) { const l = Math.max(a, (k - off + from) * per), r = Math.min(b, (k - off + 1) * per); if (r - l > 0.05) f(l, r); } };
  for (const { rect: [x0, s0, x1, s1], axis, per, on, off } of lines) axis === 'x' ? run(x0, x1, per, on, off, (a, b) => q(a, s0, b, s1)) : run(s0, s1, per, on, off, (a, b) => q(x0, a, x1, b));
}

// flatten every mesh to independent quads and triangles, cutting big ones so that light can vary across them
function collect(meshes) {
  const out = [], sums = {};
  const push = (P, N, U, C, kind, layer) => {
    const n = P.length, cen = [0, 0, 0]; for (const p of P) for (let k = 0; k < 3; k++) cen[k] += p[k] / n;
    const len = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), w = len(P[0], P[1]), h = len(P[1], P[2]), size = Math.min(w, h) * Math.max(w, h);
    const cable = kind === 'flat' && C[0] < 0.0045; // the near-black of overhead wires, which must never stop in mid-air
    out.push({ P, N, U, C, cen, kind, layer, fine: !cable && kind !== 'glow' && kind !== 'enamel' && kind !== 'rubber' && kind !== 'cloth' && kind !== 'paint' && kind !== 'ground' && (size < 0.035 || Math.max(w, h) < 0.3) });
  };
  const lerp = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  const quad = (P, N, U, C, kind, layer) => {
    const len = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), near = P[0][1] < 24 && Math.abs(P[0][0]) < 66 && P[0][2] < 40 && P[0][2] > -112, cell = near ? 3.2 : 14;
    const nx = kind === 'glow' ? 1 : Math.max(1, Math.ceil(Math.max(len(P[0], P[1]), len(P[3], P[2])) / cell)), ny = kind === 'glow' ? 1 : Math.max(1, Math.ceil(Math.max(len(P[1], P[2]), len(P[0], P[3])) / cell));
    if (nx * ny === 1) return push(P, N, U, C, kind, layer);
    const at = (A, u, v) => lerp(lerp(A[0], A[1], u), lerp(A[3], A[2], u), v);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const c = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([a, b]) => [a / nx, b / ny]); push(c.map(([u, v]) => at(P, u, v)), c.map(([u, v]) => at(N, u, v)), c.map(([u, v]) => at(U, u, v)), C, kind, layer); }
  };
  for (const m of meshes) {
    const g = m.geometry, p = g.attributes.position.array, n = g.attributes.normal.array, uv = g.attributes.muv.array, c = g.attributes.color.array, ix = g.index.array, kind = m.name, layer = kind === 'glow' ? WHITE : LAYERS.indexOf(kind), v3 = (a, i) => [a[i * 3], a[i * 3 + 1], a[i * 3 + 2]], v2 = (i) => [uv[i * 2], uv[i * 2 + 1]];
    if (kind === 'ground') { for (let s = -36; s < 112; s += 4) for (let x = -36; x < 66; x += 4) quad([[x, 0, -s], [x + 4, 0, -s], [x + 4, 0, -s - 4], [x, 0, -s - 4]], Array(4).fill([0, 1, 0]), [[x, s], [x + 4, s], [x + 4, s + 4], [x, s + 4]], [0.25, 0.25, 0.25], kind, layer); continue; }
    const sum = (sums[kind] ||= [0, 0, 0, 0]);
    for (let i = 0; i < ix.length;) {
      const a = ix[i], isQuad = ix[i + 1] === a + 1 && ix[i + 2] === a + 2 && ix[i + 3] === a && ix[i + 4] === a + 2 && ix[i + 5] === a + 3, id = isQuad ? [a, a + 1, a + 2, a + 3] : [a, ix[i + 1], ix[i + 2]], C = v3(c, a);
      for (let k = 0; k < 3; k++) sum[k] += C[k]; sum[3]++; (isQuad ? quad : push)(id.map((q) => v3(p, q)), id.map((q) => v3(n, q)), id.map(v2), C, kind, layer); i += isQuad ? 6 : 3;
    }
  }
  paint((P, U) => quad(P, Array(4).fill([0, 1, 0]), U, [0.25, 0.25, 0.25], 'paint', LAYERS.indexOf('paint')));
  const tints = {}; for (const k in sums) tints[k] = sums[k].slice(0, 3).map((v) => Math.max(0.02, v / sums[k][3])); return { prims: out, tints };
}

function bakeLight(renderer, meshes, V, lights, sunPos, sunTarget, sunColor) {
  const n = V.n, W = 2048, H = Math.ceil(n / W), center = new THREE.Vector3(8, 14, -36), R = 105;
  const caster = new THREE.Scene(), dm = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, colorWrite: false }); for (const m of meshes) if (m.name !== 'glow') { const c = new THREE.Mesh(m.geometry, dm); c.frustumCulled = false; caster.add(c); }
  const dt = new THREE.DepthTexture(2048, 2048, THREE.UnsignedIntType), depth = new THREE.WebGLRenderTarget(2048, 2048, { depthTexture: dt, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  const acc = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }), out = new THREE.WebGLRenderTarget(W, H, { depthBuffer: false });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(V.sample, 3)); g.setAttribute('nor', new THREE.BufferAttribute(V.nor, 3)); g.setAttribute('tint', new THREE.BufferAttribute(V.tint, 4));
  const pts = new THREE.Points(g); pts.frustumCulled = false; const scene = new THREE.Scene(); scene.add(pts); const cam = new THREE.OrthographicCamera(-R, R, R, -R, 1, 420), pix = `gl_Position=vec4((vec2(gl_VertexID%${W},gl_VertexID/${W})+.5)/vec2(${W}.,${H}.)*2.-1.,0.,1.); gl_PointSize=1.;`;
  const add = { depthTest: false, depthWrite: false, toneMapped: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor };
  const sky = new THREE.ShaderMaterial({ ...add, uniforms: { d: { value: dt }, PV: { value: new THREE.Matrix4() }, L: { value: new THREE.Vector3() }, col: { value: new THREE.Vector3() } },
    vertexShader: `attribute vec3 nor; uniform highp sampler2D d; uniform mat4 PV; uniform vec3 L,col; varying vec3 o; void main(){ float k=max(dot(nor,L),0.); vec4 q=PV*vec4(position,1.); vec3 s=q.xyz*.5+.5;
      if(k>0.&&all(greaterThan(s,vec3(0.)))&&all(lessThan(s,vec3(1.)))&&textureLod(d,s.xy,0.).r<s.z-.00025) k=0.; o=col*k; ${pix} }`, fragmentShader: 'varying vec3 o; void main(){ gl_FragColor=vec4(o,1.); }' });
  const ll = lights.length, lamp = new THREE.ShaderMaterial({ ...add, uniforms: { P: { value: lights.map((l) => new THREE.Vector4(...l.p, l.dist)) }, C: { value: lights.map((l) => { const c = new THREE.Color(l.color); return new THREE.Vector3(c.r, c.g, c.b).multiplyScalar(l.intensity / Math.PI); }) } },
    vertexShader: `attribute vec3 nor; uniform vec4 P[${ll}]; uniform vec3 C[${ll}]; varying vec3 o; vec3 env(float y){ return y>0.?mix(vec3(.30,.335,.35),vec3(.43,.475,.50),y):mix(vec3(.30,.335,.35),vec3(.10,.108,.11),-y); }
      void main(){ o=env(nor.y)*.36+vec3(.085,.078,.070); for(int i=0;i<${ll};i++){ vec3 v=P[i].xyz-position; float D=length(v),w=clamp(1.-pow(D/P[i].w,4.),0.,1.); o+=C[i]*max(dot(nor,v/D)*.85+.15,0.)*w*w/max(pow(D,1.8),.3); } ${pix} }`, fragmentShader: 'varying vec3 o; void main(){ gl_FragColor=vec4(o,1.); }' });
  const fin = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending, uniforms: { t: { value: acc.texture } },
    vertexShader: `attribute vec4 tint; attribute vec3 nor; uniform highp sampler2D t; varying vec4 o; void main(){ vec3 l=texelFetch(t,ivec2(gl_VertexID%${W},gl_VertexID/${W}),0).rgb; float layer=tint.w; vec3 c=tint.rgb; if(layer<${WHITE}.-.5){ c*=l; if(abs(nor.y)<.5) c*=mix(.85,1.,smoothstep(0.,1.7,position.y)); } o=vec4(sqrt(clamp(c/${RANGE}.,0.,1.)),layer/255.); ${pix} }`, fragmentShader: 'varying vec4 o; void main(){ gl_FragColor=o; }' });
  const clear = renderer.getClearColor(new THREE.Color()), ca = renderer.getClearAlpha(), ac = renderer.autoClear; renderer.setClearColor(0, 0); renderer.setRenderTarget(acc); renderer.clear();
  const shine = (dir, c) => { cam.position.copy(center).addScaledVector(dir, 210); cam.up.set(0, 1, 0); if (Math.abs(dir.y) > 0.98) cam.up.set(0, 0, 1); cam.lookAt(center); cam.updateMatrixWorld(); renderer.autoClear = true; renderer.setRenderTarget(depth); renderer.render(caster, cam);
    sky.uniforms.PV.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); sky.uniforms.L.value.copy(dir); sky.uniforms.col.value.copy(c); pts.material = sky; renderer.autoClear = false; renderer.setRenderTarget(acc); renderer.render(scene, cam); };
  const d = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < SKY_DIRS; i++) { const y = 0.08 + 0.92 * (i + 0.5) / SKY_DIRS, a = i * 2.39996, r = Math.sqrt(1 - y * y), k = Math.min(1, y / 0.5); d.set(Math.cos(a) * r, y, Math.sin(a) * r); c.set(0.34 + 0.21 * k, 0.375 + 0.23 * k, 0.395 + 0.24 * k).multiplyScalar(2 / SKY_DIRS * 0.80); shine(d, c); }
  const sd = sunPos.clone().sub(sunTarget).normalize(); for (let i = 0; i < SUN_DIRS; i++) { d.copy(sd); d.x += Math.cos(i * 2.4) * 0.07; d.z += Math.sin(i * 2.4) * 0.07; d.normalize(); c.set(sunColor.r, sunColor.g, sunColor.b).multiplyScalar(1 / Math.PI / SUN_DIRS); shine(d, c); }
  renderer.autoClear = false; pts.material = lamp; renderer.setRenderTarget(acc); renderer.render(scene, cam); renderer.autoClear = true; pts.material = fin; renderer.setRenderTarget(out); renderer.render(scene, cam);
  const px = new Uint8Array(W * H * 4); renderer.readRenderTargetPixels(out, 0, 0, W, H, px); renderer.setRenderTarget(null); renderer.setClearColor(clear, ca); renderer.autoClear = ac;
  for (const x of [depth, dt, acc, out, g, sky, lamp, fin, dm]) x.dispose(); return px.subarray(0, n * 4);
}

const surface = (corner, sheen) => new THREE.ShaderMaterial({
  uniforms: { map: { value: null }, uSheen: sheen, uFog: { value: new THREE.Color() } },
  vertexShader: `attribute vec2 tuv; attribute vec4 lit; varying vec2 u; varying vec3 l; varying vec3 w; flat varying float k;
    void main(){ u=tuv; l=lit.rgb*lit.rgb*${RANGE}.; k=floor(lit.a*255.+.5); w=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader: `precision highp sampler2DArray; uniform ${corner ? 'sampler2D' : 'sampler2DArray'} map; uniform float uSheen; uniform vec3 uFog; varying vec2 u; varying vec3 l; varying vec3 w; flat varying float k;
    void main(){ vec4 t=${corner ? 'texture(map,u)' : 'texture(map,vec3(u,k))'}; vec3 c=t.rgb*t.rgb*${GAIN.toFixed(1)}*l; vec3 V=cameraPosition-w; float D=length(V); c=mix(vec3(dot(c,vec3(.2126,.7152,.0722))),c,.84)+vec3(.0065,.0055,.0045); // the grey veil that rough surfaces reflect
      ${corner ? '' : `if(uSheen>.5){
        if(k==${LAYERS.indexOf('glass')}.){ vec3 n=normalize(cross(dFdx(w),dFdy(w))); float f=1.-abs(dot(V/D,n)); f*=f; c+=mix(vec3(.036,.042,.047),vec3(.26,.30,.33),f*f)*t.g; }
        else if(k==${LAYERS.indexOf('enamel')}.){ vec3 n=normalize(cross(dFdx(w),dFdy(w))); float f=1.-abs(dot(V/D,n)); f*=f; c+=mix(vec3(.004),vec3(.075,.085,.09),f*f)*max(n.y+.35,0.)*t.g; }
        else if(k==${LAYERS.indexOf('ground')}.||k==${LAYERS.indexOf('paving')}.){ float f=1.-V.y/D; f*=f; f*=f; c=mix(c,vec3(.20,.225,.24),f*(.10+.42*t.a)); } }`}
      float g=mix(.0098,.0050,smoothstep(2.,42.,w.y))*D; c=mix(uFog,c,exp(-g*g-g*.06)); gl_FragColor=vec4(c,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` });

export class MobileCity {
  constructor(renderer, meshes, o) {
    const t0 = performance.now(), { prims, tints } = collect(meshes); this.renderer = renderer; this.tints = tints; this.group = new THREE.Group();
    const key = (p) => `${Math.floor(p.cen[0] / CELL)},${Math.floor(p.cen[2] / CELL)},${p.kind === 'corner' ? 1 : 0},${p.fine ? 1 : 0}`, bins = new Map(); for (const p of prims) { const k = key(p); (bins.get(k) || bins.set(k, []).get(k)).push(p); }
    let n = 0, ni = 0; for (const p of prims) { n += p.P.length; ni += p.P.length === 4 ? 6 : 3; }
    const pos = new Float32Array(n * 3), tuv = new Float32Array(n * 2), ix = new Uint32Array(ni), V = { n, sample: new Float32Array(n * 3), nor: new Float32Array(n * 3), tint: new Float32Array(n * 4) }; let v = 0, j = 0; const parts = [];
    for (const [k, list] of bins) { const start = j, box = new THREE.Box3(), pt = new THREE.Vector3();
      for (const p of list) { const T = p.kind === 'corner' ? CORNER : TILE[p.kind] || [1, 1], b = v;
        for (let i = 0; i < p.P.length; i++, v++) { pos.set(p.P[i], v * 3); box.expandByPoint(pt.fromArray(p.P[i])); tuv[v * 2] = p.U[i][0] / T[0]; tuv[v * 2 + 1] = p.U[i][1] / T[1]; V.nor.set(p.N[i], v * 3); V.tint.set(p.C, v * 4); V.tint[v * 4 + 3] = p.kind === 'corner' ? 0 : p.layer;
          for (let a = 0; a < 3; a++) V.sample[v * 3 + a] = p.P[i][a] + (p.cen[a] - p.P[i][a]) * 0.14 + p.N[i][a] * 0.09; } // step off the surface and in from the edge, out of touching geometry
        ix[j++] = b; ix[j++] = b + 1; ix[j++] = b + 2; if (p.P.length === 4) { ix[j++] = b; ix[j++] = b + 2; ix[j++] = b + 3; } }
      const [, , c, f] = k.split(',').map(Number); parts.push({ start, count: j - start, box, corner: c, fine: f }); }
    const lit = bakeLight(renderer, meshes, V, o.lights, o.sun.position, o.sun.target.position, o.sun.color.clone().multiplyScalar(o.sun.intensity));
    const A = { position: new THREE.BufferAttribute(pos, 3), tuv: new THREE.BufferAttribute(tuv, 2), lit: new THREE.BufferAttribute(new Uint8Array(lit), 4, true) }, index = new THREE.BufferAttribute(ix, 1);
    this.sheen = { value: 1 }; this.mat = surface(false, this.sheen); this.cmat = surface(true, this.sheen); for (const m of [this.mat, this.cmat]) m.uniforms.uFog.value.copy(o.fog).multiplyScalar(0.92);
    this.fine = []; for (const p of parts) { const g = new THREE.BufferGeometry(); for (const k in A) g.setAttribute(k, A[k]); g.setIndex(index); g.setDrawRange(p.start, p.count); g.boundingSphere = p.box.getBoundingSphere(new THREE.Sphere()); g.boundingBox = p.box; const m = new THREE.Mesh(g, p.corner ? this.cmat : this.mat); m.matrixAutoUpdate = false; if (p.fine) this.fine.push(m); this.group.add(m); }
    this.stats = { vertices: n, triangles: ni / 3, fine: parts.reduce((s, p) => s + (p.fine ? p.count / 3 : 0), 0), chunks: parts.length, ms: Math.round(performance.now() - t0) };
  }
  textures(size) { if (this.size === size) return; this.size = size; this.tex?.arr.dispose(); this.tex?.corner.dispose(); this.tex = bakeTextures(this.renderer, size, this.tints); this.mat.uniforms.map.value = this.tex.arr.texture; this.cmat.uniforms.map.value = this.tex.corner.texture; }
  // small parts (balusters, dentils, glazing bars) only near the viewer
  update(eye, dist) { for (const m of this.fine) m.visible = m.geometry.boundingBox.distanceToPoint(eye) < dist; }
}
